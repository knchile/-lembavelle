import "server-only";
import { randomInt } from "node:crypto";
import { cookies } from "next/headers";
import { env } from "@/lib/env";
import { hmacSign, safeEqual, signPayload, verifyPayload } from "@/lib/crypto";
import { isStaffRole } from "./auth";
import { renderEmail, sendEmail } from "./email";
import { rateLimit } from "./rate-limit";
import type { Role } from "@/db/schema";

/**
 * Two-factor sign-in by email code. After a correct password, users who need
 * it get a 6-digit code by email and must enter it before a session is
 * created. Staff always need it; other users can turn it on in Account
 * settings.
 *
 * The pending challenge lives in a signed, httpOnly cookie that holds only a
 * keyed hash of the code, so it can't be read or forged. Codes expire after
 * 10 minutes and allow 5 attempts.
 */
export const TWO_FACTOR_COOKIE = env.isProd ? "__Host-lv_2fa" : "lv_2fa";
const TTL_SECONDS = 600;

type Challenge = { u: string; h: string; n: string; e: string };

/** Emergency switch (e.g. if email delivery breaks and staff are locked out). */
export function twoFactorDisabled() {
  return process.env.TWO_FACTOR_DISABLED === "true";
}

export function requiresTwoFactor(user: { role: Role; twoFactorEnabled: boolean }) {
  if (twoFactorDisabled()) return false;
  return isStaffRole(user.role) || user.twoFactorEnabled;
}

const codeHash = (userId: string, code: string) => hmacSign(`2fa:${userId}:${code}`);

function maskedEmail(email: string) {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 2)}••••@${domain}`;
}

/** Create a challenge, email the code and set the cookie. False if the email couldn't be sent. */
export async function startTwoFactor(user: { id: string; email: string; fullName: string }, next: string) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { delivered } = await sendEmail({
    to: user.email,
    subject: `${code} is your Lembavelle sign-in code`,
    html: renderEmail({
      heading: "Your sign-in code",
      paragraphs: [
        `Hello ${user.fullName.split(" ")[0]},`,
        `Your Lembavelle sign-in code is:\n${code}`,
        "It expires in 10 minutes. If you didn't just try to sign in, someone may know your password. Change it in Account settings.",
        "Lembavelle will never ask you for this code by phone, WhatsApp or SMS.",
      ],
    }),
    text: `Your Lembavelle sign-in code is ${code}. It expires in 10 minutes. Lembavelle will never ask you for this code.`,
  });
  // In development without SMTP the code is printed to the server log.
  if (!delivered && env.isProd) return false;
  const token = signPayload({ u: user.id, h: codeHash(user.id, code), n: next, e: maskedEmail(user.email) }, TTL_SECONDS);
  (await cookies()).set(TWO_FACTOR_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: "/",
    maxAge: TTL_SECONDS,
  });
  return true;
}

/** The pending challenge, if any (for the verify page). */
export async function pendingTwoFactor() {
  const raw = (await cookies()).get(TWO_FACTOR_COOKIE)?.value;
  return raw ? verifyPayload<Challenge>(raw) : null;
}

export async function clearTwoFactor() {
  (await cookies()).delete(TWO_FACTOR_COOKIE);
}

export type VerifyResult =
  | { ok: true; userId: string; next: string }
  | { ok: false; reason: "expired" | "locked" | "wrong" };

export async function verifyTwoFactorCode(code: string): Promise<VerifyResult> {
  const c = await pendingTwoFactor();
  if (!c) return { ok: false, reason: "expired" };
  if (!(await rateLimit(`2fa:verify:${c.u}`, 5, TTL_SECONDS))) return { ok: false, reason: "locked" };
  const clean = code.replace(/\D/g, "");
  if (clean.length !== 6 || !safeEqual(codeHash(c.u, clean), c.h)) return { ok: false, reason: "wrong" };
  await clearTwoFactor();
  return { ok: true, userId: c.u, next: c.n };
}
