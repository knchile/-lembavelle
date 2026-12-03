import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { savePageAction } from "@/actions/admin";
import { PageHeader } from "@/components/layout/dashboard-shell";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { requireStaff } from "../../guard";

export default async function AdminPageEditor({ params }: { params: Promise<{ slug: string }> }) {
  await requireStaff();
  const { slug } = await params;
  const [page] = await db.select().from(schema.sitePages).where(eq(schema.sitePages.slug, slug));
  if (!page) notFound();
  return (
    <>
      <PageHeader title={`Edit: ${page.title}`} description={<Link className="underline" href={`/${page.slug}`}>View live page</Link>} />
      <ActionForm action={savePageAction} className="space-y-5">
        <input type="hidden" name="slug" value={page.slug} />
        <Field label="Title" htmlFor="title"><Input id="title" name="title" defaultValue={page.title} required /></Field>
        <Field label="Meta description" htmlFor="seoDescription"><Input id="seoDescription" name="seoDescription" maxLength={170} defaultValue={page.seoDescription ?? ""} /></Field>
        <Field label="Content (Markdown)" htmlFor="body"><Textarea id="body" name="body" rows={26} defaultValue={page.body} className="font-mono text-sm" /></Field>
        <SubmitButton>Save page</SubmitButton>
      </ActionForm>
    </>
  );
}
