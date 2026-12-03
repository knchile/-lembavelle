import { NextResponse } from "next/server";
import { readLocalPublic } from "@/server/storage";

/** Serves public images in local development (Cloudinary is used in production). */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const key = path.join("/");
  if (!/^[\w\-/]+\.(jpg|png|webp)$/.test(key)) return new NextResponse("Not found", { status: 404 });
  try {
    const data = await readLocalPublic(key);
    const type = key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : "image/jpeg";
    return new NextResponse(new Uint8Array(data), { headers: { "content-type": type, "cache-control": "public, max-age=31536000, immutable" } });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
