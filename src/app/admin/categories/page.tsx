import { asc, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { deleteCategoryAction, saveCategoryAction } from "@/actions/admin";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Checkbox, Input } from "@/components/ui/input";
import { Card } from "@/components/ui/misc";
import { requireAdmin } from "../guard";

export default async function AdminCategories() {
  await requireAdmin();
  const c = schema.bookCategories;
  const rows = await db
    .select({ cat: c, books: sql<number>`(SELECT count(*)::int FROM books WHERE books.category_id = book_categories.id)` })
    .from(c)
    .orderBy(asc(c.sortOrder), asc(c.name));
  return (
    <>
      <PageHeader title="Categories" description="Shown on the homepage, in Discover filters and in the author submission form." />
      <Card className="mb-8 p-6">
        <h2 className="mb-4 text-xl text-forest">Add a category</h2>
        <ActionForm action={saveCategoryAction} resetOnSuccess className="grid gap-3 sm:grid-cols-[1fr_2fr_100px_auto] sm:items-end">
          <input type="hidden" name="id" value="" />
          <label className="text-xs">Name<Input name="name" required className="mt-1 h-10" /></label>
          <label className="text-xs">Description<Input name="description" className="mt-1 h-10" /></label>
          <label className="text-xs">Order<Input name="sortOrder" type="number" defaultValue={rows.length * 10} className="mt-1 h-10" /></label>
          <SubmitButton size="sm">Add</SubmitButton>
        </ActionForm>
      </Card>
      <div className="space-y-3">
        {rows.map(({ cat, books }) => (
          <Card key={cat.id} className="p-4">
            <ActionForm action={saveCategoryAction} className="grid gap-3 sm:grid-cols-[1fr_2fr_90px_auto_auto] sm:items-end">
              <input type="hidden" name="id" value={cat.id} />
              <label className="text-xs">Name <span className="text-ink-soft">/{cat.slug} · {books} books</span><Input name="name" defaultValue={cat.name} className="mt-1 h-10" /></label>
              <label className="text-xs">Description<Input name="description" defaultValue={cat.description ?? ""} className="mt-1 h-10" /></label>
              <label className="text-xs">Order<Input name="sortOrder" type="number" defaultValue={cat.sortOrder} className="mt-1 h-10" /></label>
              <Checkbox name="isActive" defaultChecked={cat.isActive} label="Active" className="pb-2.5" />
              <SubmitButton size="sm" variant="secondary">Save</SubmitButton>
            </ActionForm>
            <form action={deleteCategoryAction} className="mt-2 text-right">
              <input type="hidden" name="id" value={cat.id} />
              <SubmitButton size="sm" variant="link" confirm={`Delete "${cat.name}"? ${books} book(s) will become uncategorised.`}>Delete</SubmitButton>
            </form>
          </Card>
        ))}
      </div>
    </>
  );
}
