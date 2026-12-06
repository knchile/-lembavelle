"use server";

import { fail, type ActionState } from "@/lib/action";
import { clientIp } from "@/lib/request";
import { claimLinkResend, getDownloadEntry, readDownloadToken, sendDownloadLinksEmail } from "@/server/download-links";
import { rateLimit } from "@/server/rate-limit";

/**
 * Sends a fresh download link to the email address the book was bought with.
 * Works from an expired link; the new link only ever goes to the purchase
 * email, so someone holding a forwarded link cannot redirect it to themselves.
 */
export async function resendDownloadLinkAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const link = readDownloadToken(String(fd.get("token") ?? ""));
  if (!link) return fail("This link is not valid.");
  if (!(await rateLimit(`dl-resend:${await clientIp()}`, 5, 3600))) {
    return fail("Too many requests. Please try again in an hour.");
  }
  const entry = await getDownloadEntry(link.entryId);
  if (!entry || entry.revokedAt) return fail("This purchase is no longer available. Please contact us.");
  if (!(await claimLinkResend(entry.entryId))) {
    return { ok: true, message: "A new link was sent recently. Please check your inbox and spam folder." };
  }
  await sendDownloadLinksEmail({ to: entry.email, entries: [{ entryId: entry.entryId, title: entry.title }] });
  return { ok: true, message: "We've emailed a new link to the address you bought this book with." };
}
