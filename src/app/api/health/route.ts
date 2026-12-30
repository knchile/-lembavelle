import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const dynamic = "force-dynamic";

/**
 * Health check for uptime monitors.
 *   /api/health        → is the site up? Doesn't touch the database, so
 *                        pinging it every few minutes costs nothing.
 *   /api/health?db=1   → also checks the database (wakes it; use sparingly).
 * Returns 200 when healthy and 503 when not.
 */
export async function GET(req: Request) {
  const headers = { "cache-control": "no-store" };
  if (new URL(req.url).searchParams.get("db") !== "1") {
    return NextResponse.json({ ok: true }, { headers });
  }
  try {
    await db.execute(sql`select 1`);
    return NextResponse.json({ ok: true, database: "ok" }, { headers });
  } catch {
    return NextResponse.json({ ok: false, database: "unavailable" }, { status: 503, headers });
  }
}
