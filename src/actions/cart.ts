"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addToCart, CartError, removeCartItem, updateCartItem } from "@/server/cart";
import { enforceRateLimit, RateLimitError } from "@/server/rate-limit";
import { clientIp } from "@/lib/request";

const uuid = z.string().uuid();

export async function addToCartAction(input: { bookId: string; format?: "digital" | "physical"; quantity?: number }) {
  const bookId = uuid.safeParse(input.bookId);
  if (!bookId.success) return { ok: false, error: "Invalid book." };
  try {
    await enforceRateLimit(`cart:${await clientIp()}`, 60, 60);
    await addToCart(bookId.data, input.format === "physical" ? "physical" : "digital", Math.floor(input.quantity ?? 1));
  } catch (e) {
    if (e instanceof CartError || e instanceof RateLimitError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateCartItemAction(fd: FormData) {
  const id = uuid.safeParse(fd.get("itemId"));
  const qty = Number(fd.get("quantity"));
  if (!id.success || !Number.isFinite(qty)) return;
  await updateCartItem(id.data, qty);
  revalidatePath("/cart");
  revalidatePath("/", "layout");
}

export async function removeCartItemAction(fd: FormData) {
  const id = uuid.safeParse(fd.get("itemId"));
  if (!id.success) return;
  await removeCartItem(id.data);
  revalidatePath("/cart");
  revalidatePath("/", "layout");
}
