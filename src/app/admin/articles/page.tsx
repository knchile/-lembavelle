import Link from "next/link";
import { desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { ARTICLE_CATEGORIES } from "@/components/layout/cards";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, StatusBadge, Table } from "@/components/ui/misc";
import { formatDate } from "@/lib/utils";
import { requireStaff } from "../guard";

export default async function AdminArticles() {
  await requireStaff();
  const rows = await db.select().from(schema.blogArticles).orderBy(desc(schema.blogArticles.updatedAt)).limit(200);
  return (
    <>
      <PageHeader title="The Reading Room" description="Interviews, reviews, news and guides." actions={<ButtonLink href="/admin/articles/new">New article</ButtonLink>} />
      {rows.length === 0 ? (
        <EmptyState title="No articles yet." action={<ButtonLink href="/admin/articles/new">Write the first article</ButtonLink>} />
      ) : (
        <Table>
          <thead><tr><th>Title</th><th>Category</th><th>Status</th><th>Published</th><th>Updated</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td><Link className="font-medium text-forest hover:underline" href={`/admin/articles/${a.id}`}>{a.title}</Link></td>
                <td>{ARTICLE_CATEGORIES[a.category] ?? a.category}</td>
                <td><StatusBadge status={a.status} /></td>
                <td>{a.publishedAt ? formatDate(a.publishedAt, { day: "numeric", month: "short", year: "numeric" }) : "—"}</td>
                <td>{formatDate(a.updatedAt, { day: "numeric", month: "short", year: "numeric" })}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
