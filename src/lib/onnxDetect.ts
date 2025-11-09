// src/lib/onnxDetect.ts
import * as ort from "onnxruntime-web";

/** Hasil per kelas */
export type ClassScore = { cls: number; label: string; score: number };
/** Hasil akhir tanpa bbox */
export type Pred = { best: ClassScore | null; topk: ClassScore[] };

// ===== URUTAN KELAS (sesuaikan dataset kamu) =====
let CLASSES = ["plastic", "glass", "metal", "organic", "paper", "cardboard"];

// (opsional) muat ulang dari /public/models/classes.json
export async function tryLoadClassesFromJson(url = "/models/classes.json") {
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (r.ok) {
      const arr = await r.json();
      if (Array.isArray(arr) && arr.length) {
        CLASSES = arr;
        console.log("Loaded classes:", CLASSES);
      }
    }
  } catch { /* ignore */ }
}

let session: ort.InferenceSession | null = null;
let inputName: string | null = null;
let outputName: string | null = null;

export async function loadSession(path = "/models/best.onnx") {
  if (!session) {
    // Jika butuh, bisa arahkan file WASM ke /public/ort/:
    // ort.env.wasm.wasmPaths = "/ort/";
    // ort.env.wasm.simd = true;

    session = await ort.InferenceSession.create(path, { executionProviders: ["wasm"] });
    inputName  = session.inputNames?.[0]  ?? "images";
    outputName = session.outputNames?.[0] ?? undefined;
    console.log("ORT ready:", { inputName, outputName });
  }
  return session!;
}

// ---------- Utils ----------
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const maybeProb = (v: number) => (v >= 0 && v <= 1 ? v : sigmoid(v));

/**
 * Deteksi TANPA bbox:
 * - Preprocess letterbox 640×640
 * - Jalankan ONNX
 * - Ambil skor kelas terbaik per proposal (obj * classProb)
 * - Agregasi: ambil maksimum skor untuk tiap kelas di semua proposal
 * - Kembalikan best + topk
 *
 * confFilter: abaikan proposal dengan skor max kelas < confFilter (default 0.25)
 * size: input model (default 640)
 * topK: berapa banyak kelas yang ingin ditampilkan (default 6 = semua)
 */
export async function detectOnImageNoBox(
  el: HTMLImageElement,
  confFilter = 0.25,
  size = 640,
  topK = 6
): Promise<Pred> {
  const s = await loadSession();

  // ---- Letterbox ke size×size (sesuai YOLOv8) ----
  const cnv = document.createElement("canvas");
  cnv.width = size; cnv.height = size;
  const ctx = cnv.getContext("2d")!;
  const r = Math.min(size / el.naturalWidth, size / el.naturalHeight);
  const nw = Math.round(el.naturalWidth * r);
  const nh = Math.round(el.naturalHeight * r);
  const dx = Math.floor((size - nw) / 2);
  const dy = Math.floor((size - nh) / 2);
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, size, size);
  ctx.drawImage(el, dx, dy, nw, nh);

  // ---- HWC -> CHW float32 [1,3,H,W] ----
  const img = ctx.getImageData(0, 0, size, size).data;
  const chw = new Float32Array(size * size * 3);
  for (let i = 0; i < img.length; i += 4) {
    const idx = i >> 2;
    chw[0 * size * size + idx] = img[i] / 255;
    chw[1 * size * size + idx] = img[i + 1] / 255;
    chw[2 * size * size + idx] = img[i + 2] / 255;
  }
  const input = new ort.Tensor("float32", chw, [1, 3, size, size]);

  // ---- Inference ----
  const feeds: Record<string, ort.Tensor> = { [inputName as string]: input };
  const outMap = await s.run(feeds);
  const outKey = outputName ?? Object.keys(outMap)[0];
  const t = outMap[outKey];

  const data = t.data as Float32Array | Float64Array | number[];
  const dims = t.dims;                 // [1, N, C] atau [1, C, N]
  console.log("ONNX output:", { outKey, dims });

  if (dims.length !== 3 || dims[0] !== 1) {
    throw new Error(`Unsupported output shape: ${dims.join("x")}`);
  }

  const isNC = dims[1] > dims[2];      // true: [1,N,C] ; false: [1,C,N]
  const N = isNC ? dims[1] : dims[2];
  const C = isNC ? dims[2] : dims[1];

  const nc = CLASSES.length;
  // C bisa = 4+nc (tanpa objectness) atau 5+nc (dengan objectness)
  const hasObj = (C === 5 + nc);

  // ---- Agregasi skor per kelas (ambil maksimum di semua proposal) ----
  const classMax = new Float32Array(nc).fill(0);

  if (isNC) {
    // [1, N, C] -> per proposal: [x y w h (obj)] + nc
    for (let i = 0; i < N; i++) {
      const base = i * C;

      let obj = 1.0, clsStart = 4;
      if (hasObj) { obj = maybeProb((data as any)[base + 4]); clsStart = 5; }

      // cari kelas terbaik proposal ini
      let localMax = 0;
      for (let c = 0; c < nc; c++) {
        const p = obj * maybeProb((data as any)[base + clsStart + c]);
        if (p > localMax) localMax = p;
        if (p > classMax[c]) classMax[c] = p;
      }
      // filter proposal sangat lemah (opsional)
      if (localMax < confFilter) continue;
    }
  } else {
    // [1, C, N] -> per proposal: [x y w h (obj)] lalu nc×N
    for (let i = 0; i < N; i++) {
      let obj = 1.0, clsOffset = 4;
      if (hasObj) { obj = maybeProb((data as any)[4 * N + i]); clsOffset = 5; }

      let localMax = 0;
      for (let c = 0; c < nc; c++) {
        const p = obj * maybeProb((data as any)[(clsOffset + c) * N + i]);
        if (p > localMax) localMax = p;
        if (p > classMax[c]) classMax[c] = p;
      }
      if (localMax < confFilter) continue;
    }
  }

  // Susun top-k kelas
  const ranked: ClassScore[] = CLASSES.map((name, cls) => ({
    cls, label: name, score: classMax[cls]
  })).sort((a, b) => b.score - a.score);

  const best = ranked[0]?.score > 0 ? ranked[0] : null;
  const topkList = ranked.slice(0, Math.min(topK, ranked.length));

  return { best, topk: topkList };
}