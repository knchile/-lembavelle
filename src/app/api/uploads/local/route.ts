import { NextResponse } from "next/server";
import { verifyPayload } from "@/lib/crypto";
import { imageStorageDriver, privateStorageDriver, writeLocalPrivate, writeLocalPublic } from "@/server/storage";

type Token = { k: string; t: string; m: number; scope: "private" | "public" };

/** Development-only upload sink for the local filesystem storage driver. */
export async function PUT(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const data = verifyPayload<Token>(token);
  if (!data) return NextResponse.json({ error: "Invalid or expired upload token." }, { status: 403 });
  const driver = data.scope === "public" ? imageStorageDriver() : privateStorageDriver();
  if (driver !== "local") return NextResponse.json({ error: "Not available." }, { status: 404 });
  if ((req.headers.get("content-type") ?? "") !== data.t) return NextResponse.json({ error: "Content type mismatch." }, { status: 400 });
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > data.m) return NextResponse.json({ error: "File too large." }, { status: 413 });
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length > data.m) return NextResponse.json({ error: "File too large." }, { status: 413 });
  if (data.scope === "public") await writeLocalPublic(data.k, buf);
  else await writeLocalPrivate(data.k, buf);
  return NextResponse.json({ ok: true });
}
