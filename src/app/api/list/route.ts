import { NextResponse } from "next/server";
import { list } from "@/lib/server/blob";

export const dynamic = "force-dynamic";

export async function GET() {
  const blobs = await list({ prefix: "uploads/" });
  const items = blobs.blobs
    .sort((a, b) => (b.uploadedAt?.getTime() ?? 0) - (a.uploadedAt?.getTime() ?? 0))
    .map(b => ({
      url: b.url,
      pathname: b.pathname,
      size: b.size,
      uploadedAt: b.uploadedAt
    }));
  return NextResponse.json({ items });
}