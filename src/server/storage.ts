import "server-only";
import { createHash } from "node:crypto";
import { mkdir, open, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "@/lib/env";
import { randomToken, signPayload } from "@/lib/crypto";

/**
 * Storage abstraction.
 *
 * - Private book files (EPUB/PDF/samples) live in a PRIVATE S3-compatible
 *   bucket (Cloudflare R2 recommended: free egress, 10 GB free). They are only
 *   ever exposed through short-lived signed URLs issued after server-side
 *   authorization.
 * - Public images (covers, author photos, article images) go to Cloudinary.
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

export function privateStorageDriver(): "s3" | "local" | "none" {
  if (isS3Configured()) return "s3";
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

/** Issue an upload target for a private object. */
export async function createPrivateUpload(key: string, contentType: string, maxBytes: number) {
  const driver = privateStorageDriver();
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
 * authorizing the user. Local tokens are bound to the user id.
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

export function imageStorageDriver(): "cloudinary" | "local" | "none" {
  if (isCloudinaryConfigured()) return "cloudinary";
  if (!env.isProd || process.env.ALLOW_LOCAL_STORAGE === "true") return "local";
  return "none";
}

/** Signed direct-upload parameters for Cloudinary (browser uploads directly). */
export function createImageUpload(folder: string, contentType: string) {
  const driver = imageStorageDriver();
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
    const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
    const key = `${folder}/${randomToken(12)}.${ext}`;
    const token = signPayload({ k: key, t: contentType, m: UPLOAD_RULES.image.maxBytes, scope: "public" }, 900);
    return {
      provider: "local" as const,
      url: `/api/uploads/local?token=${encodeURIComponent(token)}`,
      publicUrl: `/media/${key}`,
    };
  }
  throw new Error("Image storage is not configured. Set the CLOUDINARY_* environment variables.");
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
 * Only accept image URLs we issued: our Cloudinary account or local media.
 * Prevents authors from hot-linking arbitrary third-party images.
 */
export function isAllowedImageUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  if (/^\/media\/[\w\-/]+\.(jpg|png|webp)$/.test(url)) return true;
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  return Boolean(cloud) && url.startsWith(`https://res.cloudinary.com/${cloud}/image/upload/`);
}
