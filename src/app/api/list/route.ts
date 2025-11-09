import { NextResponse } from "next/server";
import { listFiles } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = await listFiles();
    return NextResponse.json({ items });
  } catch (e) {
    return NextResponse.json({ items: [], error: "List failed" });
  }
}
