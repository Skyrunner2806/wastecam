"use client";
import { useEffect, useRef, useState } from "react";
import DetectOverlay from "@/components/DetectOverlay";

type Item = { url: string; pathname: string; size: number; uploadedAt?: number };

export default function Page() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function showToast(type: "ok" | "err", msg: string) {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 2200);
  }

  async function refresh() {
    setLoading(true);
    const r = await fetch("/api/list", { cache: "no-store" });
    let j: any = { items: [] };
    try { j = await r.json(); } catch {}
    setItems(j.items || []);
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function doUpload(file: File) {
    const fd = new FormData();
    fd.append("image", file, file.name || "upload.jpg");
    setIsUploading(true);
    try {
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      if (!r.ok) throw new Error(await r.text());
      await refresh();
      showToast("ok", "Upload sukses ✅");
    } catch (e) {
      console.error(e);
      showToast("err", "Upload gagal ❌");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = (e.currentTarget.elements.namedItem("image") as HTMLInputElement)?.files?.[0];
    if (file) await doUpload(file);
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void doUpload(file);
  }

  async function onDelete(pathname: string) {
    try {
      const r = await fetch("/api/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pathname }),
      });
      if (!r.ok) throw new Error(await r.text());
      setItems(prev => prev.filter(x => x.pathname !== pathname));
      showToast("ok", "Dihapus ✅");
    } catch (e) {
      console.error(e);
      showToast("err", "Gagal hapus ❌");
    }
  }

  return (
    <main className="wrap">
      {toast && (
        <div className={`toast ${toast.type === "ok" ? "toast-ok" : "toast-err"}`}>
          {toast.msg}
        </div>
      )}

      <header className="top">
        <div className="brand">
          <h1>Waste Detection Uploads</h1>
          <p>Unggah gambar manual (lokal). Siap untuk ESP32-CAM & model deteksi.</p>
        </div>
        <div className="actions-top">
          <button onClick={refresh} className="btn ghost" title="Refresh list">Refresh</button>
        </div>
      </header>

      <section className="card upload-card">
        <form onSubmit={onSubmit} className="form">
          <div
            className={`drop ${dragOver ? "drag" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            aria-label="Drop file here or click to select"
          >
            <input ref={fileInputRef} name="image" type="file" accept="image/*" hidden />
            <div className="drop-inner">
              <div className="drop-icon">📷</div>
              <div className="drop-text">
                <strong>Tarik & lepas</strong> gambar ke sini, atau <span className="link">klik untuk pilih</span>.
              </div>
            </div>
          </div>

          <div className="actions tight">
            <button className="btn" type="submit" disabled={isUploading}>
              {isUploading ? "Uploading…" : "Upload"}
            </button>
          </div>
        </form>
      </section>

      <section className="galeri-head">
        <h2>Galeri</h2>
        <span className="muted">{items.length} file</span>
      </section>

      {loading ? (
        <div className="skeleton-grid">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" />)}
        </div>
      ) : (
        <div className="grid">
          {items.map((it) => (
            <div key={it.pathname} className="thumb">
              {/* gambar + overlay deteksi */}
              <DetectOverlay src={it.url} />

              {/* meta info */}
              <div className="meta">
                <div className="path" title={it.pathname}>{it.pathname}</div>
                <div className="size">{(it.size / 1024).toFixed(1)} KB</div>
              </div>

              {/* tombol hapus */}
              <button
                className="btn delete-btn"
                onClick={() => onDelete(it.pathname)}
                title="Hapus"
              >
                ✕
              </button>
            </div>
          ))}
          {items.length === 0 && (
            <div className="empty">Belum ada file. Coba upload 1 gambar di atas 👆</div>
          )}
        </div>
      )}
    </main>
  );
}