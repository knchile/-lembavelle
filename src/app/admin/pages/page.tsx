import Link from "next/link";
import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { Table } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/utils";
import { requireStaff } from "../guard";

export default async function AdminPages() {
  await requireStaff();
  const pages = await db.select().from(schema.sitePages).orderBy(asc(schema.sitePages.slug));
  return (
    <>
      <PageHeader title="Site pages" description="About Us, Become an Author, Terms, Privacy and other static pages." />
      <Table>
        <thead><tr><th>Page</th><th>URL</th><th>Updated</th></tr></thead>
        <tbody>
          {pages.map((p) => (
            <tr key={p.id}>
              <td><Link className="font-medium text-forest hover:underline" href={`/admin/pages/${p.slug}`}>{p.title}</Link></td>
              <td className="font-mono text-xs">/{p.slug}</td>
              <td>{formatDateTime(p.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}
