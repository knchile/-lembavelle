import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { sitePage } from "@/server/catalog";
import { renderMarkdown } from "@/lib/markdown";
import { formatDate } from "@/lib/utils";

export async function cmsMetadata(slug: string): Promise<Metadata> {
  const p = await sitePage(slug);
  if (!p) return {};
  return { title: p.title, description: p.seoDescription ?? undefined, alternates: { canonical: `/${slug}` } };
}

export async function CmsPage({ slug, eyebrow, after, showUpdated }: { slug: string; eyebrow?: string; after?: ReactNode; showUpdated?: boolean }) {
  const page = await sitePage(slug);
  if (!page) notFound();
  return (
    <article className="container-page py-14 md:py-20">
      <header className="mx-auto max-w-3xl border-b hairline pb-10">
        {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
        <h1 className="text-5xl leading-tight text-forest md:text-6xl">{page.title}</h1>
        {showUpdated && <p className="mt-4 text-sm text-ink-soft">Last updated {formatDate(page.updatedAt)}</p>}
      </header>
      <div className="prose-lv mx-auto mt-10 max-w-3xl" dangerouslySetInnerHTML={{ __html: renderMarkdown(page.body) }} />
      {after && <div className="mx-auto mt-14 max-w-3xl">{after}</div>}
    </article>
  );
}
