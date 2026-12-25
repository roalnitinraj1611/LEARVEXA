import React, { useEffect, useRef, useState } from 'react';
import { Check, Maximize2, RefreshCw, Sparkles, X } from 'lucide-react';
import { FULL_FRAME_QUAD, ScannerCorner, ScannerQuad } from './scannerTypes';
import { detectDocumentBounds, loadImage } from './imageProcessing';

interface CropPerspectiveEditorProps {
  originalDataUrl: string;
  initialCorners: ScannerQuad;
  initialAutoDetected: boolean;
  initialConfidence: number;
  onCancel: () => void;
  onApply: (
    corners: ScannerQuad,
    autoDetected: boolean,
    confidence: number
  ) => Promise<void>;
}

const CORNER_LABELS = ['TL', 'TR', 'BR', 'BL'];

export const CropPerspectiveEditor: React.FC<CropPerspectiveEditorProps> = ({
  originalDataUrl,
  initialCorners,
  initialAutoDetected,
  initialConfidence,
  onCancel,
  onApply,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);

  const [corners, setCorners] = useState<ScannerQuad>(() => [
    { ...initialCorners[0] },
    { ...initialCorners[1] },
    { ...initialCorners[2] },
    { ...initialCorners[3] },
  ]);
  const [autoDetected, setAutoDetected] = useState(initialAutoDetected);
  const [confidence, setConfidence] = useState(initialConfidence);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [imgAspect, setImgAspect] = useState<number>(3 / 4);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [statusNote, setStatusNote] = useState<string>(
    initialAutoDetected
      ? `Edges auto-detected (${Math.round(initialConfidence * 100)}% confidence). Drag any corner to fine-tune.`
      : 'Drag the 4 corners onto the document edges, or tap Auto Detect.'
  );
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let alive = true;
    loadImage(originalDataUrl)
      .then((img) => {
        if (!alive) return;
        loadedImgRef.current = img;
        setImgAspect(img.naturalWidth / Math.max(1, img.naturalHeight));
      })
      .catch(() => {
        if (alive) setErrorMsg('Could not load original page image.');
      });
    return () => {
      alive = false;
    };
  }, [originalDataUrl]);

  // Draw magnified loupe near top while dragging a corner so fingers don't hide the edge
  useEffect(() => {
    if (activeIdx === null || !loupeCanvasRef.current || !loadedImgRef.current) return;
    const canvas = loupeCanvasRef.current;
    const ctx = canvas.getContext('2d');
    const img = loadedImgRef.current;
    if (!ctx) return;

    const c = corners[activeIdx];
    const cx = c.x * img.naturalWidth;
    const cy = c.y * img.naturalHeight;
    const sampleRadius = Math.max(40, Math.min(img.naturalWidth, img.naturalHeight) * 0.08);
    const size = canvas.width;

    ctx.fillStyle = '#050607';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(
      img,
      cx - sampleRadius,
      cy - sampleRadius,
      sampleRadius * 2,
      sampleRadius * 2,
      0,
      0,
      size,
      size
    );
    // Crosshair
    ctx.strokeStyle = '#00D68F';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(size / 2 - 12, size / 2);
    ctx.lineTo(size / 2 + 12, size / 2);
    ctx.moveTo(size / 2, size / 2 - 12);
    ctx.lineTo(size / 2, size / 2 + 12);
    ctx.stroke();
  }, [activeIdx, corners]);

  const updateCornerFromPointer = (clientX: number, clientY: number, idx: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    setCorners((prev) => {
      const next: ScannerQuad = [
        { ...prev[0] },
        { ...prev[1] },
        { ...prev[2] },
        { ...prev[3] },
      ];
      next[idx] = { x: nx, y: ny };
      return next;
    });
    setAutoDetected(false);
  };

  const handlePointerDown = (e: React.PointerEvent, idx: number) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setActiveIdx(idx);
    updateCornerFromPointer(e.clientX, e.clientY, idx);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (activeIdx === null) return;
    e.preventDefault();
    updateCornerFromPointer(e.clientX, e.clientY, activeIdx);
  };

  const handlePointerUp = () => {
    setActiveIdx(null);
  };

  const handleAutoDetect = async () => {
    setIsDetecting(true);
    setErrorMsg('');
    try {
      const res = await detectDocumentBounds(originalDataUrl);
      setCorners(res.corners);
      setAutoDetected(res.autoDetected);
      setConfidence(res.confidence);
      setStatusNote(
        res.autoDetected
          ? `Boundaries detected (${Math.round(res.confidence * 100)}% confidence).`
          : 'No sharp page border found automatically — adjust corners manually or use Full Frame.'
      );
    } catch {
      setErrorMsg('Automatic edge detection failed. Adjust corners manually.');
    } finally {
      setIsDetecting(false);
    }
  };

  const handleFullFrame = () => {
    setCorners([
      { ...FULL_FRAME_QUAD[0] },
      { ...FULL_FRAME_QUAD[1] },
      { ...FULL_FRAME_QUAD[2] },
      { ...FULL_FRAME_QUAD[3] },
    ]);
    setAutoDetected(false);
    setConfidence(0);
    setStatusNote('Full image frame selected.');
  };

  const handleApply = async () => {
    setIsApplying(true);
    setErrorMsg('');
    try {
      await onApply(corners, autoDetected, confidence);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Perspective crop failed. Check corner positions.'
      );
      setIsApplying(false);
    }
  };

  const polygonPoints = corners
    .map((c: ScannerCorner) => `${(c.x * 100).toFixed(2)},${(c.y * 100).toFixed(2)}`)
    .join(' ');

  return (
    <div className="fixed inset-0 h-[100dvh] z-[85] bg-[#050607] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] bg-[#0D1012] border-b border-white/[0.08] shrink-0">
        <button
          type="button"
          onClick={onCancel}
          disabled={isApplying}
          className="min-h-[44px] px-3 rounded-xl text-sm text-[#929B9B] hover:text-[#F5F7F7] flex items-center gap-1.5"
        >
          <X className="w-4 h-4" />
          Cancel
        </button>
        <span className="text-sm font-semibold text-[#F5F7F7]">Crop &amp; Perspective</span>
        <button
          type="button"
          onClick={handleApply}
          disabled={isApplying}
          className="min-h-[44px] px-4 rounded-xl bg-[#00D68F] hover:bg-[#00bf7f] text-xs font-bold text-black flex items-center gap-1.5 disabled:opacity-60"
        >
          {isApplying ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {isApplying ? 'Cropping…' : 'Apply'}
        </button>
      </div>

      {/* Status bar */}
      <div className="px-4 py-2 bg-[#0D1012]/70 border-b border-white/[0.06] text-center shrink-0">
        <p className="text-xs text-[#929B9B]">{statusNote}</p>
        {errorMsg && <p className="text-xs text-red-400 font-medium mt-1">{errorMsg}</p>}
      </div>

      {/* Interactive Image Canvas */}
      <div className="relative flex-1 overflow-hidden flex items-center justify-center p-4 bg-black touch-none">
        {/* Corner Magnifier Loupe */}
        {activeIdx !== null && (
          <div className="absolute top-3 left-3 z-20 pointer-events-none rounded-2xl border-2 border-[#00D68F] overflow-hidden shadow-2xl bg-black">
            <canvas ref={loupeCanvasRef} width={104} height={104} className="block" />
            <div className="bg-black/80 text-[10px] text-[#00D68F] font-semibold text-center py-0.5">
              {CORNER_LABELS[activeIdx]} Zoom
            </div>
          </div>
        )}

        <div
          ref={containerRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ aspectRatio: String(imgAspect) }}
          className="relative max-h-full max-w-full h-auto w-auto select-none"
        >
          <img
            src={originalDataUrl}
            alt="Original document"
            draggable={false}
            className="block w-full h-full object-contain pointer-events-none rounded-md"
          />

          {/* SVG Polygon Overlay with Dimmed Outside */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <mask id="vyroniq-crop-mask">
                <rect x="0" y="0" width="100" height="100" fill="white" />
                <polygon points={polygonPoints} fill="black" />
              </mask>
            </defs>
            <rect
              x="0"
              y="0"
              width="100"
              height="100"
              fill="rgba(0,0,0,0.52)"
              mask="url(#vyroniq-crop-mask)"
            />
            <polygon
              points={polygonPoints}
              fill="rgba(0, 214, 143, 0.08)"
              stroke="#00D68F"
              strokeWidth="0.65"
            />
          </svg>

          {/* Draggable Corner Handles (44px touch targets) */}
          {corners.map((c, idx) => (
            <button
              key={idx}
              type="button"
              onPointerDown={(e) => handlePointerDown(e, idx)}
              style={{
                left: `${c.x * 100}%`,
                top: `${c.y * 100}%`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full flex items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                activeIdx === idx ? 'z-20' : 'z-10'
              }`}
              aria-label={`Adjust corner ${CORNER_LABELS[idx]}`}
            >
              <span
                className={`w-5 h-5 rounded-full border-[2.5px] shadow-lg transition-transform ${
                  activeIdx === idx
                    ? 'bg-[#00D68F] border-white scale-125'
                    : 'bg-[#00D68F]/45 border-[#00D68F]'
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Tool Strip */}
      <div className="px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#0D1012] border-t border-white/[0.08] flex items-center justify-center gap-3 shrink-0">
        <button
          type="button"
          onClick={handleAutoDetect}
          disabled={isDetecting || isApplying}
          className="min-h-[44px] px-4 rounded-xl bg-[#121719] hover:bg-[#171D20] border border-white/[0.1] text-xs font-semibold text-[#F5F7F7] flex items-center gap-2 disabled:opacity-50"
        >
          {isDetecting ? (
            <RefreshCw className="w-4 h-4 text-[#00D68F] animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4 text-[#00D68F]" />
          )}
          Auto Detect
        </button>
        <button
          type="button"
          onClick={handleFullFrame}
          disabled={isApplying}
          className="min-h-[44px] px-4 rounded-xl bg-[#121719] hover:bg-[#171D20] border border-white/[0.1] text-xs font-semibold text-[#F5F7F7] flex items-center gap-2 disabled:opacity-50"
        >
          <Maximize2 className="w-4 h-4 text-[#438BFF]" />
          Full Frame
        </button>
      </div>
    </div>
  );
};
