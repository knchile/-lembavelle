import "server-only";
import { renderEmail, sendEmail } from "./email";

/**
 * Emails the site owner when the live site starts failing. It never touches
 * the database, so alerts still go out when the database is down. Alerts are
 * throttled per kind of failure, so an outage sends one email rather than one
 * per visitor. The throttle is per server instance, so a busy outage may send
 * a few emails, never hundreds.
 */
const THROTTLE_MS = 15 * 60 * 1000;
const lastSent = new Map<string, number>();

export function alertRecipient() {
  return process.env.ALERT_EMAIL || process.env.SMTP_USER || "";
}

export type FailureKind = "database" | "server";

export function classifyError(err: unknown): {
  kind: FailureKind;
  summary: string;
} {
  const e = err as {
    message?: string;
    cause?: { message?: string; code?: string };
    code?: string;
  };
  const cause = e?.cause?.message ?? "";
  const message = e?.message ?? String(err);
  const isDb =
    /Failed query|PostgresError|ECONNREFUSED|ETIMEDOUT|connect|password authentication/i.test(
      message,
    ) ||
    Boolean(e?.cause?.code) ||
    /quota|PostgresError/i.test(cause);
  const summary = (cause || message).split("\n")[0].slice(0, 300);
  return { kind: isDb ? "database" : "server", summary };
}

export async function sendOutageAlert(opts: {
  kind: FailureKind;
  summary: string;
  path?: string;
  digest?: string;
}) {
  const to = alertRecipient();
  if (!to) return;
  const now = Date.now();
  if (now - (lastSent.get(opts.kind) ?? 0) < THROTTLE_MS) return;
  lastSent.set(opts.kind, now);
  const when = new Date().toLocaleString("en-GB", {
    timeZone: "Africa/Lusaka",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const headline =
    opts.kind === "database"
      ? "The database is refusing requests, so pages are failing for visitors."
      : "A server error is stopping pages from loading.";
  const paragraphs = [
    headline,
    `Time: ${when} (Lusaka)\nPage: ${opts.path ?? "unknown"}\nError: ${opts.summary}${opts.digest ? `\nDigest: ${opts.digest}` : ""}`,
    opts.kind === "database" && /quota/i.test(opts.summary)
      ? "This looks like the Neon database quota again. Check Neon → Billing."
      : "Check Vercel → lembavelle-fip5 → Logs, or forward this email to your developer.",
    "You'll get at most one of these every 15 minutes while the problem lasts.",
  ];
  const html = renderEmail({
    heading: "⚠️ Lembavelle is having problems",
    paragraphs,
  });
  const text = paragraphs.join("\n\n");
  await sendEmail({
    to,
    subject: `⚠️ Lembavelle problem: ${opts.kind === "database" ? "database" : "server"} error`,
    html,
    text,
  });
}
