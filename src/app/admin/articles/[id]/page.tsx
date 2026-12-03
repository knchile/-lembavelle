import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { deleteArticleAction, saveArticleAction } from "@/actions/admin";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { ARTICLE_CATEGORIES } from "@/components/layout/cards";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { ImageUpload } from "@/components/forms/uploads";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Card } from "@/components/ui/misc";
import { requireStaff } from "../../guard";

export default async function AdminArticleEditor({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [a] = isNew ? [undefined] : await db.select().from(schema.blogArticles).where(eq(schema.blogArticles.id, id));
  if (!isNew && !a) notFound();

  return (
    <>
      <PageHeader
        title={a ? "Edit article" : "New article"}
        description={a?.status === "published" ? <Link className="underline" href={`/reading-room/${a.slug}`}>View live article</Link> : "Drafts are only visible to staff."}
      />
      <ActionForm action={saveArticleAction} className="grid gap-8 xl:grid-cols-[1fr_300px]">
        <input type="hidden" name="id" value={a?.id ?? ""} />
        <div className="space-y-5">
          <Field label="Title" htmlFor="title" required><Input id="title" name="title" defaultValue={a?.title} required /></Field>
          <Field label="Excerpt" htmlFor="excerpt" hint="One or two sentences shown on cards and in search results."><Textarea id="excerpt" name="excerpt" rows={2} maxLength={400} defaultValue={a?.excerpt ?? ""} /></Field>
          <Field label="Body (Markdown)" htmlFor="body" hint="Supports headings (##), **bold**, *italic*, lists, > quotes and [links](https://…).">
            <Textarea id="body" name="body" rows={22} defaultValue={a?.body ?? ""} className="font-mono text-sm" />
          </Field>
        </div>
        <div className="space-y-5">
          <Card className="space-y-4 p-5">
            <Field label="Status" htmlFor="status">
              <Select id="status" name="status" defaultValue={a?.status ?? "draft"}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </Select>
            </Field>
            <Field label="Category" htmlFor="category">
              <Select id="category" name="category" defaultValue={a?.category ?? "news"}>
                {Object.entries(ARTICLE_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Byline" htmlFor="bylineName" hint="Defaults to your name."><Input id="bylineName" name="bylineName" defaultValue={a?.bylineName ?? ""} /></Field>
            <SubmitButton className="w-full">Save article</SubmitButton>
          </Card>
          <Card className="p-5">
            <p className="mb-2 text-[13px] font-medium">Featured image</p>
            <ImageUpload name="featuredImageUrl" purpose="article" aspect="wide" defaultValue={a?.featuredImageUrl} />
          </Card>
          <Card className="space-y-4 p-5">
            <p className="eyebrow">SEO</p>
            <Field label="URL slug" htmlFor="slug" hint="Leave blank to generate from the title."><Input id="slug" name="slug" defaultValue={a?.slug ?? ""} /></Field>
            <Field label="SEO title" htmlFor="seoTitle" hint="Max 70 characters."><Input id="seoTitle" name="seoTitle" maxLength={70} defaultValue={a?.seoTitle ?? ""} /></Field>
            <Field label="Meta description" htmlFor="seoDescription" hint="Max 170 characters."><Textarea id="seoDescription" name="seoDescription" rows={3} maxLength={170} defaultValue={a?.seoDescription ?? ""} /></Field>
          </Card>
        </div>
      </ActionForm>
      {a && (
        <form action={deleteArticleAction} className="mt-8">
          <input type="hidden" name="id" value={a.id} />
          <SubmitButton variant="link" confirm="Delete this article permanently?">Delete article</SubmitButton>
        </form>
      )}
    </>
  );
}
