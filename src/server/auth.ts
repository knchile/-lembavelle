import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Role, User } from "@/db/schema";
import { randomToken, sha256 } from "@/lib/crypto";
import { env } from "@/lib/env";

export const SESSION_COOKIE = env.isProd ? "__Host-lv_session" : "lv_session";
const SESSION_TTL_DAYS = 30;

export type SessionUser = Pick<
  User,
  "id" | "email" | "fullName" | "role" | "status" | "emailVerifiedAt" | "country" | "phone"
>;

export const ROLE_RANK: Record<Role, number> = {
  reader: 1,
  author: 2,
  editor: 3,
  admin: 4,
  super_admin: 5,
};

export const isAdminRole = (role: Role) => role === "admin" || role === "super_admin";
export const isStaffRole = (role: Role) => isAdminRole(role) || role === "editor";

export async function createSession(userId: string, meta: { ip?: string; userAgent?: string } = {}) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400_000);
  await db.insert(schema.sessions).values({
    tokenHash: sha256(token),
    userId,
    expiresAt,
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  // Opportunistic cleanup of expired sessions.
  await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, new Date()));
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, sha256(token)));
  jar.delete(SESSION_COOKIE);
}

export async function destroyAllSessionsForUser(userId: string) {
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
}

/** Resolve the current user from the session cookie (memoised per request). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const rows = await db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      fullName: schema.users.fullName,
      role: schema.users.role,
      status: schema.users.status,
      emailVerifiedAt: schema.users.emailVerifiedAt,
      country: schema.users.country,
      phone: schema.users.phone,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.tokenHash, sha256(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  const user = rows[0];
  if (!user || user.status !== "active") return null;
  return user;
});

export class AuthError extends Error {
  constructor(
    message: string,
    public code: "unauthenticated" | "forbidden" | "unverified" = "forbidden",
  ) {
    super(message);
  }
}

/** For server actions / route handlers: throw instead of redirecting. */
export async function assertUser(opts: { roles?: Role[]; verified?: boolean } = {}) {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Please sign in to continue.", "unauthenticated");
  if (opts.roles && !opts.roles.includes(user.role)) throw new AuthError("You do not have permission to do that.");
  if (opts.verified && !user.emailVerifiedAt) throw new AuthError("Please verify your email address first.", "unverified");
  return user;
}

/** For pages: redirect to sign-in / home when unauthorized. */
export async function requireUser(opts: { roles?: Role[]; next?: string; verified?: boolean } = {}) {
  const user = await getCurrentUser();
  if (!user) redirect(`/sign-in${opts.next ? `?next=${encodeURIComponent(opts.next)}` : ""}`);
  if (opts.roles && !opts.roles.includes(user.role)) redirect("/?denied=1");
  if (opts.verified && !user.emailVerifiedAt) redirect("/verify-email?pending=1");
  return user;
}

export const ADMIN_ROLES: Role[] = ["admin", "super_admin"];
export const STAFF_ROLES: Role[] = ["admin", "super_admin", "editor"];
export const AUTHOR_ROLES: Role[] = ["author"];
