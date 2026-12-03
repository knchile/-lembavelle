import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { minorToDecimalString, parseMoneyToMinor } from "@/lib/money";

/**
 * Lipila payment gateway client.
 *
 * API surface (see docs/LIPILA.md for sources and verification notes):
 *   Sandbox base URL     https://api.lipila.dev
 *   Production base URL  https://blz.lipila.io
 *   Auth                 header `x-api-key: <key>`
 *   Callback URL         header `callbackUrl: <url>` on collection requests
 *   POST /api/v1/collections/mobile-money
 *        { referenceId, amount, narration, accountNumber, currency, email? }
 *   POST /api/v1/collections/card
 *        { customerInfo{...}, collectionRequest{ referenceId, amount, narration,
 *          accountNumber, currency, backUrl } }  -> cardRedirectionUrl
 *   GET  /api/v1/collections/check-status?referenceId=...
 *   Status values: Pending | Successful | Failed (anything else = unknown)
 *   Webhooks: Standard-Webhooks style HMAC-SHA256 signature in
 *        `webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64>`
 *        over `${id}.${timestamp}.${rawBody}` with a base64 secret
 *        (optionally prefixed `whsec_`).
 *
 * Amounts are sent in MAJOR units (e.g. 125.50) as Lipila expects.
 */

export type LipilaEnvironment = "sandbox" | "production";

export type LipilaTransaction = {
  referenceId: string;
  currency?: string;
  amount?: number | string;
  accountNumber?: string;
  status: string;
  paymentType?: string | null;
  type?: string | null;
  externalId?: string | null;
  identifier?: string | null;
  message?: string | null;
  cardRedirectionUrl?: string | null;
  [key: string]: unknown;
};

export type NormalizedStatus = "pending" | "successful" | "failed" | "unknown";

export class LipilaError extends Error {
  constructor(
    message: string,
    public httpStatus?: number,
    /** True when Lipila may have accepted the request (timeout/5xx); reconcile, don't retry blindly. */
    public ambiguous = false,
    public body?: unknown,
  ) {
    super(message);
  }
}

export function lipilaConfig() {
  const environment: LipilaEnvironment =
    process.env.LIPILA_ENVIRONMENT === "production" ? "production" : "sandbox";
  const defaultBase = environment === "production" ? "https://blz.lipila.io" : "https://api.lipila.dev";
  return {
    environment,
    apiKey: process.env.LIPILA_API_KEY ?? "",
    baseUrl: (process.env.LIPILA_BASE_URL || defaultBase).replace(/\/$/, ""),
    webhookSecret: process.env.LIPILA_WEBHOOK_SECRET ?? "",
    timeoutMs: Number(process.env.LIPILA_TIMEOUT_MS ?? 30000),
  };
}

export function isLipilaConfigured() {
  return Boolean(lipilaConfig().apiKey);
}

export function normalizeStatus(status: string | null | undefined): NormalizedStatus {
  switch ((status ?? "").toLowerCase()) {
    case "successful":
    case "success":
      return "successful";
    case "failed":
      return "failed";
    case "pending":
      return "pending";
    default:
      return "unknown";
  }
}

/** Convert a Lipila major-unit amount to minor units, or null if unparseable. */
export function lipilaAmountToMinor(amount: unknown): number | null {
  let raw: string;
  if (typeof amount === "number" && Number.isFinite(amount) && amount >= 0) raw = amount.toFixed(4);
  else if (typeof amount === "string") raw = amount.trim();
  else return null;
  // Lipila returns decimals such as 3.0000. Accept extra decimals only when
  // they are zeros; anything finer than a ngwee is treated as unparseable so
  // the payment is flagged for review rather than silently rounded.
  const m = /^(\d{1,10})(?:\.(\d{1,2})(\d*))?$/.exec(raw);
  if (!m || (m[3] && /[1-9]/.test(m[3]))) return null;
  return parseMoneyToMinor(m[2] ? `${m[1]}.${m[2]}` : m[1]);
}

function minorToLipilaAmount(minor: number): number {
  // Serialised as a JSON number with at most 2 decimals, e.g. 125.5
  return Number(minorToDecimalString(minor));
}

/**
 * Normalise Zambian mobile numbers to Lipila's 260XXXXXXXXX format.
 * Accepts 0971234567, 971234567, +260971234567, 260 97 123 4567.
 */
export function normalizeZambianMsisdn(input: string): string | null {
  const digits = input.replace(/[^\d]/g, "");
  let national: string;
  if (digits.startsWith("260") && digits.length === 12) national = digits.slice(3);
  else if (digits.startsWith("0") && digits.length === 10) national = digits.slice(1);
  else if (digits.length === 9) national = digits;
  else return null;
  if (!/^(7|9)[5-7]\d{7}$/.test(national)) return null;
  return `260${national}`;
}

export function detectOperator(msisdn: string): "MTN" | "Airtel" | "Zamtel" | null {
  const prefix = msisdn.slice(3, 5);
  if (prefix === "96" || prefix === "76") return "MTN";
  if (prefix === "97" || prefix === "77") return "Airtel";
  if (prefix === "95" || prefix === "75") return "Zamtel";
  return null;
}

async function request(
  method: "GET" | "POST",
  pathname: string,
  opts: { body?: unknown; query?: Record<string, string>; callbackUrl?: string } = {},
): Promise<LipilaTransaction> {
  const cfg = lipilaConfig();
  if (!cfg.apiKey) throw new LipilaError("Lipila is not configured (LIPILA_API_KEY missing).");
  const url = new URL(pathname, cfg.baseUrl);
  for (const [k, v] of Object.entries(opts.query ?? {})) url.searchParams.set(k, v);

  const headers: Record<string, string> = { accept: "application/json", "x-api-key": cfg.apiKey };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.callbackUrl) headers.callbackUrl = opts.callbackUrl;

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(cfg.timeoutMs),
      cache: "no-store",
      redirect: "error",
    });
  } catch (err) {
    // Network failure / timeout: the provider may or may not have received it.
    throw new LipilaError(`Lipila request failed: ${(err as Error).message}`, undefined, method === "POST");
  }

  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 500) };
  }

  if (!res.ok) {
    const ambiguous = method === "POST" && (res.status === 408 || res.status === 429 || res.status >= 500);
    const body = json as { message?: unknown } | null;
    const message = typeof body?.message === "string" && body.message ? body.message : `Lipila returned HTTP ${res.status}`;
    throw new LipilaError(message, res.status, ambiguous, json);
  }
  if (!json || typeof json !== "object" || typeof (json as LipilaTransaction).status !== "string") {
    throw new LipilaError("Lipila returned an unexpected response.", res.status, method === "POST", json);
  }
  return json as LipilaTransaction;
}

export async function createMobileMoneyCollection(input: {
  referenceId: string;
  amountMinor: number;
  currency: string;
  accountNumber: string;
  narration: string;
  referenceData: string;
  email?: string;
  callbackUrl: string;
}) {
  return request("POST", "/api/v1/collections/mobile-money", {
    callbackUrl: input.callbackUrl,
    body: {
      referenceId: input.referenceId,
      amount: minorToLipilaAmount(input.amountMinor),
      narration: input.narration.slice(0, 100),
      accountNumber: input.accountNumber,
      currency: input.currency,
      referenceData: input.referenceData.slice(0, 100),
      ...(input.email ? { email: input.email } : {}),
    },
  });
}

export async function createCardCollection(input: {
  referenceId: string;
  amountMinor: number;
  currency: string;
  narration: string;
  accountNumber: string;
  backUrl: string;
  referenceData: string;
  callbackUrl: string;
  customer: {
    firstName: string;
    lastName: string;
    phoneNumber: string;
    email: string;
    city: string;
    country: string;
    address: string;
    zip: string;
  };
}) {
  return request("POST", "/api/v1/collections/card", {
    callbackUrl: input.callbackUrl,
    body: {
      customerInfo: input.customer,
      collectionRequest: {
        referenceId: input.referenceId,
        amount: minorToLipilaAmount(input.amountMinor),
        narration: input.narration.slice(0, 100),
        accountNumber: input.accountNumber,
        currency: input.currency,
        backUrl: input.backUrl,
        referenceData: input.referenceData.slice(0, 100),
      },
    },
  });
}

export async function checkCollectionStatus(referenceId: string) {
  return request("GET", "/api/v1/collections/check-status", { query: { referenceId } });
}

// ---------------------------------------------------------------------------
// Webhook verification
// ---------------------------------------------------------------------------

const WEBHOOK_TOLERANCE_SECONDS = 300;

function decodeSecret(secret: string): Buffer | null {
  const value = secret.trim().replace(/^whsec_/, "");
  if (!value) return null;
  const key = Buffer.from(value, "base64");
  return key.length > 0 ? key : null;
}

export type WebhookVerification =
  | { ok: true; id: string; timestamp: number }
  | { ok: false; reason: string };

/** Verify a Lipila webhook against the raw request body (never re-serialised JSON). */
export function verifyWebhookSignature(
  rawBody: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret = lipilaConfig().webhookSecret,
  nowSeconds = Math.floor(Date.now() / 1000),
): WebhookVerification {
  const key = decodeSecret(secret);
  if (!key) return { ok: false, reason: "webhook_secret_not_configured" };
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return { ok: false, reason: "missing_headers" };
  if (id.length > 255 || id.includes(".")) return { ok: false, reason: "invalid_id" };
  if (!/^\d+$/.test(timestamp)) return { ok: false, reason: "invalid_timestamp" };
  const ts = Number(timestamp);
  if (Math.abs(nowSeconds - ts) > WEBHOOK_TOLERANCE_SECONDS) return { ok: false, reason: "stale_timestamp" };

  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${rawBody}`).digest();
  const valid = signature
    .split(/\s+/)
    .filter(Boolean)
    .some((entry) => {
      const [version, sig] = entry.split(",", 2);
      if (version !== "v1" || !sig) return false;
      const provided = Buffer.from(sig, "base64");
      return provided.length === expected.length && timingSafeEqual(provided, expected);
    });
  return valid ? { ok: true, id, timestamp: ts } : { ok: false, reason: "invalid_signature" };
}
