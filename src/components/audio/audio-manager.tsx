"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Headphones } from "lucide-react";
import { deleteAudioTrackAction, saveAudioTrackAction } from "@/actions/audio";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { sendToStorage } from "@/components/forms/uploads";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { formatDuration } from "@/lib/audio-format";

type Track = { id: string; position: number; title: string; durationSeconds: number | null; isSample: boolean; approved: boolean };

function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const done = (v: number | null) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(v);
    };
    const timer = setTimeout(() => done(null), 8000);
    a.preload = "metadata";
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : null);
    a.onerror = () => done(null);
    a.src = url;
  });
}

/** Upload, order, rename and check the chapters of an audiobook. */
export function AudioManager({ bookId, tracks, canEditLive }: { bookId: string; tracks: Track[]; canEditLive: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(list: FileList) {
    setError(null);
    const files = [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    try {
      for (const [i, file] of files.entries()) {
        const label = `Uploading ${i + 1} of ${files.length}: ${file.name}`;
        setStatus(label);
        const duration = await readDuration(file);
        const res = await fetch("/api/uploads/audio", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ bookId, filename: file.name, size: file.size }),
        });
        const target = await res.json();
        if (!res.ok) throw new Error(target.error ?? "Upload failed.");
        await sendToStorage(target, file, target.contentType, (p) => setStatus(`${label} (${p}%)`));
        const done = await fetch("/api/uploads/audio/complete", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token: target.completeToken, duration }),
        });
        const json = await done.json();
        if (!done.ok) throw new Error(json.error ?? "Upload failed.");
      }
    } catch (e) {
      setError(`${(e as Error).message} Chapters already listed below are saved; upload only the rest.`);
    } finally {
      setStatus(null);
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 border hairline bg-white px-4 py-3">
        <Headphones size={20} className={tracks.length ? "text-success" : "text-sage"} />
        <p className="min-w-0 flex-1 text-sm text-ink-soft" aria-live="polite">
          {status ?? "One MP3 or M4A file per chapter, max 80 MB each. Number the file names (01, 02, 03) and choose them all together."}
        </p>
        <input
          ref={input}
          type="file"
          accept=".mp3,.m4a,audio/mpeg,audio/mp4"
          multiple
          className="hidden"
          aria-label="Audiobook chapters"
          onChange={(e) => {
            if (e.target.files?.length) upload(e.target.files).finally(() => input.current && (input.current.value = ""));
          }}
        />
        <Button type="button" size="sm" variant="secondary" disabled={status !== null} onClick={() => input.current?.click()}>
          {status ? "Uploading…" : "Upload chapters"}
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {tracks.length > 0 && (
        <ol className="divide-y divide-forest/10 border hairline bg-white">
          {tracks.map((t) => {
            const locked = t.approved && !canEditLive;
            return (
              <li key={t.id} className="space-y-3 p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Badge tone={t.approved ? "success" : "warning"}>{t.approved ? "Live" : "Waiting for approval"}</Badge>
                  {t.isSample && <Badge tone="sage">Free sample</Badge>}
                  {t.durationSeconds !== null && <span className="text-xs text-ink-soft">{formatDuration(t.durationSeconds)}</span>}
                  <audio controls preload="none" src={`/api/audio/${t.id}`} aria-label={`Listen to ${t.title}`} className="h-9 w-full sm:ml-auto sm:w-64" />
                </div>
                {locked ? (
                  <p className="text-sm font-medium">{t.title}</p>
                ) : (
                  <>
                    <ActionForm action={saveAudioTrackAction}>
                      <input type="hidden" name="trackId" value={t.id} />
                      <div className="flex flex-wrap items-center gap-3">
                        <Input name="position" type="number" min={1} max={999} defaultValue={t.position} aria-label="Order" className="w-20" />
                        <Input name="title" defaultValue={t.title} maxLength={200} required aria-label="Chapter title" className="min-w-0 flex-1 basis-48" />
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" name="isSample" defaultChecked={t.isSample} className="size-4 accent-forest" /> Free sample
                        </label>
                        <SubmitButton size="sm" variant="secondary" pendingLabel="Saving…">Save</SubmitButton>
                      </div>
                    </ActionForm>
                    <ActionForm action={deleteAudioTrackAction}>
                      <input type="hidden" name="trackId" value={t.id} />
                      <SubmitButton size="sm" variant="link" confirm={`Remove "${t.title}" from the audiobook?`}>Remove chapter</SubmitButton>
                    </ActionForm>
                  </>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
