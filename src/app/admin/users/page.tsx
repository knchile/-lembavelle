import Link from "next/link";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { PhoneLinks } from "@/components/admin/phone-links";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { FilterTabs, pageParam, SearchBox, str } from "@/components/admin/filter-bar";
import { Pagination } from "@/components/books/pagination";
import { Badge, StatusBadge, Table } from "@/components/ui/misc";
import { formatDate } from "@/lib/utils";
import { requireAdmin } from "../guard";

const ROLES = ["reader", "author", "editor", "admin", "super_admin"] as const;
const PER_PAGE = 40;

export default async function AdminUsers({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const role = str(sp.role);
  const q = str(sp.q).trim();
  const page = pageParam(sp.page);
  const u = schema.users;
  const conds: SQL[] = [];
  if ((ROLES as readonly string[]).includes(role)) conds.push(eq(u.role, role as (typeof ROLES)[number]));
  if (role === "suspended") conds.push(eq(u.status, "suspended"));
  if (q) conds.push(or(ilike(u.email, `%${q}%`), ilike(u.fullName, `%${q}%`), ilike(u.phone, `%${q}%`))!);
  const where = conds.length ? and(...conds) : undefined;
  const [rows, [{ n }]] = await Promise.all([
    db
      .select({
        id: u.id, fullName: u.fullName, email: u.email, phone: u.phone, country: u.country, role: u.role, status: u.status, emailVerifiedAt: u.emailVerifiedAt,
        createdAt: u.createdAt, lastLoginAt: u.lastLoginAt,
      })
      .from(u)
      .where(where)
      .orderBy(desc(u.createdAt))
      .limit(PER_PAGE)
      .offset((page - 1) * PER_PAGE),
    db.select({ n: sql<number>`count(*)::int` }).from(u).where(where),
  ]);
  return (
    <>
      <PageHeader title="Users" description="Readers, authors and staff accounts." />
      <FilterTabs
        basePath="/admin/users"
        param="role"
        current={role}
        keep={{ q }}
        options={[{ value: "", label: "All" }, ...ROLES.map((r) => ({ value: r, label: r.replace("_", " ") })), { value: "suspended", label: "Suspended" }]}
      />
      <SearchBox basePath="/admin/users" q={q} placeholder="Search name, email or phone" hidden={{ role }} />
      <Table>
        <thead>
          <tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Status</th><th>Joined</th><th>Last sign-in</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><Link href={`/admin/users/${r.id}`} className="font-medium text-forest hover:underline">{r.fullName}</Link></td>
              <td>{r.email} {!r.emailVerifiedAt && <Badge tone="warning">unverified</Badge>}</td>
              <td>{r.phone ? <PhoneLinks phone={r.phone} country={r.country} /> : "—"}</td>
              <td className="capitalize">{r.role.replace("_", " ")}</td>
              <td><StatusBadge status={r.status} /></td>
              <td className="whitespace-nowrap">{formatDate(r.createdAt, { day: "numeric", month: "short", year: "numeric" })}</td>
              <td className="whitespace-nowrap">{r.lastLoginAt ? formatDate(r.lastLoginAt, { day: "numeric", month: "short", year: "numeric" }) : "—"}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-ink-soft">No users match.</td></tr>}
        </tbody>
      </Table>
      <Pagination page={page} pages={Math.ceil(n / PER_PAGE)} params={{ role, q }} basePath="/admin/users" />
    </>
  );
}
