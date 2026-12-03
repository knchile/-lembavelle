import { NextResponse } from "next/server";
import { imageStorageDriver, isPublicImageKey, readBlobStream, readLocalPublic } from "@/server/storage";

/**
 * Serves public images (covers, author photos, article images, banners) when
 * Cloudinary is not used: from the Blob store in production, or local disk in
 * development. Only image files in the public image folders are served, so
 * book files (stored under books/) can never be reached through this route.
 * Keys are random and never reused, so responses are cached for a year.
 */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const key = path.join("/");
  if (!isPublicImageKey(key)) return new NextResponse("Not found", { status: 404 });
  const type = key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : "image/jpeg";
  const headers = {
    "content-type": type,
    "cache-control": "public, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
  };
  const driver = imageStorageDriver();
  if (driver === "blob") {
    const file = await readBlobStream(key);
    if (!file) return new NextResponse("Not found", { status: 404 });
    return new NextResponse(file.stream, { headers: { ...headers, "content-length": String(file.size) } });
  }
  if (driver !== "local") return new NextResponse("Not found", { status: 404 });
  try {
    const data = await readLocalPublic(key);
    return new NextResponse(new Uint8Array(data), { headers });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
