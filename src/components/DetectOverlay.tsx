import { useRef, useState } from "react";
import { detectOnImageNoBox, Pred } from "@/lib/onnxDetect";

export default function DetectOverlay({ src }: { src: string }) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [pred, setPred] = useState<Pred | null>(null);
  const [loading, setLoading] = useState(false);

  async function run() {
    if (!imgRef.current) return;
    setLoading(true);
    const p = await detectOnImageNoBox(imgRef.current, 0.25); // confFilter 0.25
    setPred(p);
    setLoading(false);
  }

  return (
    <div className="relative rounded-xl overflow-hidden">
      <img ref={imgRef} src={src} className="w-full block" />
      <button onClick={run} className="absolute top-3 left-3 px-4 py-2 rounded-xl bg-sky-600 text-white">
        {loading ? "..." : "Detect"}
      </button>

      {pred?.best && (
        <div className="absolute top-3 right-3 px-3 py-1 rounded-xl bg-black/70 text-white text-sm">
          {pred.best.label} {(pred.best.score * 100).toFixed(0)}%
        </div>
      )}
    </div>
  );
}