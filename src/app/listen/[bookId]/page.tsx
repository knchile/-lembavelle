import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { AudioPlayer } from "@/components/audio/audio-player";
import { db, schema } from "@/db";
import { approvedAudioTracks } from "@/server/audio";
import { requireUser } from "@/server/auth";
import { getEntitlement } from "@/server/library";

export const metadata: Metadata = { title: "Listening", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ListenPage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(bookId)) notFound();
  const user = await requireUser({ next: `/listen/${bookId}` });
  if (!(await getEntitlement(user, bookId))) redirect("/library?denied=1");
  const [[book], tracks] = await Promise.all([
    db
      .select({ title: schema.books.title, authorName: schema.books.authorName, coverUrl: schema.books.coverUrl })
      .from(schema.books)
      .where(eq(schema.books.id, bookId)),
    approvedAudioTracks(bookId),
  ]);
  if (!book || !tracks.length) notFound();
  return (
    <AudioPlayer
      bookId={bookId}
      title={book.title}
      author={book.authorName}
      coverUrl={book.coverUrl}
      tracks={tracks.map((t) => ({ id: t.id, title: t.title, durationSeconds: t.durationSeconds }))}
    />
  );
}
