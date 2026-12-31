import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { resolveMessageAction } from "@/actions/admin";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { PhoneLinks } from "@/components/admin/phone-links";
import { FilterTabs, str } from "@/components/admin/filter-bar";
import { SubmitButton } from "@/components/forms/submit-button";
import { Badge, EmptyState } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/utils";
import { requireAdmin } from "../guard";

export default async function AdminMessages({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const status = str((await searchParams).status) || "open";
  const m = schema.contactMessages;
  const u = schema.users;
  const rows = await db
    .select({ msg: m, accountId: u.id, accountPhone: u.phone, accountCountry: u.country })
    .from(m)
    .leftJoin(u, eq(sql`lower(${u.email})`, sql`lower(${m.email})`))
    .where(status === "all" ? undefined : eq(m.isResolved, status === "resolved"))
    .orderBy(desc(m.createdAt))
    .limit(200);
  return (
    <>
      <PageHeader title="Messages" description="Enquiries from the contact form." />
      <FilterTabs basePath="/admin/messages" param="status" current={status} options={[{ value: "open", label: "Open" }, { value: "resolved", label: "Resolved" }, { value: "all", label: "All" }]} />
      {rows.length === 0 ? (
        <EmptyState title="Inbox zero." />
      ) : (
        <ul className="divide-y divide-forest/10 border-y hairline">
          {rows.map(({ msg: r, accountId, accountPhone, accountCountry }) => (
            <li key={r.id} className="py-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm">
                  <strong>{r.name}</strong> · <a className="text-forest underline" href={`mailto:${r.email}`}>{r.email}</a> <Badge>{r.topic}</Badge>
                </p>
                <form action={resolveMessageAction}>
                  <input type="hidden" name="id" value={r.id} />
                  <SubmitButton size="sm" variant="secondary">{r.isResolved ? "Reopen" : "Mark resolved"}</SubmitButton>
                </form>
              </div>
              {(r.phone || accountPhone || accountId) && (
                <p className="mt-1 flex flex-wrap gap-x-4 text-sm">
                  {r.phone && <PhoneLinks phone={r.phone} country={accountCountry ?? "ZM"} />}
                  {accountPhone && accountPhone !== r.phone && (
                    <span>
                      <span className="text-ink-soft">On their account:</span> <PhoneLinks phone={accountPhone} country={accountCountry} />
                    </span>
                  )}
                  {accountId && <Link className="text-forest underline" href={`/admin/users/${accountId}`}>View account</Link>}
                </p>
              )}
              <p className="mt-2 whitespace-pre-line text-sm text-ink-soft">{r.message}</p>
              <p className="mt-2 text-xs text-sage-dark">{formatDateTime(r.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
