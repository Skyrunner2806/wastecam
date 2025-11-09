// src/app/api/delete/route.ts
import { NextRequest, NextResponse } from "next/server";
import { list, del as blobDel } from "@vercel/blob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function POST(req: NextRequest) {
  try {
    const { pathname, url } = await req.json();

    if (!pathname && !url) {
      return NextResponse.json({ error: "pathname or url required" }, { status: 400 });
    }

    // 1) Jika client kirim URL langsung → hapus via URL
    if (url) {
      await blobDel(url);
      return NextResponse.json({ ok: true });
    }

    // 2) Jika client kirim "pathname" (seperti sebelumnya)
    //    Cari blob yang match, lalu hapus berdasarkan URL-nya
    const res = await list({ prefix: pathname });
    if (res.blobs.length === 0) {
      // anggap sukses meski tidak ada
      return NextResponse.json({ ok: true, note: "not found" });
    }

    await blobDel(res.blobs.map(b => b.url));
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Delete failed" }, { status: 500 });
  }
}
