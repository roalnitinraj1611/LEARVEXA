import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Columns2,
  CopyCheck,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Sliders,
  X,
} from 'lucide-react';
import {
  ScannerFilterMode,
  ScannerPageAdjustments,
  ScannerRotation,
} from './scannerTypes';
import { applyImageAdjustments } from './imageProcessing';

interface FilterAdjustEditorProps {
  croppedDataUrl: string;
  initialAdjustments: ScannerPageAdjustments;
  totalPages: number;
  onCancel: () => void;
  onApply: (adjustments: ScannerPageAdjustments, applyToAll: boolean) => Promise<void>;
}

const FILTER_MODES: Array<{ id: ScannerFilterMode; label: string; desc: string }> = [
  { id: 'original', label: 'Original', desc: 'Unfiltered' },
  { id: 'enhanced', label: 'Enhanced', desc: 'Bright paper' },
  { id: 'bw', label: 'B&W', desc: 'Crisp text' },
  { id: 'grayscale', label: 'Grayscale', desc: 'Smooth gray' },
];

export const FilterAdjustEditor: React.FC<FilterAdjustEditorProps> = ({
  croppedDataUrl,
  initialAdjustments,
  totalPages,
  onCancel,
  onApply,
}) => {
  const [adj, setAdj] = useState<ScannerPageAdjustments>({ ...initialAdjustments });
  const [previewUrl, setPreviewUrl] = useState<string>(croppedDataUrl);
  const [isRendering, setIsRendering] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [splitPos, setSplitPos] = useState(50);
  const [errorMsg, setErrorMsg] = useState('');
  const renderSeqRef = useRef(0);

  // Live preview render (capped to 900px for smooth mobile responsiveness)
  useEffect(() => {
    const seq = ++renderSeqRef.current;
    setIsRendering(true);
    setErrorMsg('');
    const timer = window.setTimeout(async () => {
      try {
        const res = await applyImageAdjustments(croppedDataUrl, adj, {
          maxDimension: 950,
          quality: 0.85,
        });
        if (seq === renderSeqRef.current) {
          setPreviewUrl(res.dataUrl);
        }
      } catch {
        if (seq === renderSeqRef.current) {
          setErrorMsg('Failed to render filter preview.');
        }
      } finally {
        if (seq === renderSeqRef.current) {
          setIsRendering(false);
        }
      }
    }, 90);

    return () => {
      window.clearTimeout(timer);
    };
  }, [croppedDataUrl, adj]);

  const handleRotate = (delta: 90 | -90) => {
    setAdj((prev) => {
      const next = (((prev.rotation + delta) % 360) + 360) % 360;
      return { ...prev, rotation: next as ScannerRotation };
    });
  };

  const handleReset = () => {
    setAdj({
      filter: 'original',
      brightness: 0,
      contrast: 0,
      sharpen: 0,
      rotation: 0,
    });
  };

  const handleSave = async (applyToAll: boolean) => {
    setIsSaving(true);
    setErrorMsg('');
    try {
      await onApply(adj, applyToAll);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not save image adjustments.'
      );
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 h-[100dvh] z-[85] bg-[#050607] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] bg-[#0D1012] border-b border-white/[0.08] shrink-0">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          className="min-h-[44px] px-3 rounded-xl text-sm text-[#929B9B] hover:text-[#F5F7F7] flex items-center gap-1.5"
        >
          <X className="w-4 h-4" />
          Cancel
        </button>
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#00D68F]" />
          <span className="text-sm font-semibold text-[#F5F7F7]">Enhance &amp; Filter</span>
        </div>
        <button
          type="button"
          onClick={() => handleSave(false)}
          disabled={isSaving}
          className="min-h-[44px] px-4 rounded-xl bg-[#00D68F] hover:bg-[#00bf7f] text-xs font-bold text-black flex items-center gap-1.5 disabled:opacity-60"
        >
          {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          Save
        </button>
      </div>

      {/* Preview Area with Before/After Split */}
      <div className="relative flex-1 overflow-hidden bg-black flex items-center justify-center p-4">
        <div className="relative max-h-full max-w-full flex items-center justify-center">
          {/* After (Processed) */}
          <img
            src={previewUrl}
            alt="Processed scan"
            className="max-h-[52vh] max-w-full object-contain rounded-lg border border-white/10"
          />

          {/* Before (Cropped Original) overlay when compare is active */}
          {compareMode && (
            <>
              <div
                className="absolute inset-0 overflow-hidden rounded-lg pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
              >
                <img
                  src={croppedDataUrl}
                  alt="Before processing"
                  style={{
                    transform: `rotate(${adj.rotation}deg)`,
                  }}
                  className="w-full h-full object-contain bg-black"
                />
              </div>
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#00D68F] pointer-events-none"
                style={{ left: `${splitPos}%` }}
              />
              <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-bold text-white">
                BEFORE
              </span>
              <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-[#00D68F]/90 text-[10px] font-bold text-black">
                AFTER
              </span>
            </>
          )}

          {isRendering && (
            <div className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/80 border border-white/15 flex items-center gap-1.5 text-[11px] text-white/90">
              <RefreshCw className="w-3 h-3 animate-spin text-[#00D68F]" />
              Updating…
            </div>
          )}
        </div>

        {/* Floating Before/After Toggle & Rotate Quick Buttons */}
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleRotate(-90)}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-black/80 border border-white/15 text-white flex items-center justify-center hover:bg-white/10"
              aria-label="Rotate left 90 degrees"
              title="Rotate Left"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleRotate(90)}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-black/80 border border-white/15 text-white flex items-center justify-center hover:bg-white/10"
              aria-label="Rotate right 90 degrees"
              title="Rotate Right"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <span className="px-2 py-1 rounded-lg bg-black/75 text-[11px] font-mono text-white/80">
              {adj.rotation}°
            </span>
          </div>

          <button
            type="button"
            onClick={() => setCompareMode((m) => !m)}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              compareMode
                ? 'bg-[#00D68F] text-black border-[#00D68F]'
                : 'bg-black/80 text-white border-white/15 hover:bg-white/10'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            Before / After
          </button>
        </div>
      </div>

      {/* Controls Sheet */}
      <div className="bg-[#0D1012] border-t border-white/[0.08] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-3 shrink-0 max-h-[44vh] overflow-y-auto">
        {errorMsg && (
          <p className="text-xs text-red-400 font-medium text-center">{errorMsg}</p>
        )}

        {/* Compare Split Slider */}
        {compareMode && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-[#929B9B]">
              <span>Compare Split</span>
              <span className="tabular-nums">{splitPos}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={splitPos}
              onChange={(e) => setSplitPos(Number(e.target.value))}
              className="w-full accent-[#00D68F]"
            />
          </div>
        )}

        {/* Filter Mode Grid */}
        <div className="grid grid-cols-4 gap-2">
          {FILTER_MODES.map((m) => {
            const active = adj.filter === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setAdj((prev) => ({ ...prev, filter: m.id }))}
                className={`min-h-[52px] px-2 rounded-xl border text-center transition-colors ${
                  active
                    ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                    : 'bg-[#121719] border-white/[0.08] text-[#F5F7F7] hover:border-white/20'
                }`}
              >
                <div className="text-xs font-semibold leading-tight">{m.label}</div>
                <div className="text-[10px] text-[#929B9B] leading-tight mt-0.5">{m.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Sliders: Brightness, Contrast, Sharpen */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1">
            <div className="flex justify-between text-[11px] text-[#929B9B]">
              <span>Brightness</span>
              <span className="tabular-nums font-mono text-[#F5F7F7]">
                {adj.brightness > 0 ? `+${adj.brightness}` : adj.brightness}
              </span>
            </div>
            <input
              type="range"
              min={-80}
              max={80}
              value={adj.brightness}
              onChange={(e) => setAdj((prev) => ({ ...prev, brightness: Number(e.target.value) }))}
              className="w-full accent-[#00D68F]"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[11px] text-[#929B9B]">
              <span>Contrast</span>
              <span className="tabular-nums font-mono text-[#F5F7F7]">
                {adj.contrast > 0 ? `+${adj.contrast}` : adj.contrast}
              </span>
            </div>
            <input
              type="range"
              min={-60}
              max={80}
              value={adj.contrast}
              onChange={(e) => setAdj((prev) => ({ ...prev, contrast: Number(e.target.value) }))}
              className="w-full accent-[#438BFF]"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[11px] text-[#929B9B]">
              <span>Sharpen {adj.filter === 'bw' ? '(N/A in B&W)' : ''}</span>
              <span className="tabular-nums font-mono text-[#F5F7F7]">{adj.sharpen}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              disabled={adj.filter === 'bw'}
              value={adj.sharpen}
              onChange={(e) => setAdj((prev) => ({ ...prev, sharpen: Number(e.target.value) }))}
              className="w-full accent-cyan-400 disabled:opacity-40"
            />
          </label>
        </div>

        {/* Utility Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[40px] px-3 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
          >
            Reset Adjustments
          </button>

          {totalPages > 1 && (
            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={isSaving}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#438BFF]/15 hover:bg-[#438BFF]/25 border border-[#438BFF]/40 text-xs font-semibold text-[#438BFF] flex items-center gap-1.5 disabled:opacity-50"
            >
              <CopyCheck className="w-4 h-4" />
              Apply to All {totalPages} Pages
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
