"use server";

import { PHONE_PATTERN } from "@/lib/phone";
import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { fail, type ActionState, zodErrors } from "@/lib/action";
import { randomToken, sha256 } from "@/lib/crypto";
import { clientIp } from "@/lib/request";
import { getCurrentUser } from "@/server/auth";
import { newsletterProvider } from "@/server/newsletter";
import { rateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";
import { sendEmail, renderEmail } from "@/server/email";

const INTERESTS = ["new_books", "featured_authors", "literary_news", "offers"];

export async function subscribeNewsletterAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z
    .object({ email: z.string().trim().toLowerCase().email("Enter a valid email address."), name: z.string().trim().max(160).optional() })
    .safeParse({ email: fd.get("email"), name: fd.get("name") || undefined });
  if (!parsed.success) return fail(parsed.error.issues[0].message, fd);
  if (fd.get("website")) return { ok: true, message: "Thank you for subscribing." }; // honeypot
  if (!(await rateLimit(`newsletter:${await clientIp()}`, 10, 3600))) return fail("Please try again later.");
  const interests = fd.getAll("interests").map(String).filter((i) => INTERESTS.includes(i));
  const finalInterests = interests.length ? interests : INTERESTS;
  await db.execute(sql`
    INSERT INTO newsletter_subscribers (email, name, interests, unsubscribe_token_hash)
    VALUES (${parsed.data.email}, ${parsed.data.name ?? null}, ${JSON.stringify(finalInterests)}::jsonb, ${sha256(randomToken(24))})
    ON CONFLICT ((lower(email))) DO UPDATE SET status = 'subscribed', interests = EXCLUDED.interests`);
  try {
    await newsletterProvider().subscribe({ email: parsed.data.email, name: parsed.data.name, interests: finalInterests });
    await db
      .update(schema.newsletterSubscribers)
      .set({ providerSyncedAt: new Date() })
      .where(sql`lower(${schema.newsletterSubscribers.email}) = ${parsed.data.email}`);
  } catch (e) {
    console.error("[newsletter] provider sync failed", e);
  }
  return { ok: true, message: "Thank you — you're on the list. Watch your inbox for new stories." };
}

export async function contactAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      name: z.string().trim().min(2, "Enter your name.").max(160),
      email: z.string().trim().email("Enter a valid email address."),
      phone: z.string().trim().regex(PHONE_PATTERN, "Enter a valid phone number.").or(z.literal("")).optional(),
      topic: z.enum(["general", "reader_support", "author_support", "publisher", "press", "privacy"]),
      message: z.string().trim().min(10, "Please write a little more.").max(5000),
    })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return fail("Please correct the highlighted fields.", fd, zodErrors(parsed.error));
  if (fd.get("website")) return { ok: true, message: "Thank you. We'll be in touch." };
  if (!(await rateLimit(`contact:${await clientIp()}`, 5, 3600))) return fail("Too many messages. Please try again later.", fd);
  await db.insert(schema.contactMessages).values({ ...parsed.data, phone: parsed.data.phone || null });
  const to = await getSetting("contact_email");
  await sendEmail({
    to,
    subject: `[lembavelle. contact] ${parsed.data.topic} — ${parsed.data.name}`,
    html: renderEmail({ heading: "New contact message", paragraphs: [`From: ${parsed.data.name} <${parsed.data.email}>`, ...(parsed.data.phone ? [`Phone: ${parsed.data.phone}`] : []), parsed.data.message] }),
  });
  return { ok: true, message: "Thank you for your message. Our team will respond within two working days." };
}

export async function toggleFollowAction(fd: FormData) {
  const user = await getCurrentUser();
  const authorId = z.string().uuid().safeParse(fd.get("authorId"));
  if (!user || !authorId.success || user.id === authorId.data) return;
  const where = and(eq(schema.authorFollows.readerId, user.id), eq(schema.authorFollows.authorId, authorId.data));
  const [existing] = await db.select().from(schema.authorFollows).where(where);
  if (existing) await db.delete(schema.authorFollows).where(where);
  else await db.insert(schema.authorFollows).values({ readerId: user.id, authorId: authorId.data }).onConflictDoNothing();
  revalidatePath("/authors/[slug]", "page");
}
