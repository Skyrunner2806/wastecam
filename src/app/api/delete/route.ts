import { NextRequest, NextResponse } from "next/server";
import { deleteFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { pathname } = await req.json();
    if (!pathname) {
      return NextResponse.json({ error: "pathname required" }, { status: 400 });
    }
    await deleteFile(pathname);
    // Selalu balas ok; UI tak perlu bedakan "tidak ada" vs "terhapus"
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Delete failed" }, { status: 500 });
  }
}
