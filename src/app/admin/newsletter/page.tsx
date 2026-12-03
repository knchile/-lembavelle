import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { setSubscriberStatusAction } from "@/actions/admin";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { FilterTabs, str } from "@/components/admin/filter-bar";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert, StatusBadge, Table } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/utils";
import { requireAdmin } from "../guard";

export default async function AdminNewsletter({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const status = str((await searchParams).status) || "subscribed";
  const n = schema.newsletterSubscribers;
  const [rows, counts] = await Promise.all([
    db.select().from(n).where(status === "all" ? undefined : eq(n.status, status)).orderBy(desc(n.createdAt)).limit(500),
    db.select({ status: n.status, c: sql<number>`count(*)::int` }).from(n).groupBy(n.status),
  ]);
  const count = Object.fromEntries(counts.map((c) => [c.status, c.c]));
  const provider = process.env.NEWSLETTER_PROVIDER || "database";
  return (
    <>
      <PageHeader
        title="Newsletter"
        description="Subscribers collected from the homepage and footer."
        actions={<a className="text-sm text-forest underline" href="/api/admin/export?type=subscribers">Export CSV</a>}
      />
      <Alert tone="info" className="mb-6">
        Provider: <strong>{provider}</strong>. {provider === "database" ? "Subscribers are stored here only — export the CSV into your email tool, or set NEWSLETTER_PROVIDER=brevo to sync automatically." : "New subscribers are synced to the provider."}
      </Alert>
      <FilterTabs basePath="/admin/newsletter" param="status" current={status} options={[{ value: "subscribed", label: "Subscribed", count: count.subscribed ?? 0 }, { value: "unsubscribed", label: "Unsubscribed", count: count.unsubscribed ?? 0 }, { value: "all", label: "All" }]} />
      <Table>
        <thead><tr><th>Email</th><th>Name</th><th>Status</th><th>Joined</th><th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.email}</td>
              <td>{r.name ?? "—"}</td>
              <td><StatusBadge status={r.status} /></td>
              <td>{formatDateTime(r.createdAt)}</td>
              <td>
                <form action={setSubscriberStatusAction}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="status" value={r.status === "subscribed" ? "unsubscribed" : "subscribed"} />
                  <SubmitButton size="sm" variant="link">{r.status === "subscribed" ? "Unsubscribe" : "Resubscribe"}</SubmitButton>
                </form>
              </td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-ink-soft">No subscribers.</td></tr>}
        </tbody>
      </Table>
    </>
  );
}
