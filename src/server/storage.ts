import "server-only";
import { createHash } from "node:crypto";
import { mkdir, open, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { del as blobDel, get as blobGet, head as blobHead, put as blobPut } from "@vercel/blob";
import { env } from "@/lib/env";
import { randomToken, signPayload } from "@/lib/crypto";

/**
 * Storage abstraction.
 *
 * - Private book files (EPUB/PDF/samples) live in private storage: a private
 *   Vercel Blob store, or a private S3-compatible bucket. They are only ever
 *   exposed through short-lived links issued after server-side authorization.
 * - Public images (covers, author photos, article images) go to Cloudinary,
 *   or, without Cloudinary, to the same private Blob store under image-only
 *   prefixes, served by /media with long-lived public caching.
 * - In local development, when neither is configured, a filesystem driver
 *   under `.data/` is used. The filesystem driver is NOT suitable for
 *   serverless production (Vercel has an ephemeral filesystem).
 */

export const UPLOAD_RULES = {
  image: {
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: ["image/jpeg", "image/png", "image/webp"],
  },
  epub: { maxBytes: 100 * 1024 * 1024, mimeTypes: ["application/epub+zip"] },
  pdf: { maxBytes: 150 * 1024 * 1024, mimeTypes: ["application/pdf"] },
} as const;

const LOCAL_ROOT = path.join(process.cwd(), ".data");

// ---------------------------------------------------------------------------
// Private object storage
// ---------------------------------------------------------------------------

export function isS3Configured() {
  return Boolean(process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY);
}

let s3: S3Client | null = null;
function s3Client() {
  if (!s3) {
    s3 = new S3Client({
      region: process.env.S3_REGION ?? "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
      },
    });
  }
  return s3;
}

/**
 * A Vercel Blob store connected to the project. On Vercel the connection
 * provides BLOB_STORE_ID and the SDK authenticates with the rotating OIDC
 * token; BLOB_READ_WRITE_TOKEN is the static alternative (e.g. local dev).
 */
export function isBlobConfigured() {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

/** Folders that may be served publicly from the Blob store. Book files live under books/. */
export const PUBLIC_IMAGE_FOLDERS = ["covers", "author_photos", "articles", "banners"] as const;

export function privateStorageDriver(): "s3" | "blob" | "local" | "none" {
  if (isS3Configured()) return "s3";
  if (isBlobConfigured()) return "blob";
  if (!env.isProd || process.env.ALLOW_LOCAL_STORAGE === "true") return "local";
  return "none";
}

export function newPrivateKey(bookId: string, kind: string, ext: string) {
  return `books/${bookId}/${kind}-${randomToken(12)}.${ext}`;
}

function localPrivatePath(key: string) {
  const p = path.normalize(path.join(LOCAL_ROOT, "private", key));
  if (!p.startsWith(path.join(LOCAL_ROOT, "private"))) throw new Error("Invalid storage key");
  return p;
}

/**
 * Browser upload target for the Blob driver. The browser calls the SDK's
 * `uploadPresigned`, which posts `ticket` to /api/uploads/blob; that route
 * verifies it and issues a presigned PUT scoped to exactly this pathname,
 * content type and size.
 */
function blobUploadTarget(key: string, contentType: string, maxBytes: number, scope: "private" | "public", userId: string) {
  return {
    provider: "vercel-blob" as const,
    pathname: key,
    contentType,
    handleUploadUrl: "/api/uploads/blob",
    ticket: signPayload({ k: key, t: contentType, m: maxBytes, scope, u: userId }, 900),
    multipart: maxBytes > 20 * 1024 * 1024,
  };
}

/** Issue an upload target for a private object. */
export async function createPrivateUpload(key: string, contentType: string, maxBytes: number, userId: string) {
  const driver = privateStorageDriver();
  if (driver === "blob") return blobUploadTarget(key, contentType, maxBytes, "private", userId);
  if (driver === "s3") {
    const url = await getSignedUrl(
      s3Client(),
      new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, ContentType: contentType }),
      { expiresIn: 900 },
    );
    return { method: "PUT" as const, url, headers: { "Content-Type": contentType } };
  }
  if (driver === "local") {
    const token = signPayload({ k: key, t: contentType, m: maxBytes, scope: "private" }, 900);
    return { method: "PUT" as const, url: `/api/uploads/local?token=${encodeURIComponent(token)}`, headers: { "Content-Type": contentType } };
  }
  throw new Error("Private file storage is not configured. Set the S3_* environment variables.");
}

export async function writeLocalPrivate(key: string, data: Buffer) {
  const p = localPrivatePath(key);
  await mkdir(path.dirname(p), { recursive: true });
  await writeFile(p, data);
}

/** Size + first bytes of a stored object, used to validate uploads. */
export async function inspectPrivateObject(key: string): Promise<{ size: number; head: Buffer } | null> {
  const driver = privateStorageDriver();
  try {
    if (driver === "s3") {
      const headRes = await s3Client().send(new HeadObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
      const res = await s3Client().send(
        new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Range: "bytes=0-127" }),
      );
      const bytes = await res.Body?.transformToByteArray();
      return { size: Number(headRes.ContentLength ?? 0), head: Buffer.from(bytes ?? []) };
    }
    if (driver === "blob") {
      const meta = await blobHead(key);
      return { size: meta.size, head: await readBlobPrefix(key, 128) };
    }
    if (driver === "local") {
      const p = localPrivatePath(key);
      const s = await stat(p);
      const fh = await open(p, "r");
      const buf = Buffer.alloc(128);
      await fh.read(buf, 0, 128, 0);
      await fh.close();
      return { size: s.size, head: buf };
    }
  } catch {
    return null;
  }
  return null;
}

/** First `n` bytes of a private blob (to check file signatures without downloading it all). */
async function readBlobPrefix(key: string, n: number) {
  const res = await blobGet(key, { access: "private", useCache: false, headers: { range: `bytes=0-${n - 1}` } });
  if (!res || res.statusCode !== 200) return Buffer.alloc(0);
  const reader = res.stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < n) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.length;
  }
  await reader.cancel().catch(() => {});
  return Buffer.concat(chunks).subarray(0, n);
}

/** Stream a private blob (only after authorization). Null if it does not exist. */
export async function readBlobStream(key: string) {
  const res = await blobGet(key, { access: "private" });
  if (!res || res.statusCode !== 200) return null;
  return { stream: res.stream, size: res.blob.size, contentType: res.blob.contentType, etag: res.blob.etag };
}

/** Stream part of a private object (inclusive byte range), only after authorization. */
export async function readPrivateRange(key: string, start: number, end: number): Promise<ReadableStream<Uint8Array> | null> {
  const range = `bytes=${start}-${end}`;
  const driver = privateStorageDriver();
  if (driver === "s3") {
    const res = await s3Client().send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Range: range }));
    return (res.Body?.transformToWebStream() as ReadableStream<Uint8Array> | undefined) ?? null;
  }
  if (driver === "blob") {
    const res = await blobGet(key, { access: "private", headers: { range } });
    if (!res || res.statusCode !== 200) return null;
    // Without a content-range header the store ignored the range and sent the whole file.
    return res.headers.get("content-range") ? res.stream : sliceStream(res.stream, start, end);
  }
  if (driver === "local") {
    const fh = await open(localPrivatePath(key), "r");
    try {
      const buf = Buffer.alloc(end - start + 1);
      const { bytesRead } = await fh.read(buf, 0, buf.length, start);
      return new Blob([new Uint8Array(buf.subarray(0, bytesRead))]).stream();
    } finally {
      await fh.close();
    }
  }
  return null;
}

function sliceStream(stream: ReadableStream<Uint8Array>, start: number, end: number) {
  let at = 0;
  return stream.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        const from = Math.max(0, start - at);
        const to = Math.min(chunk.length, end + 1 - at);
        if (to > from) controller.enqueue(chunk.subarray(from, to));
        at += chunk.length;
        if (at > end) controller.terminate();
      },
    }),
  );
}

export async function deletePrivateObject(key: string) {
  const driver = privateStorageDriver();
  if (driver === "s3") await s3Client().send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
  else if (driver === "blob") await blobDel(key);
  else if (driver === "local") await rm(localPrivatePath(key), { force: true });
}

/** Validate file signatures ("magic bytes") — never trust the client MIME type. */
export function looksLike(kind: "epub" | "pdf", head: Buffer) {
  if (kind === "pdf") return head.subarray(0, 5).toString("latin1") === "%PDF-";
  // EPUB = ZIP whose first entry is an uncompressed "mimetype" file.
  return (
    head[0] === 0x50 &&
    head[1] === 0x4b &&
    head.subarray(30, 38).toString("latin1") === "mimetype" &&
    head.subarray(38, 58).toString("latin1") === "application/epub+zip"
  );
}

/**
 * Short-lived URL to read/download a private object. Only call this AFTER
 * authorizing the user. For the Blob and local drivers the URL points at
 * /api/files, which streams the object; its tokens are bound to the user id.
 */
export async function signedPrivateUrl(
  key: string,
  opts: { userId: string | null; ttlSeconds: number; disposition: "inline" | "attachment"; filename: string; contentType: string },
) {
  const safeName = opts.filename.replace(/[^\w.\- ]+/g, "").slice(0, 120) || "book";
  if (privateStorageDriver() === "s3") {
    return getSignedUrl(
      s3Client(),
      new GetObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: key,
        ResponseContentDisposition: `${opts.disposition}; filename="${safeName}"`,
        ResponseContentType: opts.contentType,
        ResponseCacheControl: "private, no-store",
      }),
      { expiresIn: opts.ttlSeconds },
    );
  }
  const token = signPayload(
    { k: key, u: opts.userId, d: opts.disposition, f: safeName, t: opts.contentType },
    opts.ttlSeconds,
  );
  return `/api/files?token=${encodeURIComponent(token)}`;
}

/** Whole private object as a buffer (server-side only, after authorization). */
export async function readPrivateObject(key: string): Promise<Buffer | null> {
  const driver = privateStorageDriver();
  try {
    if (driver === "s3") {
      const res = await s3Client().send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
      const bytes = await res.Body?.transformToByteArray();
      return bytes ? Buffer.from(bytes) : null;
    }
    if (driver === "blob") {
      const res = await blobGet(key, { access: "private", useCache: false });
      if (!res || res.statusCode !== 200) return null;
      return Buffer.from(await new Response(res.stream).arrayBuffer());
    }
    if (driver === "local") return await readFile(localPrivatePath(key));
  } catch {
    return null;
  }
  return null;
}

/** Write a private object from the server (overwrites). */
export async function writePrivateObject(key: string, data: Buffer, contentType: string) {
  const driver = privateStorageDriver();
  if (driver === "s3") {
    await s3Client().send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: data, ContentType: contentType }));
    return;
  }
  if (driver === "blob") {
    await blobPut(key, data, { access: "private", contentType, addRandomSuffix: false, allowOverwrite: true });
    return;
  }
  if (driver === "local") {
    await writeLocalPrivate(key, data);
    return;
  }
  throw new Error("Private file storage is not configured.");
}

export async function readLocalPrivate(key: string) {
  return readFile(localPrivatePath(key));
}

// ---------------------------------------------------------------------------
// Public images
// ---------------------------------------------------------------------------

export function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET,
  );
}

export function imageStorageDriver(): "cloudinary" | "blob" | "local" | "none" {
  if (isCloudinaryConfigured()) return "cloudinary";
  if (isBlobConfigured()) return "blob";
  if (!env.isProd || process.env.ALLOW_LOCAL_STORAGE === "true") return "local";
  return "none";
}

/** Signed direct-upload parameters for Cloudinary (browser uploads directly). */
export function createImageUpload(folder: (typeof PUBLIC_IMAGE_FOLDERS)[number], contentType: string, userId: string) {
  const driver = imageStorageDriver();
  if (driver === "blob") {
    const key = `${folder}/${randomToken(12)}.${imageExt(contentType)}`;
    return { ...blobUploadTarget(key, contentType, UPLOAD_RULES.image.maxBytes, "public", userId), publicUrl: `/media/${key}` };
  }
  if (driver === "cloudinary") {
    const timestamp = Math.floor(Date.now() / 1000);
    const fullFolder = `lembavelle/${folder}`;
    const params: Record<string, string> = {
      allowed_formats: "jpg,jpeg,png,webp",
      folder: fullFolder,
      timestamp: String(timestamp),
    };
    const toSign = Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join("&");
    const signature = createHash("sha1")
      .update(toSign + process.env.CLOUDINARY_API_SECRET)
      .digest("hex");
    return {
      provider: "cloudinary" as const,
      url: `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`,
      fields: { ...params, api_key: process.env.CLOUDINARY_API_KEY ?? "", signature },
    };
  }
  if (driver === "local") {
    const key = `${folder}/${randomToken(12)}.${imageExt(contentType)}`;
    const token = signPayload({ k: key, t: contentType, m: UPLOAD_RULES.image.maxBytes, scope: "public" }, 900);
    return {
      provider: "local" as const,
      url: `/api/uploads/local?token=${encodeURIComponent(token)}`,
      publicUrl: `/media/${key}`,
    };
  }
  throw new Error("Image storage is not configured. Set the CLOUDINARY_* environment variables.");
}

function imageExt(contentType: string) {
  return contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
}

/** True for keys that /media may serve: an image in one of the public folders. */
export function isPublicImageKey(key: string) {
  const m = /^([a-z_]+)\/[\w-]+\.(jpg|png|webp)$/.exec(key);
  return Boolean(m) && (PUBLIC_IMAGE_FOLDERS as readonly string[]).includes(m![1]);
}

function localPublicPath(key: string) {
  const p = path.normalize(path.join(LOCAL_ROOT, "public", key));
  if (!p.startsWith(path.join(LOCAL_ROOT, "public"))) throw new Error("Invalid storage key");
  return p;
}

export async function writeLocalPublic(key: string, data: Buffer) {
  const p = localPublicPath(key);
  await mkdir(path.dirname(p), { recursive: true });
  await writeFile(p, data);
}

export async function readLocalPublic(key: string) {
  return readFile(localPublicPath(key));
}

/**
 * Only accept image URLs we issued: our Cloudinary account or /media images.
 * Prevents authors from hot-linking arbitrary third-party images.
 */
export function isAllowedImageUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  if (url.startsWith("/media/") && isPublicImageKey(url.slice("/media/".length))) return true;
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  return Boolean(cloud) && url.startsWith(`https://res.cloudinary.com/${cloud}/image/upload/`);
}
