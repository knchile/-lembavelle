import type { Metadata } from "next";
import { requireUser } from "@/server/auth";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Alert } from "@/components/ui/misc";
import Link from "next/link";

export const metadata: Metadata = { title: "Author dashboard", robots: { index: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser({ roles: ["author"], next: "/dashboard" });
  return (
    <DashboardShell
      title="Author dashboard"
      links={[
        { href: "/dashboard", label: "Overview" },
        { href: "/dashboard/books", label: "My books" },
        { href: "/dashboard/sales", label: "Sales" },
        { href: "/dashboard/earnings", label: "Earnings & withdrawals" },
        { href: "/dashboard/profile", label: "Public profile" },
      ]}
    >
      {!user.emailVerifiedAt && (
        <Alert tone="warning" className="mb-6">
          Please verify your email address before submitting books or requesting withdrawals.{" "}
          <Link href="/verify-email?pending=1" className="underline">
            Resend verification
          </Link>
        </Alert>
      )}
      {children}
    </DashboardShell>
  );
}
