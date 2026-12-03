import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { isAdminRole, requireUser } from "@/server/auth";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export const metadata: Metadata = { title: "Administration", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser({ roles: ["super_admin", "admin", "editor"], next: "/admin" });
  const [counts] = (await db.execute(sql`
    SELECT
      (SELECT count(*)::int FROM books WHERE status IN ('submitted','under_review')) AS review,
      (SELECT count(*)::int FROM books WHERE pending_changes IS NOT NULL) AS changes,
      (SELECT count(*)::int FROM withdrawal_requests WHERE status IN ('requested','approved')) AS withdrawals,
      (SELECT count(*)::int FROM contact_messages WHERE NOT is_resolved) AS messages
  `)) as unknown as { review: number; changes: number; withdrawals: number; messages: number }[];

  const editorLinks = [
    { href: "/admin", label: "Overview" },
    { href: "/admin/books", label: "Books", badge: counts.review + counts.changes },
    { href: "/admin/reviews", label: "Reviews" },
    { href: "/admin/articles", label: "The Reading Room" },
    { href: "/admin/pages", label: "Site pages" },
  ];
  const adminLinks = [
    ...editorLinks.slice(0, 2),
    { href: "/admin/users", label: "Users" },
    { href: "/admin/orders", label: "Orders" },
    { href: "/admin/payments", label: "Payments" },
    { href: "/admin/withdrawals", label: "Withdrawals", badge: counts.withdrawals },
    { href: "/admin/reports", label: "Reports" },
    ...editorLinks.slice(2),
    { href: "/admin/categories", label: "Categories" },
    { href: "/admin/content", label: "Homepage banners" },
    { href: "/admin/newsletter", label: "Newsletter" },
    { href: "/admin/messages", label: "Messages", badge: counts.messages },
    { href: "/admin/settings", label: "Settings" },
    { href: "/admin/audit", label: "Audit log" },
  ];
  return (
    <DashboardShell title="Administration" links={isAdminRole(user.role) ? adminLinks : editorLinks}>
      {children}
    </DashboardShell>
  );
}
