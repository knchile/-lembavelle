import "server-only";
import { cookies } from "next/headers";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { env } from "@/lib/env";
import { getCurrentUser } from "./auth";

const GUEST_COOKIE = "lv_cart";

export type CartLine = {
  id: string;
  bookId: string;
  slug: string;
  title: string;
  authorName: string;
  coverUrl: string | null;
  format: "digital" | "physical";
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
  currency: string;
  available: boolean;
  stockQuantity: number;
};

export function effectivePrice(book: {
  priceMinor: number;
  promoPriceMinor: number | null;
  physicalPriceMinor: number | null;
}, format: "digital" | "physical") {
  if (format === "physical") return book.physicalPriceMinor ?? book.priceMinor;
  return book.promoPriceMinor ?? book.priceMinor;
}

async function findCartId(create: boolean): Promise<string | null> {
  const user = await getCurrentUser();
  if (user) {
    const [existing] = await db.select({ id: schema.carts.id }).from(schema.carts).where(eq(schema.carts.userId, user.id));
    if (existing) return existing.id;
    if (!create) return null;
    const [created] = await db
      .insert(schema.carts)
      .values({ userId: user.id })
      .onConflictDoUpdate({ target: schema.carts.userId, set: { updatedAt: new Date() } })
      .returning({ id: schema.carts.id });
    return created.id;
  }
  const jar = await cookies();
  const token = jar.get(GUEST_COOKIE)?.value;
  if (token) {
    const [existing] = await db
      .select({ id: schema.carts.id })
      .from(schema.carts)
      .where(eq(schema.carts.guestTokenHash, sha256(token)));
    if (existing) return existing.id;
  }
  if (!create) return null;
  const newToken = randomToken(24);
  const [created] = await db
    .insert(schema.carts)
    .values({ guestTokenHash: sha256(newToken) })
    .returning({ id: schema.carts.id });
  jar.set(GUEST_COOKIE, newToken, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 60,
  });
  return created.id;
}

export async function getCart(): Promise<{ id: string | null; lines: CartLine[]; subtotalMinor: number; currency: string; count: number }> {
  const cartId = await findCartId(false);
  if (!cartId) return { id: null, lines: [], subtotalMinor: 0, currency: "ZMW", count: 0 };
  return loadCart(cartId);
}

export async function loadCart(cartId: string) {
  const rows = await db
    .select({
      id: schema.cartItems.id,
      bookId: schema.books.id,
      slug: schema.books.slug,
      title: schema.books.title,
      authorName: schema.books.authorName,
      coverUrl: schema.books.coverUrl,
      format: schema.cartItems.format,
      quantity: schema.cartItems.quantity,
      priceMinor: schema.books.priceMinor,
      promoPriceMinor: schema.books.promoPriceMinor,
      physicalPriceMinor: schema.books.physicalPriceMinor,
      physicalAvailable: schema.books.physicalAvailable,
      stockQuantity: schema.books.stockQuantity,
      currency: schema.books.currency,
      status: schema.books.status,
    })
    .from(schema.cartItems)
    .innerJoin(schema.books, eq(schema.books.id, schema.cartItems.bookId))
    .where(eq(schema.cartItems.cartId, cartId))
    .orderBy(schema.cartItems.createdAt);

  const lines: CartLine[] = rows.map((r) => {
    const unit = effectivePrice(r, r.format);
    const quantity = r.format === "digital" ? 1 : r.quantity;
    const available =
      r.status === "published" && (r.format === "digital" || (r.physicalAvailable && r.stockQuantity >= quantity));
    return {
      id: r.id,
      bookId: r.bookId,
      slug: r.slug,
      title: r.title,
      authorName: r.authorName,
      coverUrl: r.coverUrl,
      format: r.format,
      quantity,
      unitPriceMinor: unit,
      lineTotalMinor: unit * quantity,
      currency: r.currency,
      available,
      stockQuantity: r.stockQuantity,
    };
  });
  const subtotalMinor = lines.filter((l) => l.available).reduce((s, l) => s + l.lineTotalMinor, 0);
  return {
    id: cartId,
    lines,
    subtotalMinor,
    currency: lines[0]?.currency ?? "ZMW",
    count: lines.reduce((s, l) => s + l.quantity, 0),
  };
}

export class CartError extends Error {}

export async function addToCart(bookId: string, format: "digital" | "physical", quantity = 1) {
  const [book] = await db.select().from(schema.books).where(eq(schema.books.id, bookId));
  if (!book || book.status !== "published") throw new CartError("This book is not available.");
  if (format === "physical" && (!book.physicalAvailable || book.stockQuantity < 1)) {
    throw new CartError("The print edition is currently out of stock.");
  }
  const cartId = (await findCartId(true))!;
  const [cart] = await db.select().from(schema.carts).where(eq(schema.carts.id, cartId));
  const existingItems = await db.select({ id: schema.cartItems.id }).from(schema.cartItems).where(eq(schema.cartItems.cartId, cartId));
  if (existingItems.length > 0 && cart.currency !== book.currency) {
    throw new CartError("Your cart contains items in a different currency. Please check out separately.");
  }
  if (existingItems.length === 0 && cart.currency !== book.currency) {
    await db.update(schema.carts).set({ currency: book.currency }).where(eq(schema.carts.id, cartId));
  }
  const qty = format === "digital" ? 1 : Math.max(1, Math.min(quantity, 99, book.stockQuantity));
  await db
    .insert(schema.cartItems)
    .values({ cartId, bookId, format, quantity: qty })
    .onConflictDoUpdate({
      target: [schema.cartItems.cartId, schema.cartItems.bookId, schema.cartItems.format],
      set:
        format === "digital"
          ? { quantity: 1 }
          : { quantity: sql`LEAST(${schema.cartItems.quantity} + ${qty}, 99, ${book.stockQuantity})` },
    });
}

export async function updateCartItem(itemId: string, quantity: number) {
  const cartId = await findCartId(false);
  if (!cartId) return;
  const [item] = await db
    .select({ format: schema.cartItems.format, stock: schema.books.stockQuantity })
    .from(schema.cartItems)
    .innerJoin(schema.books, eq(schema.books.id, schema.cartItems.bookId))
    .where(and(eq(schema.cartItems.id, itemId), eq(schema.cartItems.cartId, cartId)));
  if (!item) return;
  if (quantity <= 0) return removeCartItem(itemId);
  const qty = item.format === "digital" ? 1 : Math.min(Math.max(1, Math.floor(quantity)), 99, Math.max(item.stock, 1));
  await db
    .update(schema.cartItems)
    .set({ quantity: qty })
    .where(and(eq(schema.cartItems.id, itemId), eq(schema.cartItems.cartId, cartId)));
}

export async function removeCartItem(itemId: string) {
  const cartId = await findCartId(false);
  if (!cartId) return;
  await db.delete(schema.cartItems).where(and(eq(schema.cartItems.id, itemId), eq(schema.cartItems.cartId, cartId)));
}

export async function clearCart(cartId: string) {
  await db.delete(schema.cartItems).where(eq(schema.cartItems.cartId, cartId));
}

/** After sign-in, move guest cart lines into the user's cart. */
export async function mergeGuestCart(userId: string) {
  const jar = await cookies();
  const token = jar.get(GUEST_COOKIE)?.value;
  if (!token) return;
  const [guest] = await db.select().from(schema.carts).where(eq(schema.carts.guestTokenHash, sha256(token)));
  jar.delete(GUEST_COOKIE);
  if (!guest) return;
  const items = await db.select().from(schema.cartItems).where(eq(schema.cartItems.cartId, guest.id));
  if (items.length > 0) {
    const [userCart] = await db
      .insert(schema.carts)
      .values({ userId, currency: guest.currency })
      .onConflictDoUpdate({ target: schema.carts.userId, set: { updatedAt: new Date() } })
      .returning({ id: schema.carts.id });
    await db
      .insert(schema.cartItems)
      .values(items.map((i) => ({ cartId: userCart.id, bookId: i.bookId, format: i.format, quantity: i.quantity })))
      .onConflictDoNothing();
  }
  await db.delete(schema.carts).where(eq(schema.carts.id, guest.id));
}

export async function cartCount(): Promise<number> {
  const cartId = await findCartId(false);
  if (!cartId) return 0;
  const [row] = await db
    .select({ c: sql<number>`coalesce(sum(${schema.cartItems.quantity}),0)::int` })
    .from(schema.cartItems)
    .where(eq(schema.cartItems.cartId, cartId));
  return row?.c ?? 0;
}

export async function removeBooksFromCart(cartId: string, bookIds: string[]) {
  if (bookIds.length === 0) return;
  await db
    .delete(schema.cartItems)
    .where(and(eq(schema.cartItems.cartId, cartId), inArray(schema.cartItems.bookId, bookIds)));
}
