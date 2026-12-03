import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/auth";
import { markNotificationsReadAction } from "@/actions/reader";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = await requireUser({ next: "/notifications" });
  const items = await db
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, user.id))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(100);
  const unread = items.some((i) => !i.readAt);
  return (
    <div className="container-page max-w-3xl py-12 md:py-16">
      <div className="mb-8 flex items-end justify-between border-b hairline pb-6">
        <h1 className="text-5xl text-forest">Notifications</h1>
        {unread && (
          <form action={markNotificationsReadAction}>
            <Button variant="secondary" size="sm">
              Mark all as read
            </Button>
          </form>
        )}
      </div>
      {items.length ? (
        <ul className="divide-y divide-forest/10">
          {items.map((n) => (
            <li key={n.id} className={`flex gap-4 py-5 ${n.readAt ? "opacity-70" : ""}`}>
              <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-forest"}`} />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-charcoal">{n.href ? <Link href={n.href} className="hover:text-forest">{n.title}</Link> : n.title}</p>
                {n.body && <p className="mt-1 text-sm text-ink-soft">{n.body}</p>}
                <p className="mt-1 text-xs text-sage-dark">{formatDateTime(n.createdAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="You're all caught up." />
      )}
    </div>
  );
}
