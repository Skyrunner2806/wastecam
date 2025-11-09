import { NextResponse } from "next/server";
import { put } from "@/lib/server/blob";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  const device = (form.get("device") as string) || "manual";
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "No file field" }, { status: 400 });
  }
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const key = `uploads/${device}/${ts}.jpg`;

  const { url } = await put(key, file, {
    access: "public",
    addRandomSuffix: false,
    contentType: file.type || "image/jpeg",
  });

  return NextResponse.json({ ok: true, url });
}
