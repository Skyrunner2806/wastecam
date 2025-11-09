// src/app/api/delete/route.ts
import { NextRequest, NextResponse } from "next/server";
import { list, del as blobDel } from "@vercel/blob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({} as any));
    const pathname = body?.pathname as string | undefined;
    const url = body?.url as string | undefined;

    if (!pathname && !url) {
      return NextResponse.json({ error: "pathname or url required" }, { status: 400 });
    }

    // Prioritaskan penghapusan by URL kalau ada
    if (url) {
      await blobDel(url);
      return NextResponse.json({ ok: true });
    }

    // Jika hanya ada pathname: cari blob dgn prefix tsb lalu hapus via URL
    const res = await list({ prefix: pathname! });
    if (res.blobs.length) {
      await blobDel(res.blobs.map((b) => b.url));
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}