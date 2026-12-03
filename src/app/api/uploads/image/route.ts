import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, assertUser, isStaffRole } from "@/server/auth";
import { createImageUpload, UPLOAD_RULES } from "@/server/storage";
import { rateLimit } from "@/server/rate-limit";

const body = z.object({
  purpose: z.enum(["cover", "author_photo", "article", "banner"]),
  contentType: z.string(),
  size: z.number().int().positive(),
});

export async function POST(req: Request) {
  try {
    const user = await assertUser();
    const parsed = body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    const { purpose, contentType, size } = parsed.data;
    const staffOnly = purpose === "article" || purpose === "banner";
    if (staffOnly ? !isStaffRole(user.role) : !(user.role === "author" || isStaffRole(user.role))) {
      return NextResponse.json({ error: "Not allowed." }, { status: 403 });
    }
    if (!(UPLOAD_RULES.image.mimeTypes as readonly string[]).includes(contentType)) {
      return NextResponse.json({ error: "Images must be JPG, PNG or WebP." }, { status: 400 });
    }
    if (size > UPLOAD_RULES.image.maxBytes) return NextResponse.json({ error: "Images must be 5 MB or smaller." }, { status: 400 });
    if (!(await rateLimit(`img-upload:${user.id}`, 40, 3600))) return NextResponse.json({ error: "Upload limit reached." }, { status: 429 });
    return NextResponse.json(createImageUpload(`${purpose}s`, contentType, user.id));
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: 401 });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
