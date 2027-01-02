"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { FileCheck2, ImagePlus, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BOOK_MIME, detectBookFormat } from "@/lib/book-format";
import { cn } from "@/lib/utils";

async function putWithProgress(url: string, file: File, headers: Record<string, string>, onProgress: (p: number) => void) {
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.send(file);
  });
}

type BlobTarget = { provider: "vercel-blob"; pathname: string; contentType: string; handleUploadUrl: string; ticket: string; multipart: boolean };

/**
 * Direct browser upload to the private Vercel Blob store. The SDK asks our
 * /api/uploads/blob route (with the server-signed ticket) for a presigned URL
 * scoped to this exact file, then uploads straight to Blob storage.
 */
async function uploadToBlob(target: BlobTarget, file: File, onProgress: (p: number) => void) {
  const { uploadPresigned } = await import("@vercel/blob/client");
  await uploadPresigned(target.pathname, file, {
    access: "private",
    contentType: target.contentType,
    handleUploadUrl: target.handleUploadUrl,
    clientPayload: target.ticket,
    multipart: target.multipart,
    onUploadProgress: (e) => onProgress(Math.round(e.percentage)),
  });
}

/** Send a file to whichever private storage the server chose. */
export async function sendToStorage(
  target: BlobTarget | { provider?: undefined; url: string; headers?: Record<string, string> },
  file: File,
  contentType: string,
  onProgress: (p: number) => void,
) {
  if (target.provider === "vercel-blob") await uploadToBlob(target, file, onProgress);
  else await putWithProgress(target.url, file, target.headers ?? { "Content-Type": contentType }, onProgress);
}

/** Uploads an image directly to Cloudinary (or local storage in dev) and stores its URL in a hidden input. */
export function ImageUpload({
  name,
  purpose,
  defaultValue,
  aspect = "cover",
  label = "Upload image",
  stacked = false,
}: {
  name: string;
  purpose: "cover" | "author_photo" | "article" | "banner";
  defaultValue?: string | null;
  aspect?: "cover" | "square" | "wide";
  label?: string;
  /** Put the controls under the preview, for narrow columns. */
  stacked?: boolean;
}) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function onFile(file: File) {
    setError(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setError("Use a JPG, PNG or WebP image.");
    if (file.size > 5 * 1024 * 1024) return setError("Images must be 5 MB or smaller.");
    setBusy(true);
    try {
      const res = await fetch("/api/uploads/image", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ purpose, contentType: file.type, size: file.size }),
      });
      const target = await res.json();
      if (!res.ok) throw new Error(target.error ?? "Upload failed.");
      if (target.provider === "cloudinary") {
        const form = new FormData();
        for (const [k, v] of Object.entries(target.fields as Record<string, string>)) form.append(k, v);
        form.append("file", file);
        const up = await fetch(target.url, { method: "POST", body: form });
        const json = await up.json();
        if (!up.ok) throw new Error(json.error?.message ?? "Upload failed.");
        setUrl(json.secure_url);
      } else if (target.provider === "vercel-blob") {
        await uploadToBlob(target, file, () => {});
        setUrl(target.publicUrl);
      } else {
        await putWithProgress(target.url, file, { "Content-Type": file.type }, () => {});
        setUrl(target.publicUrl);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const box = aspect === "cover" ? "aspect-[2/3] w-36" : aspect === "square" ? "aspect-square w-32 rounded-full" : "aspect-[16/9] w-64";
  return (
    <div className={cn("flex items-start", stacked ? "flex-col gap-3" : "gap-5")}>
      <input type="hidden" name={name} value={url} />
      <div className={cn("relative shrink-0 overflow-hidden border border-dashed border-forest/30 bg-cream/60", box)}>
        {url ? (
          <Image src={url} alt="" fill sizes="256px" className="object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-sage-dark">
            <ImagePlus size={28} />
          </div>
        )}
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/70">
            <Loader2 className="animate-spin text-forest" />
          </div>
        )}
      </div>
      <div className="space-y-2 pt-1">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <Button type="button" variant="secondary" size="sm" onClick={() => input.current?.click()} disabled={busy}>
          <Upload size={14} /> {url ? "Replace" : label}
        </Button>
        {url && (
          <button type="button" className="block text-xs text-danger underline" onClick={() => setUrl("")}>
            Remove
          </button>
        )}
        <p className="text-xs text-ink-soft">JPG, PNG or WebP · max 5 MB{aspect === "cover" ? " · ideal 1600×2400 px" : ""}</p>
        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    </div>
  );
}

type UploadedFile = { id: string; name: string; size: number; pending?: boolean } | null;

/** Private manuscript upload with server-side validation on completion. */
export function BookFileUpload({
  bookId,
  kind,
  accept,
  existing,
  disabled,
}: {
  bookId: string;
  kind: "epub" | "pdf" | "sample";
  accept: string;
  existing: UploadedFile;
  disabled?: boolean;
}) {
  const [file, setFile] = useState<UploadedFile>(existing);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function onFile(f: File) {
    setError(null);
    const format = detectBookFormat(f.name, f.type);
    const contentType = format ? BOOK_MIME[format] : f.type;
    setProgress(0);
    try {
      const res = await fetch("/api/uploads/book-file", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bookId, kind, filename: f.name, contentType, size: f.size }),
      });
      const target = await res.json();
      if (!res.ok) throw new Error(target.error ?? "Upload failed.");
      await sendToStorage(target, f, contentType, setProgress);
      const done = await fetch("/api/uploads/book-file/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: target.completeToken }),
      });
      const json = await done.json();
      if (!done.ok) throw new Error(json.error ?? "Validation failed.");
      setFile(json.file);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4 border hairline bg-white px-4 py-3">
      <FileCheck2 size={20} className={file ? "text-success" : "text-sage"} />
      <div className="min-w-0 flex-1 text-sm">
        {file ? (
          <>
            <p className="truncate font-medium">{file.name}</p>
            <p className="text-xs text-ink-soft">
              {(file.size / 1048576).toFixed(1)} MB{file.pending ? " · replacement awaiting editorial approval" : " · validated"}
            </p>
          </>
        ) : (
          <p className="text-ink-soft">No file uploaded</p>
        )}
        {progress !== null && (
          <div className="mt-2 h-1 w-full bg-cream">
            <div className="h-1 bg-forest transition-all" style={{ width: `${progress}%` }} />
          </div>
        )}
        {error && <p className="mt-1 text-xs text-danger">{error}</p>}
      </div>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = ""; // so picking the same file again after an error retries it
          if (f) onFile(f);
        }}
      />
      <Button type="button" size="sm" variant="secondary" disabled={disabled || progress !== null} onClick={() => input.current?.click()}>
        {progress !== null ? `${progress}%` : file ? "Replace" : "Upload"}
      </Button>
    </div>
  );
}
