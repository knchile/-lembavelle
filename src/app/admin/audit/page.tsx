import { desc, eq, ilike, and, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { pageParam, SearchBox, str } from "@/components/admin/filter-bar";
import { Pagination } from "@/components/books/pagination";
import { Table } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/utils";
import { requireAdmin } from "../guard";

const PER_PAGE = 50;

export default async function AdminAudit({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = str(sp.q).trim();
  const page = pageParam(sp.page);
  const a = schema.auditLogs;
  const conds: SQL[] = [];
  if (q) conds.push(ilike(a.action, `%${q}%`));
  const rows = await db
    .select({ log: a, actor: schema.users.fullName })
    .from(a)
    .leftJoin(schema.users, eq(schema.users.id, a.actorId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(a.createdAt))
    .limit(PER_PAGE + 1)
    .offset((page - 1) * PER_PAGE);
  const more = rows.length > PER_PAGE;
  return (
    <>
      <PageHeader title="Audit log" description="Security-relevant and administrative actions. Entries cannot be edited." />
      <SearchBox basePath="/admin/audit" q={q} placeholder="Filter by action, e.g. book. or withdrawal" />
      <Table>
        <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
        <tbody>
          {rows.slice(0, PER_PAGE).map(({ log, actor }) => (
            <tr key={log.id} className="align-top">
              <td className="whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
              <td>{actor ?? (log.actorId ? "deleted user" : "system")}<div className="text-xs text-ink-soft">{log.ipAddress}</div></td>
              <td className="font-mono text-xs">{log.action}</td>
              <td className="text-xs">{log.entityType}<div className="font-mono text-ink-soft">{log.entityId}</div></td>
              <td><pre className="max-w-[360px] overflow-x-auto whitespace-pre-wrap break-all text-[11px] text-ink-soft">{log.details ? JSON.stringify(log.details) : ""}</pre></td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pagination page={page} pages={more ? page + 1 : page} params={{ q }} basePath="/admin/audit" />
    </>
  );
}
