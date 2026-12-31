"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { fail, type ActionState, zodErrors } from "@/lib/action";
import { hashPassword, randomToken, sha256, verifyPassword } from "@/lib/crypto";
import { env } from "@/lib/env";
import { clientIp, userAgent } from "@/lib/request";
import { SIGNUP_SOURCE_VALUES, UTM_COOKIE, UTM_KEYS } from "@/lib/signup-sources";
import { slugify } from "@/lib/utils";
import { audit } from "@/server/audit";
import {
  createSession,
  destroyAllSessionsForUser,
  destroySession,
  getCurrentUser,
  isStaffRole,
} from "@/server/auth";
import { mergeGuestCart } from "@/server/cart";
import { renderEmail, sendEmail } from "@/server/email";
import { rateLimit } from "@/server/rate-limit";
import { pendingTwoFactor, requiresTwoFactor, startTwoFactor, verifyTwoFactorCode } from "@/server/two-factor";

const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(200)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Include at least one letter and one number.");

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(160),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(320),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s-]{7,20}$/, "Enter a valid phone number.")
    .optional()
    .or(z.literal("")),
  country: z.string().length(2, "Choose your country.").or(z.literal("OTHER")),
  password: passwordSchema,
  penName: z.string().trim().max(160).optional().or(z.literal("")),
  signupSource: z.enum(SIGNUP_SOURCE_VALUES, { message: "Please tell us how you heard about us." }).optional().or(z.literal("")),
  signupSourceDetail: z.string().trim().max(120).optional().or(z.literal("")),
  accept: z.literal("on", { message: "Please accept the terms to continue." }),
});

/** Campaign tags remembered by CampaignCapture; only known keys, short values. */
async function readCampaignTags(): Promise<Record<string, string> | null> {
  const raw = (await cookies()).get(UTM_COOKIE)?.value;
  if (!raw) return null;
  try {
    const data = JSON.parse(decodeURIComponent(raw)) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const k of [...UTM_KEYS, "landing"]) {
      const v = data[k];
      if (typeof v === "string" && v) out[k] = v.slice(0, 100);
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

/** Safe internal redirect target (prevents open redirects). */
function safeNext(next: FormDataEntryValue | null, fallback: string) {
  const n = typeof next === "string" ? next : "";
  return n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : fallback;
}

async function sendVerificationEmail(userId: string, email: string, name: string) {
  const token = randomToken(32);
  await db.insert(schema.authTokens).values({
    userId,
    purpose: "email_verification",
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + 48 * 3600_000),
  });
  const link = `${env.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
  await sendEmail({
    to: email,
    subject: "Verify your lembavelle. email address",
    html: renderEmail({
      heading: `Welcome, ${name.split(" ")[0]}.`,
      paragraphs: ["Please confirm your email address to activate your account. This link expires in 48 hours."],
      cta: { label: "Verify email address", href: link },
    }),
    text: `Verify your email: ${link}`,
  });
}

async function register(fd: FormData, role: "reader" | "author"): Promise<ActionState> {
  const ip = await clientIp();
  if (!(await rateLimit(`register:${ip}`, 8, 3600))) return fail("Too many sign-ups from this network. Try again later.", fd);
  const parsed = registerSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail("Please correct the highlighted fields.", fd, zodErrors(parsed.error));
  const d = parsed.data;
  if (role === "author" && !d.phone) return fail("Please correct the highlighted fields.", fd, { phone: "A phone number is required for authors." });
  if (role === "author" && !d.signupSource) {
    return fail("Please correct the highlighted fields.", fd, { signupSource: "Please tell us how you heard about us." });
  }
  const campaign = await readCampaignTags();

  const [exists] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(sql`lower(${schema.users.email}) = ${d.email}`);
  if (exists) return fail("An account with this email already exists. Try signing in.", fd, { email: "Already registered." });

  const passwordHash = await hashPassword(d.password);
  const user = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(schema.users)
      .values({
        email: d.email,
        fullName: d.fullName,
        phone: d.phone || null,
        country: d.country,
        role,
        passwordHash,
        signupSource: d.signupSource || null,
        signupSourceDetail: d.signupSource === "other" || d.signupSource === "church_school_event" ? d.signupSourceDetail || null : null,
        signupUtm: campaign,
      })
      .returning();
    if (role === "author") {
      const display = d.penName || d.fullName;
      let slug = slugify(display);
      const [taken] = await tx
        .select({ s: schema.authorProfiles.slug })
        .from(schema.authorProfiles)
        .where(eq(schema.authorProfiles.slug, slug));
      if (taken) slug = `${slug}-${randomToken(3).toLowerCase().replace(/[^a-z0-9]/g, "")}`;
      await tx.insert(schema.authorProfiles).values({
        userId: u.id,
        slug,
        penName: d.penName || null,
        displayName: display,
        country: d.country === "OTHER" ? "ZM" : d.country,
      });
    } else {
      await tx.insert(schema.readerProfiles).values({ userId: u.id });
    }
    return u;
  });

  if (campaign) (await cookies()).delete(UTM_COOKIE);
  await sendVerificationEmail(user.id, user.email, user.fullName);
  await audit({
    actorId: user.id,
    action: `user.registered.${role}`,
    entityType: "user",
    entityId: user.id,
    details: { source: d.signupSource || null, utmSource: campaign?.utm_source ?? null },
  });
  await createSession(user.id, { ip, userAgent: await userAgent() });
  await mergeGuestCart(user.id);
  return { ok: true, redirectTo: "/verify-email?pending=1" };
}

export async function registerReaderAction(_: ActionState, fd: FormData) {
  return register(fd, "reader");
}

export async function registerAuthorAction(_: ActionState, fd: FormData) {
  return register(fd, "author");
}

export async function signInAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const ip = await clientIp();
  if (!email || !password) return fail("Enter your email and password.", fd);
  if (!(await rateLimit(`signin:ip:${ip}`, 20, 900)) || !(await rateLimit(`signin:email:${email}`, 8, 900))) {
    return fail("Too many sign-in attempts. Please wait 15 minutes.", fd);
  }
  const [user] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${email}`);
  // Always run a hash comparison to reduce user-enumeration timing differences.
  const ok = user
    ? await verifyPassword(password, user.passwordHash)
    : await verifyPassword(password, "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA");
  if (!user || !ok) return fail("Incorrect email or password.", fd);
  if (user.status === "suspended") return fail("This account has been suspended. Please contact support.", fd);

  const fallback = user.role === "author" ? "/dashboard" : isStaffRole(user.role) ? "/admin" : "/library";
  const next = safeNext(fd.get("next"), fallback);
  if (requiresTwoFactor(user)) {
    if (!(await rateLimit(`2fa:send:${user.id}`, 5, 900))) return fail("Too many sign-in codes requested. Please wait 15 minutes.", fd);
    if (!(await startTwoFactor(user, next))) return fail("We couldn't send your sign-in code. Please try again in a few minutes.", fd);
    return { ok: true, redirectTo: "/sign-in/verify" };
  }
  await completeSignIn(user.id, ip);
  return { ok: true, redirectTo: next };
}

async function completeSignIn(userId: string, ip: string) {
  await createSession(userId, { ip, userAgent: await userAgent() });
  await db.update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, userId));
  await mergeGuestCart(userId);
}

/** Second step of sign-in: check the emailed code, then create the session. */
export async function verifyTwoFactorAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const result = await verifyTwoFactorCode(String(fd.get("code") ?? ""));
  if (!result.ok) {
    if (result.reason === "expired") return fail("This code has expired. Please sign in again.");
    if (result.reason === "locked") return fail("Too many wrong codes. Wait 10 minutes, then sign in again.");
    return fail("That code isn't right. Check the latest email and try again.", fd, { code: "Incorrect code." });
  }
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, result.userId));
  if (!user || user.status === "suspended") return fail("This account can't sign in. Please contact support.");
  await completeSignIn(user.id, await clientIp());
  await audit({ actorId: user.id, action: "user.signed_in_2fa", entityType: "user", entityId: user.id });
  // Redirect server-side: re-rendering the verify page now that a session
  // exists would otherwise send the user to the default page first.
  redirect(result.next);
}

export async function resendTwoFactorAction(_: ActionState): Promise<ActionState> {
  const pending = await pendingTwoFactor();
  if (!pending) return fail("Your sign-in has expired. Please sign in again.");
  if (!(await rateLimit(`2fa:send:${pending.u}`, 5, 900))) return fail("Too many codes requested. Please wait 15 minutes.");
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, pending.u));
  if (!user) return fail("Please sign in again.");
  if (!(await startTwoFactor(user, pending.n))) return fail("We couldn't send a new code. Please try again shortly.");
  return { ok: true, message: "A new code is on its way." };
}

/** Turn email sign-in codes on or off (password required). Staff can't turn them off. */
export async function setTwoFactorAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const session = await getCurrentUser();
  if (!session) return fail("Please sign in again.");
  const enable = fd.get("enable") === "1";
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, session.id));
  if (!user) return fail("Please sign in again.");
  if (!(await rateLimit(`2fa:toggle:${user.id}`, 10, 900))) return fail("Too many attempts. Please wait 15 minutes.");
  if (!(await verifyPassword(String(fd.get("password") ?? ""), user.passwordHash))) {
    return fail("Your password is incorrect.", fd, { password: "Incorrect password." });
  }
  if (!enable && isStaffRole(user.role)) return fail("Sign-in codes are always required for staff accounts.");
  await db.update(schema.users).set({ twoFactorEnabled: enable, updatedAt: new Date() }).where(eq(schema.users.id, user.id));
  await audit({ actorId: user.id, action: enable ? "user.2fa_enabled" : "user.2fa_disabled", entityType: "user", entityId: user.id });
  return { ok: true, message: enable ? "Two-step sign-in is on. We'll email you a code each time you sign in." : "Two-step sign-in is off." };
}

export async function signOutAction(fd?: FormData) {
  await destroySession();
  redirect(safeNext(fd?.get("next") ?? null, "/"));
}

/** Consume a verification token and link guest purchases made with this email. */
export async function verifyEmailToken(token: string): Promise<"ok" | "invalid"> {
  const [row] = await db
    .select()
    .from(schema.authTokens)
    .where(
      and(
        eq(schema.authTokens.tokenHash, sha256(token)),
        eq(schema.authTokens.purpose, "email_verification"),
        isNull(schema.authTokens.usedAt),
        gt(schema.authTokens.expiresAt, new Date()),
      ),
    );
  if (!row) return "invalid";
  await db.transaction(async (tx) => {
    await tx.update(schema.authTokens).set({ usedAt: new Date() }).where(eq(schema.authTokens.id, row.id));
    const [u] = await tx
      .update(schema.users)
      .set({ emailVerifiedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.users.id, row.userId))
      .returning();
    // Only a verified owner of the address may claim guest purchases.
    await tx
      .update(schema.readerLibraries)
      .set({ userId: u.id })
      .where(and(isNull(schema.readerLibraries.userId), sql`lower(${schema.readerLibraries.email}) = lower(${u.email})`));
  });
  return "ok";
}

export async function resendVerificationAction(_: ActionState): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Please sign in first." };
  if (user.emailVerifiedAt) return { ok: true, message: "Your email is already verified." };
  if (!(await rateLimit(`verify-resend:${user.id}`, 3, 3600))) return { error: "Please wait before requesting another email." };
  await sendVerificationEmail(user.id, user.email, user.fullName);
  return { ok: true, message: `A new verification link was sent to ${user.email}.` };
}

export async function forgotPasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const ip = await clientIp();
  const generic: ActionState = { ok: true, message: "If an account exists for that address, a reset link is on its way." };
  if (!z.string().email().safeParse(email).success) return fail("Enter a valid email address.", fd);
  if (!(await rateLimit(`forgot:${ip}`, 5, 3600)) || !(await rateLimit(`forgot:${email}`, 3, 3600))) return generic;
  const [user] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${email}`);
  if (user && user.status === "active") {
    const token = randomToken(32);
    await db.insert(schema.authTokens).values({
      userId: user.id,
      purpose: "password_reset",
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + 3600_000),
    });
    const link = `${env.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
    await sendEmail({
      to: user.email,
      subject: "Reset your lembavelle. password",
      html: renderEmail({
        heading: "Reset your password",
        paragraphs: ["Use the button below to choose a new password. The link expires in one hour. If you did not request this, you can ignore this email."],
        cta: { label: "Choose a new password", href: link },
      }),
      text: `Reset your password: ${link}`,
    });
  }
  return generic;
}

export async function resetPasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const token = String(fd.get("token") ?? "");
  const pw = passwordSchema.safeParse(fd.get("password"));
  if (!pw.success) return fail("Please choose a stronger password.", fd, { password: pw.error.issues[0].message });
  if (fd.get("password") !== fd.get("confirm")) return fail("Passwords do not match.", fd, { confirm: "Passwords do not match." });
  const [row] = await db
    .select()
    .from(schema.authTokens)
    .where(
      and(
        eq(schema.authTokens.tokenHash, sha256(token)),
        eq(schema.authTokens.purpose, "password_reset"),
        isNull(schema.authTokens.usedAt),
        gt(schema.authTokens.expiresAt, new Date()),
      ),
    );
  if (!row) return fail("This reset link is invalid or has expired. Please request a new one.");
  await db.transaction(async (tx) => {
    await tx.update(schema.authTokens).set({ usedAt: new Date() }).where(eq(schema.authTokens.id, row.id));
    await tx
      .update(schema.users)
      .set({ passwordHash: await hashPassword(pw.data), updatedAt: new Date() })
      .where(eq(schema.users.id, row.userId));
  });
  await destroyAllSessionsForUser(row.userId);
  await audit({ actorId: row.userId, action: "user.password_reset", entityType: "user", entityId: row.userId });
  return { ok: true, redirectTo: "/sign-in?reset=1" };
}

export async function changePasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return fail("Please sign in.");
  const [row] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
  if (!(await verifyPassword(String(fd.get("current") ?? ""), row.passwordHash))) {
    return fail("Your current password is incorrect.", undefined, { current: "Incorrect password." });
  }
  const pw = passwordSchema.safeParse(fd.get("password"));
  if (!pw.success) return fail("Please choose a stronger password.", undefined, { password: pw.error.issues[0].message });
  await db.update(schema.users).set({ passwordHash: await hashPassword(pw.data) }).where(eq(schema.users.id, user.id));
  await destroyAllSessionsForUser(user.id);
  await createSession(user.id, { ip: await clientIp(), userAgent: await userAgent() });
  await audit({ actorId: user.id, action: "user.password_changed", entityType: "user", entityId: user.id });
  return { ok: true, message: "Password updated. Other devices have been signed out." };
}
