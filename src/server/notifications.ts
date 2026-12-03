import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { env } from "@/lib/env";
import { renderEmail, sendEmail } from "./email";
import { getSetting } from "./settings";

export type NotificationInput = {
  userId: string;
  type: string;
  title: string;
  body?: string;
  href?: string;
};

/** Insert in-app notifications (optionally within a transaction). */
export async function notify(items: NotificationInput[], tx?: Tx) {
  if (items.length === 0) return;
  await (tx ?? db).insert(schema.notifications).values(items);
}

/**
 * Send email copies of notifications to users who opted in. Call this AFTER
 * the transaction that created them has committed.
 */
export async function emailNotifications(items: NotificationInput[]) {
  if (items.length === 0) return;
  if (!(await getSetting("email_notifications_enabled"))) return;
  const users = await db
    .select({ id: schema.users.id, email: schema.users.email, ok: schema.users.emailNotifications })
    .from(schema.users)
    .where(inArray(schema.users.id, [...new Set(items.map((i) => i.userId))]));
  const byId = new Map(users.map((u) => [u.id, u]));
  await Promise.all(
    items.map((n) => {
      const u = byId.get(n.userId);
      if (!u?.ok) return null;
      return sendEmail({
        to: u.email,
        subject: n.title,
        html: renderEmail({
          heading: n.title,
          paragraphs: n.body ? [n.body] : [],
          cta: n.href ? { label: "View on lembavelle.", href: `${env.appUrl}${n.href}` } : undefined,
        }),
      });
    }),
  );
}

export async function notifyAndEmail(items: NotificationInput[]) {
  await notify(items);
  await emailNotifications(items);
}

export async function unreadCount(userId: string) {
  const [row] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.userId, userId), isNull(schema.notifications.readAt)));
  return row?.c ?? 0;
}
