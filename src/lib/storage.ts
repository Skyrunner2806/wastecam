// src/lib/storage.ts
import { put, list, del as blobDel } from "@vercel/blob";
import { promises as fs } from "fs";
import path from "path";

const hasBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

// ===== Lokal helpers =====
const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");
async function ensureDir() { try { await fs.mkdir(UPLOAD_DIR, { recursive: true }); } catch {} }

export async function saveFile(params: { file: File; label?: string }) {
  const { file } = params;
  const label = (params.label || "manual").replace(/[^a-zA-Z0-9_-]/g, "_");
  const ext = (file.name?.split(".").pop() || "jpg").toLowerCase();
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `waste/${label}/${ts}.${ext}`;

  if (hasBlob) {
    const { url } = await put(filename, file.stream(), {
      access: "public",
      addRandomSuffix: false,
      contentType: file.type || "image/jpeg",
    });
    return { url, pathname: filename, size: file.size, uploadedAt: new Date() };
  }

  // === Lokal: simpan ke /public/uploads/<label>/<ts>.<ext>
  await ensureDir();
  const dest = path.join(UPLOAD_DIR, label);
  await fs.mkdir(dest, { recursive: true });
  const buf = Buffer.from(await file.arrayBuffer());
  const localPath = path.join(dest, `${ts}.${ext}`);
  await fs.writeFile(localPath, buf);
  const url = `/uploads/${label}/${ts}.${ext}`;
  return { url, pathname: `uploads/${label}/${ts}.${ext}`, size: buf.length, uploadedAt: Date.now() };
}

export async function listFiles() {
  if (hasBlob) {
    const blobs = await list({ prefix: "waste/" });
    return blobs.blobs
      .map(b => ({
        url: b.url,
        pathname: b.pathname,
        size: b.size,
        uploadedAt: b.uploadedAt ?? 0,
      }))
      .sort((a, b) => {
        const at = typeof a.uploadedAt === "number" ? a.uploadedAt : new Date(a.uploadedAt).getTime();
        const bt = typeof b.uploadedAt === "number" ? b.uploadedAt : new Date(b.uploadedAt).getTime();
        return bt - at;
      });
  }

  await ensureDir();
  const labels = await fs.readdir(UPLOAD_DIR, { withFileTypes: true }).catch(() => []);
  const items: Array<{ url: string; pathname: string; size: number; uploadedAt: number }> = [];
  for (const d of labels) {
    if (!d.isDirectory()) continue;
    const label = d.name;
    const dir = path.join(UPLOAD_DIR, label);
    const files = await fs.readdir(dir).catch(() => []);
    for (const name of files) {
      const p = path.join(dir, name);
      const st = await fs.stat(p).catch(() => null);
      if (!st?.isFile()) continue;
      items.push({
        url: `/uploads/${label}/${name}`,
        pathname: `uploads/${label}/${name}`,
        size: st.size,
        uploadedAt: st.mtimeMs,
      });
    }
  }
  items.sort((a, b) => b.uploadedAt - a.uploadedAt);
  return items;
}

export async function deleteFile(pathname: string) {
  // Normalisasi input: buang leading slash & backslash → jadikan path POSIX-like
  const clean = pathname.replace(/^[/\\]+/, "").replace(/\\/g, "/");

  if (hasBlob) {
    // Hapus di Vercel Blob: perlu "waste/..." persis seperti saat upload
    await blobDel(clean);
    return true;
  }

  // Lokal: join ke /public lalu unlink bila ada
  const abs = path.join(process.cwd(), "public", clean);
  try {
    // Cek ada atau tidak; kalau tidak ada, anggap sudah terhapus
    const st = await fs.stat(abs).catch(() => null);
    if (!st?.isFile()) return true;
    await fs.unlink(abs);
    return true;
  } catch {
    // Jangan lempar error agar API bisa tetap balas ok
    return false;
  }
}
