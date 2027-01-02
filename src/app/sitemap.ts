import type { MetadataRoute } from "next";
import { and, eq, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.appUrl;
  const staticPaths = ["", "/discover", "/audiobooks", "/categories", "/authors", "/publishers", "/about", "/become-an-author", "/reading-room", "/contact", "/terms", "/privacy"];
  const [books, authors, categories, articles] = await Promise.all([
    db.select({ slug: schema.books.slug, updatedAt: schema.books.updatedAt }).from(schema.books).where(eq(schema.books.status, "published")),
    db
      .selectDistinct({ slug: schema.authorProfiles.slug, updatedAt: schema.authorProfiles.updatedAt })
      .from(schema.authorProfiles)
      .innerJoin(schema.books, and(eq(schema.books.authorId, schema.authorProfiles.userId), eq(schema.books.status, "published"))),
    db.select({ slug: schema.bookCategories.slug }).from(schema.bookCategories).where(eq(schema.bookCategories.isActive, true)),
    db
      .select({ slug: schema.blogArticles.slug, updatedAt: schema.blogArticles.updatedAt })
      .from(schema.blogArticles)
      .where(and(eq(schema.blogArticles.status, "published"), isNotNull(schema.blogArticles.publishedAt))),
  ]);
  return [
    ...staticPaths.map((p) => ({ url: `${base}${p}`, changeFrequency: "daily" as const, priority: p === "" ? 1 : 0.6 })),
    ...books.map((b) => ({ url: `${base}/books/${b.slug}`, lastModified: b.updatedAt, priority: 0.9 })),
    ...authors.map((a) => ({ url: `${base}/authors/${a.slug}`, lastModified: a.updatedAt, priority: 0.7 })),
    ...categories.map((c) => ({ url: `${base}/categories/${c.slug}`, priority: 0.7 })),
    ...articles.map((a) => ({ url: `${base}/reading-room/${a.slug}`, lastModified: a.updatedAt, priority: 0.6 })),
  ];
}
