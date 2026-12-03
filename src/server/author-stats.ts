import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const e = schema.authorEarnings;

export async function authorOverview(authorId: string) {
  const [counts] = await db
    .select({
      published: sql<number>`count(*) filter (where ${schema.books.status} = 'published')::int`,
      total: sql<number>`count(*)::int`,
      inReview: sql<number>`count(*) filter (where ${schema.books.status} in ('submitted','under_review'))::int`,
    })
    .from(schema.books)
    .where(eq(schema.books.authorId, authorId));
  const [sold] = await db
    .select({ copies: sql<number>`coalesce(sum(${schema.orderItems.quantity}),0)::int` })
    .from(e)
    .innerJoin(schema.orderItems, eq(schema.orderItems.id, e.orderItemId))
    .where(eq(e.authorId, authorId));
  const [activity] = await db
    .select({
      followers: sql<number>`(SELECT count(*)::int FROM author_follows WHERE author_id = ${authorId})`,
      reviews: sql<number>`(SELECT count(*)::int FROM book_reviews r JOIN books b ON b.id = r.book_id WHERE b.author_id = ${authorId} AND r.status = 'visible')`,
      activeReaders: sql<number>`(SELECT count(DISTINCT p.user_id)::int FROM reading_progress p JOIN books b ON b.id = p.book_id WHERE b.author_id = ${authorId} AND p.updated_at > now() - interval '30 days')`,
    })
    .from(sql`(select 1) as one`);
  return { ...counts, copiesSold: sold.copies, ...activity };
}

export async function authorSales(authorId: string, limit = 50, offset = 0) {
  return db
    .select({
      id: e.id,
      orderReference: e.orderReference,
      paymentReference: e.paymentReference,
      title: schema.books.title,
      format: schema.orderItems.format,
      quantity: schema.orderItems.quantity,
      grossMinor: e.grossMinor,
      platformMinor: e.platformCommissionMinor,
      authorMinor: e.authorEarningMinor,
      commissionBps: e.commissionBps,
      currency: e.currency,
      status: e.paymentStatus,
      availableAt: e.availableAt,
      createdAt: e.createdAt,
    })
    .from(e)
    .innerJoin(schema.books, eq(schema.books.id, e.bookId))
    .innerJoin(schema.orderItems, eq(schema.orderItems.id, e.orderItemId))
    .where(eq(e.authorId, authorId))
    .orderBy(desc(e.createdAt))
    .limit(limit)
    .offset(offset);
}

export async function bookPerformance(authorId: string) {
  return db
    .select({
      id: schema.books.id,
      slug: schema.books.slug,
      title: schema.books.title,
      status: schema.books.status,
      salesCount: schema.books.salesCount,
      ratingAverage: schema.books.ratingAverage,
      ratingCount: schema.books.ratingCount,
      earnedMinor: sql<string>`coalesce((SELECT sum(author_earning_minor) FROM author_earnings WHERE author_earnings.book_id = books.id),0)`,
      readers: sql<number>`(SELECT count(*)::int FROM reader_libraries WHERE reader_libraries.book_id = books.id)`,
    })
    .from(schema.books)
    .where(and(eq(schema.books.authorId, authorId)))
    .orderBy(desc(schema.books.salesCount), desc(schema.books.updatedAt));
}

export async function monthlyEarnings(authorId: string, months = 6) {
  return db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${e.createdAt}), 'YYYY-MM')`,
      minor: sql<string>`sum(${e.authorEarningMinor})`,
      copies: sql<number>`count(*)::int`,
    })
    .from(e)
    .where(and(eq(e.authorId, authorId), sql`${e.createdAt} > date_trunc('month', now()) - make_interval(months => ${months - 1})`))
    .groupBy(sql`1`)
    .orderBy(sql`1`);
}
