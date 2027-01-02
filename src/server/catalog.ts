import "server-only";
import { and, asc, desc, eq, gte, ilike, lte, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { emptyIfNotMigrated } from "@/server/audio";
import type { BookCardData } from "@/components/books/book-card";

const b = schema.books;

export const bookCardColumns = {
  id: b.id,
  slug: b.slug,
  title: b.title,
  authorName: b.authorName,
  coverUrl: b.coverUrl,
  genre: b.genre,
  description: b.description,
  priceMinor: b.priceMinor,
  promoPriceMinor: b.promoPriceMinor,
  currency: b.currency,
  ratingAverage: b.ratingAverage,
  ratingCount: b.ratingCount,
  categoryName: schema.bookCategories.name,
};

const published = eq(b.status, "published");

function baseQuery() {
  return db
    .select(bookCardColumns)
    .from(b)
    .leftJoin(schema.bookCategories, eq(schema.bookCategories.id, b.categoryId));
}

export async function featuredBooks(limit = 8): Promise<BookCardData[]> {
  return baseQuery().where(and(published, eq(b.isFeatured, true))).orderBy(desc(b.publishedAt)).limit(limit);
}

export async function recentBooks(limit = 10): Promise<BookCardData[]> {
  return baseQuery().where(published).orderBy(desc(b.publishedAt)).limit(limit);
}

/** Published books that have at least one approved audio chapter. */
export async function audiobooks(limit = 60): Promise<BookCardData[]> {
  return baseQuery()
    .where(
      and(
        published,
        sql`EXISTS (SELECT 1 FROM ${schema.bookAudioTracks} t WHERE t.book_id = ${b.id} AND t.approved)`,
      ),
    )
    .orderBy(desc(b.publishedAt))
    .limit(limit)
    .catch(emptyIfNotMigrated);
}

/** Ranked by actual confirmed sales; manual bestseller flag breaks ties. */
export async function bestsellers(limit = 10): Promise<(BookCardData & { salesCount: number })[]> {
  return db
    .select({ ...bookCardColumns, salesCount: b.salesCount })
    .from(b)
    .leftJoin(schema.bookCategories, eq(schema.bookCategories.id, b.categoryId))
    .where(and(published, or(sql`${b.salesCount} > 0`, eq(b.isBestseller, true))))
    .orderBy(desc(b.salesCount), desc(b.isBestseller), desc(b.publishedAt))
    .limit(limit);
}

export type DiscoverParams = {
  q?: string;
  category?: string;
  sort?: string;
  min?: string;
  max?: string;
  language?: string;
  page?: number;
};

export const PAGE_SIZE = 20;

export async function discoverBooks(p: DiscoverParams) {
  const conds: SQL[] = [published];
  const q = p.q?.trim().slice(0, 100);
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    conds.push(
      or(
        ilike(b.title, like),
        ilike(b.authorName, like),
        ilike(b.subtitle, like),
        ilike(b.genre, like),
        sql`${b.keywords}::text ILIKE ${like}`,
        sql`${b.isbn} = ${q}`,
      )!,
    );
  }
  if (p.category) conds.push(eq(schema.bookCategories.slug, p.category));
  if (p.language) conds.push(eq(b.language, p.language));
  const priceExpr = sql`coalesce(${b.promoPriceMinor}, ${b.priceMinor})`;
  const min = Number(p.min);
  const max = Number(p.max);
  if (p.min && Number.isFinite(min)) conds.push(gte(priceExpr, Math.round(min * 100)));
  if (p.max && Number.isFinite(max)) conds.push(lte(priceExpr, Math.round(max * 100)));

  const order =
    p.sort === "price_asc"
      ? [asc(priceExpr)]
      : p.sort === "price_desc"
        ? [desc(priceExpr)]
        : p.sort === "bestselling"
          ? [desc(b.salesCount)]
          : p.sort === "rating"
            ? [desc(b.ratingAverage), desc(b.ratingCount)]
            : p.sort === "title"
              ? [asc(b.title)]
              : [desc(b.publishedAt)];

  const page = Math.max(1, p.page ?? 1);
  const where = and(...conds);
  const [rows, [{ total }]] = await Promise.all([
    baseQuery()
      .where(where)
      .orderBy(...order, asc(b.id))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(b)
      .leftJoin(schema.bookCategories, eq(schema.bookCategories.id, b.categoryId))
      .where(where),
  ]);
  return { books: rows as BookCardData[], total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function activeCategories() {
  return db
    .select({
      id: schema.bookCategories.id,
      name: schema.bookCategories.name,
      slug: schema.bookCategories.slug,
      description: schema.bookCategories.description,
      count: sql<number>`(SELECT count(*)::int FROM books WHERE books.category_id = book_categories.id AND books.status = 'published')`,
    })
    .from(schema.bookCategories)
    .where(eq(schema.bookCategories.isActive, true))
    .orderBy(asc(schema.bookCategories.sortOrder), asc(schema.bookCategories.name));
}

export async function bookBySlug(slug: string) {
  const [row] = await db
    .select({ book: b, category: schema.bookCategories, author: schema.authorProfiles })
    .from(b)
    .leftJoin(schema.bookCategories, eq(schema.bookCategories.id, b.categoryId))
    .leftJoin(schema.authorProfiles, eq(schema.authorProfiles.userId, b.authorId))
    .where(eq(b.slug, slug))
    .limit(1);
  return row ?? null;
}

export async function relatedBooks(book: { id: string; categoryId: string | null; authorId: string }, limit = 5) {
  return baseQuery()
    .where(
      and(
        published,
        sql`${b.id} <> ${book.id}`,
        book.categoryId ? or(eq(b.categoryId, book.categoryId), eq(b.authorId, book.authorId)) : eq(b.authorId, book.authorId),
      ),
    )
    .orderBy(desc(b.salesCount), desc(b.publishedAt))
    .limit(limit);
}

export async function booksByAuthor(authorId: string) {
  return baseQuery().where(and(published, eq(b.authorId, authorId))).orderBy(desc(b.publishedAt));
}

export async function visibleReviews(bookId: string) {
  return db
    .select({
      id: schema.bookReviews.id,
      rating: schema.bookReviews.rating,
      title: schema.bookReviews.title,
      body: schema.bookReviews.body,
      verified: schema.bookReviews.isVerifiedPurchase,
      createdAt: schema.bookReviews.createdAt,
      userId: schema.bookReviews.userId,
      name: schema.users.fullName,
    })
    .from(schema.bookReviews)
    .innerJoin(schema.users, eq(schema.users.id, schema.bookReviews.userId))
    .where(and(eq(schema.bookReviews.bookId, bookId), eq(schema.bookReviews.status, "visible")))
    .orderBy(desc(schema.bookReviews.createdAt))
    .limit(50);
}

export type AuthorCard = {
  userId: string;
  slug: string;
  displayName: string;
  photoUrl: string | null;
  introduction: string | null;
  biography: string | null;
  country: string;
  bookCount: number;
};

const authorCols = {
  userId: schema.authorProfiles.userId,
  slug: schema.authorProfiles.slug,
  displayName: schema.authorProfiles.displayName,
  photoUrl: schema.authorProfiles.photoUrl,
  introduction: schema.authorProfiles.introduction,
  biography: schema.authorProfiles.biography,
  country: schema.authorProfiles.country,
  bookCount: sql<number>`(SELECT count(*)::int FROM books WHERE books.author_id = author_profiles.user_id AND books.status = 'published')`,
};

export async function featuredAuthors(limit = 4): Promise<AuthorCard[]> {
  return db
    .select(authorCols)
    .from(schema.authorProfiles)
    .innerJoin(schema.users, eq(schema.users.id, schema.authorProfiles.userId))
    .where(
      and(
        eq(schema.users.status, "active"),
        eq(schema.authorProfiles.isFeatured, true),
      ),
    )
    .orderBy(desc(schema.authorProfiles.updatedAt))
    .limit(limit);
}

export async function publishedAuthors(q?: string): Promise<AuthorCard[]> {
  const conds: SQL[] = [
    eq(schema.users.status, "active"),
    sql`EXISTS (SELECT 1 FROM books WHERE books.author_id = author_profiles.user_id AND books.status = 'published')`,
  ];
  if (q?.trim()) conds.push(ilike(schema.authorProfiles.displayName, `%${q.trim().slice(0, 80)}%`));
  return db
    .select(authorCols)
    .from(schema.authorProfiles)
    .innerJoin(schema.users, eq(schema.users.id, schema.authorProfiles.userId))
    .where(and(...conds))
    .orderBy(desc(schema.authorProfiles.isFeatured), asc(schema.authorProfiles.displayName))
    .limit(200);
}

export async function authorBySlug(slug: string) {
  const [row] = await db
    .select({ profile: schema.authorProfiles, status: schema.users.status })
    .from(schema.authorProfiles)
    .innerJoin(schema.users, eq(schema.users.id, schema.authorProfiles.userId))
    .where(eq(schema.authorProfiles.slug, slug));
  return row && row.status === "active" ? row.profile : null;
}

export async function activeBanners(placement: string) {
  return db
    .select()
    .from(schema.homepageBanners)
    .where(and(eq(schema.homepageBanners.isActive, true), eq(schema.homepageBanners.placement, placement)))
    .orderBy(asc(schema.homepageBanners.sortOrder))
    .limit(5);
}

export async function publishedArticles(opts: { limit?: number; category?: string; page?: number } = {}) {
  const conds: SQL[] = [eq(schema.blogArticles.status, "published")];
  if (opts.category) conds.push(eq(schema.blogArticles.category, opts.category));
  const limit = opts.limit ?? 12;
  return db
    .select({
      id: schema.blogArticles.id,
      slug: schema.blogArticles.slug,
      title: schema.blogArticles.title,
      excerpt: schema.blogArticles.excerpt,
      featuredImageUrl: schema.blogArticles.featuredImageUrl,
      category: schema.blogArticles.category,
      bylineName: schema.blogArticles.bylineName,
      publishedAt: schema.blogArticles.publishedAt,
    })
    .from(schema.blogArticles)
    .where(and(...conds))
    .orderBy(desc(schema.blogArticles.publishedAt))
    .limit(limit)
    .offset(((opts.page ?? 1) - 1) * limit);
}

export async function sitePage(slug: string) {
  const [p] = await db.select().from(schema.sitePages).where(eq(schema.sitePages.slug, slug));
  return p ?? null;
}

export async function languagesInCatalogue() {
  const rows = await db.selectDistinct({ language: b.language }).from(b).where(published);
  return rows.map((r) => r.language).sort();
}

