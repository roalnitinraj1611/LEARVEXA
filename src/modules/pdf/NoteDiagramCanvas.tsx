import React, { useEffect, useRef, useState } from 'react';
import {
  PenTool,
  Highlighter,
  Minus,
  MoveUpRight,
  Square,
  Circle,
  Type,
  Eraser,
  Undo2,
  Redo2,
  Trash2,
  Download,
} from 'lucide-react';
import {
  NoteDiagramShape,
  NoteDiagramTool,
  NotePageTemplate,
} from '../../core/types';
import { saveOrShareBlob } from '../../core/nativeAndroid';

interface NoteDiagramCanvasProps {
  shapes: NoteDiagramShape[];
  template: NotePageTemplate;
  onChangeShapes: (next: NoteDiagramShape[], snapshotDataUrl?: string) => void;
}

const TOOLS: Array<{
  id: NoteDiagramTool;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'pen', label: 'Pen', icon: PenTool },
  { id: 'highlighter', label: 'Highlight', icon: Highlighter },
  { id: 'arrow', label: 'Arrow', icon: MoveUpRight },
  { id: 'line', label: 'Line', icon: Minus },
  { id: 'rect', label: 'Box', icon: Square },
  { id: 'circle', label: 'Circle', icon: Circle },
  { id: 'text', label: 'Label', icon: Type },
  { id: 'eraser', label: 'Erase', icon: Eraser },
];

const COLORS = [
  { hex: '#F5F7F7', name: 'White' },
  { hex: '#00D68F', name: 'Emerald' },
  { hex: '#38BDF8', name: 'Cyan' },
  { hex: '#FACC15', name: 'Yellow' },
  { hex: '#FB7185', name: 'Pink' },
  { hex: '#C084FC', name: 'Violet' },
];

const WIDTHS = [
  { label: 'Fine', value: 2 },
  { label: 'Med', value: 3.5 },
  { label: 'Bold', value: 6 },
];

const LIGHT_INK_MAP: Record<string, string> = {
  '#F5F7F7': '#111827',
  '#FFFFFF': '#111827',
  '#00D68F': '#047857',
  '#38BDF8': '#0369A1',
  '#FACC15': '#B45309',
  '#FB7185': '#BE123C',
  '#C084FC': '#7E22CE',
};

function resolveInkForTheme(hex: string, isDark: boolean): string {
  if (isDark) return hex;
  return LIGHT_INK_MAP[hex.toUpperCase()] || LIGHT_INK_MAP[hex] || hex;
}

function drawTemplateBg(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  template: NotePageTemplate,
  isDark: boolean
): void {
  ctx.fillStyle = isDark ? '#0D1012' : '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  const lineStroke = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.09)';
  const dotFill = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.18)';

  if (template === 'ruled') {
    ctx.strokeStyle = lineStroke;
    ctx.lineWidth = 1;
    for (let y = 32; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  } else if (template === 'grid') {
    ctx.strokeStyle = lineStroke;
    ctx.lineWidth = 1;
    const step = 28;
    for (let x = 0; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  } else if (template === 'dotted') {
    ctx.fillStyle = dotFill;
    const step = 26;
    for (let y = 18; y < h; y += step) {
      for (let x = 18; x < w; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function renderShape(
  ctx: CanvasRenderingContext2D,
  s: NoteDiagramShape,
  w: number,
  h: number,
  isDark: boolean
): void {
  const inkColor = resolveInkForTheme(s.color, isDark);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (s.kind === 'pen' || s.kind === 'highlighter') {
    const pts = s.points || [];
    if (pts.length > 0) {
      ctx.strokeStyle = inkColor;
      ctx.globalAlpha = s.kind === 'highlighter' ? 0.34 : 1;
      ctx.lineWidth = s.kind === 'highlighter' ? Math.max(14, s.width * 4.5) : s.width;
      ctx.beginPath();
      ctx.moveTo(pts[0].x * w, pts[0].y * h);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x * w, pts[i].y * h);
      }
      if (pts.length === 1) {
        ctx.lineTo(pts[0].x * w + 0.5, pts[0].y * h + 0.5);
      }
      ctx.stroke();
    }
  } else if (s.kind === 'line' || s.kind === 'arrow') {
    const x1 = (s.x1 ?? 0) * w;
    const y1 = (s.y1 ?? 0) * h;
    const x2 = (s.x2 ?? 0) * w;
    const y2 = (s.y2 ?? 0) * h;
    ctx.strokeStyle = inkColor;
    ctx.fillStyle = inkColor;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    if (s.kind === 'arrow') {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = Math.max(12, s.width * 3.8);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(
        x2 - headLen * Math.cos(angle - Math.PI / 6),
        y2 - headLen * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        x2 - headLen * Math.cos(angle + Math.PI / 6),
        y2 - headLen * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fill();
    }
  } else if (s.kind === 'rect') {
    const rx = Math.min(s.x1 ?? 0, s.x2 ?? 0) * w;
    const ry = Math.min(s.y1 ?? 0, s.y2 ?? 0) * h;
    const rw = Math.abs((s.x2 ?? 0) - (s.x1 ?? 0)) * w;
    const rh = Math.abs((s.y2 ?? 0) - (s.y1 ?? 0)) * h;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = s.width;
    ctx.strokeRect(rx, ry, rw, rh);
  } else if (s.kind === 'circle') {
    const x1 = (s.x1 ?? 0) * w;
    const y1 = (s.y1 ?? 0) * h;
    const x2 = (s.x2 ?? 0) * w;
    const y2 = (s.y2 ?? 0) * h;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.ellipse(
      (x1 + x2) / 2,
      (y1 + y2) / 2,
      Math.abs(x2 - x1) / 2,
      Math.abs(y2 - y1) / 2,
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();
  } else if (s.kind === 'text' && s.text) {
    ctx.fillStyle = inkColor;
    ctx.font = '600 18px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(s.text, (s.x1 ?? 0) * w, (s.y1 ?? 0) * h);
  }

  ctx.restore();
}

function isPointNearShape(s: NoteDiagramShape, nx: number, ny: number): boolean {
  const tol = 0.035;
  if (s.kind === 'pen' || s.kind === 'highlighter') {
    return (s.points || []).some(
      (p) => Math.hypot(p.x - nx, p.y - ny) <= (s.kind === 'highlighter' ? 0.05 : tol)
    );
  }
  if (s.kind === 'text') {
    return (
      nx >= (s.x1 ?? 0) - 0.02 &&
      nx <= (s.x1 ?? 0) + 0.18 &&
      ny >= (s.y1 ?? 0) - 0.02 &&
      ny <= (s.y1 ?? 0) + 0.06
    );
  }
  const minX = Math.min(s.x1 ?? 0, s.x2 ?? 0) - tol;
  const maxX = Math.max(s.x1 ?? 0, s.x2 ?? 0) + tol;
  const minY = Math.min(s.y1 ?? 0, s.y2 ?? 0) - tol;
  const maxY = Math.max(s.y1 ?? 0, s.y2 ?? 0) + tol;
  return nx >= minX && nx <= maxX && ny >= minY && ny <= maxY;
}

export const NoteDiagramCanvas: React.FC<NoteDiagramCanvasProps> = ({
  shapes,
  template,
  onChangeShapes,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<NoteDiagramTool>('pen');
  const [color, setColor] = useState<string>('#00D68F');
  const [strokeWidth, setStrokeWidth] = useState<number>(3.5);
  const [draftShape, setDraftShape] = useState<NoteDiagramShape | null>(null);
  const [redoStack, setRedoStack] = useState<NoteDiagramShape[][]>([]);
  const [pendingTextPos, setPendingTextPos] = useState<{ x: number; y: number } | null>(
    null
  );
  const [pendingTextVal, setPendingTextVal] = useState('');
  const isDrawingRef = useRef(false);
  const draftShapeRef = useRef<NoteDiagramShape | null>(null);
  const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : true
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
      return;
    }
    const root = document.documentElement;
    const sync = () => setIsDarkTheme(root.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const CANVAS_W = 1000;
  const CANVAS_H = 560;

  const paintAll = (list: NoteDiagramShape[], draft?: NoteDiagramShape | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawTemplateBg(ctx, CANVAS_W, CANVAS_H, template, isDarkTheme);
    for (const s of list) renderShape(ctx, s, CANVAS_W, CANVAS_H, isDarkTheme);
    if (draft) renderShape(ctx, draft, CANVAS_W, CANVAS_H, isDarkTheme);
  };

  useEffect(() => {
    paintAll(shapes, draftShape);
  }, [shapes, draftShape, template, isDarkTheme]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const commitShapes = (next: NoteDiagramShape[]) => {
    paintAll(next, null);
    const snapshot = canvasRef.current?.toDataURL('image/png');
    onChangeShapes(next, snapshot);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormalizedPoint(e);
    if (tool === 'text') {
      setPendingTextPos(pt);
      setPendingTextVal('');
      return;
    }

    e.currentTarget.setPointerCapture?.(e.pointerId);
    isDrawingRef.current = true;

    if (tool === 'eraser') {
      const filtered = shapes.filter((s) => !isPointNearShape(s, pt.x, pt.y));
      if (filtered.length !== shapes.length) {
        setRedoStack([]);
        commitShapes(filtered);
      }
      return;
    }

    const id = `sh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const initialDraft: NoteDiagramShape =
      tool === 'pen' || tool === 'highlighter'
        ? {
            id,
            kind: tool,
            color,
            width: strokeWidth,
            points: [pt],
          }
        : {
            id,
            kind: tool,
            color,
            width: strokeWidth,
            x1: pt.x,
            y1: pt.y,
            x2: pt.x,
            y2: pt.y,
          };
    draftShapeRef.current = initialDraft;
    setDraftShape(initialDraft);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const pt = getNormalizedPoint(e);

    if (tool === 'eraser') {
      const filtered = shapes.filter((s) => !isPointNearShape(s, pt.x, pt.y));
      if (filtered.length !== shapes.length) {
        commitShapes(filtered);
      }
      return;
    }

    const prev = draftShapeRef.current;
    if (!prev) return;
    const nextDraft: NoteDiagramShape =
      prev.kind === 'pen' || prev.kind === 'highlighter'
        ? { ...prev, points: [...(prev.points || []), pt] }
        : { ...prev, x2: pt.x, y2: pt.y };
    draftShapeRef.current = nextDraft;
    setDraftShape(nextDraft);
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const finished = draftShapeRef.current;
    draftShapeRef.current = null;
    setDraftShape(null);
    if (finished) {
      setRedoStack([]);
      commitShapes([...shapes, finished]);
    }
  };

  const handlePlaceText = () => {
    if (!pendingTextPos || !pendingTextVal.trim()) {
      setPendingTextPos(null);
      setPendingTextVal('');
      return;
    }
    const newShape: NoteDiagramShape = {
      id: `sh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'text',
      color,
      width: strokeWidth,
      x1: pendingTextPos.x,
      y1: pendingTextPos.y,
      text: pendingTextVal.trim(),
    };
    setRedoStack([]);
    commitShapes([...shapes, newShape]);
    setPendingTextPos(null);
    setPendingTextVal('');
  };

  const handleUndo = () => {
    if (shapes.length === 0) return;
    const last = shapes[shapes.length - 1];
    setRedoStack((prev) => [shapes, ...prev.slice(0, 19)]);
    commitShapes(shapes.filter((s) => s.id !== last.id));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const [next, ...rest] = redoStack;
    setRedoStack(rest);
    commitShapes(next);
  };

  const handleClear = () => {
    if (shapes.length === 0) return;
    setRedoStack((prev) => [shapes, ...prev.slice(0, 19)]);
    commitShapes([]);
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      void saveOrShareBlob(blob, `learvexa-diagram-${Date.now()}.png`, {
        title: 'LEARVEXA Study Diagram',
        share: true,
      });
    }, 'image/png');
  };

  return (
    <div className="space-y-3">
      {/* Clean Two-Row Aligned Diagram Toolbar */}
      <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-2 space-y-2">
        {/* Row 1: Primary Drawing Tools */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {TOOLS.map((t) => {
            const Icon = t.icon;
            const active = tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTool(t.id)}
                className={`h-9 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? t.id === 'eraser'
                      ? 'bg-red-500/15 border-red-500/50 text-red-300 font-semibold'
                      : 'bg-[#00D68F] border-[#00D68F] text-[#050607] font-semibold'
                    : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Row 2: Ink Color, Stroke Width & History Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              {COLORS.map((c) => {
                const displayHex = resolveInkForTheme(c.hex, isDarkTheme);
                const label = c.hex === '#F5F7F7' && !isDarkTheme ? 'Black' : c.name;
                return (
                  <button
                    key={c.hex}
                    type="button"
                    title={label}
                    onClick={() => setColor(c.hex)}
                    style={{ backgroundColor: displayHex }}
                    className={`w-6 h-6 rounded-full border-2 shrink-0 transition-transform ${
                      color === c.hex
                        ? isDarkTheme
                          ? 'border-white scale-110'
                          : 'border-slate-900 scale-110'
                        : isDarkTheme
                        ? 'border-white/20 opacity-80 hover:opacity-100'
                        : 'border-slate-300 opacity-85 hover:opacity-100'
                    }`}
                    aria-label={`Ink color ${label}`}
                  />
                );
              })}
            </div>
            <span className="hidden sm:block h-5 w-px bg-white/[0.1]" />
            <div className="inline-flex items-center rounded-lg bg-[#121719] p-0.5 border border-white/[0.08] h-8">
              {WIDTHS.map((w) => (
                <button
                  key={w.label}
                  type="button"
                  onClick={() => setStrokeWidth(w.value)}
                  className={`h-full px-2.5 rounded-md text-[11px] font-medium transition-colors ${
                    strokeWidth === w.value
                      ? 'bg-[#00D68F]/20 text-[#00D68F]'
                      : 'text-[#929B9B] hover:text-[#F5F7F7]'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={shapes.length === 0}
              className="h-8 w-8 rounded-lg bg-[#121719] border border-white/[0.08] text-[#F5F7F7] disabled:opacity-35 inline-flex items-center justify-center shrink-0 hover:border-white/[0.2]"
              title="Undo"
              aria-label="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="h-8 w-8 rounded-lg bg-[#121719] border border-white/[0.08] text-[#F5F7F7] disabled:opacity-35 inline-flex items-center justify-center shrink-0 hover:border-white/[0.2]"
              title="Redo"
              aria-label="Redo"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <span className="h-5 w-px bg-white/[0.1] mx-0.5" />
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={shapes.length === 0}
              className="h-8 px-2.5 rounded-lg bg-[#121719] border border-white/[0.08] text-[11px] font-medium text-[#F5F7F7] disabled:opacity-35 inline-flex items-center gap-1.5 shrink-0 hover:border-[#00D68F]/40"
              title="Download PNG"
            >
              <Download className="w-3.5 h-3.5 text-[#00D68F]" />
              <span>PNG</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={shapes.length === 0}
              className="h-8 px-2.5 rounded-lg bg-[#121719] border border-white/[0.08] text-[11px] font-medium text-red-400 disabled:opacity-35 inline-flex items-center gap-1.5 shrink-0 hover:border-red-400/40"
              title="Clear diagram"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>
      </div>

      {/* Label Input Prompt (Inline, No window.prompt) */}
      {pendingTextPos && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/30 p-2.5">
          <input
            type="text"
            value={pendingTextVal}
            onChange={(e) => setPendingTextVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handlePlaceText();
            }}
            autoFocus
            placeholder="Type diagram label (e.g. Force = m × a)..."
            className="flex-1 min-w-[180px] h-9 rounded-lg bg-[#0D1012] border border-white/[0.12] px-3 text-xs text-[#F5F7F7] outline-none focus:border-[#00D68F]/60"
          />
          <button
            type="button"
            onClick={handlePlaceText}
            className="h-9 px-3.5 rounded-lg bg-[#00D68F] text-[#050607] text-xs font-semibold shrink-0"
          >
            Place
          </button>
          <button
            type="button"
            onClick={() => setPendingTextPos(null)}
            className="h-9 px-3 rounded-lg bg-[#121719] border border-white/[0.08] text-xs text-[#929B9B] shrink-0"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Responsive Drawing Surface */}
      <div className="rounded-2xl overflow-hidden border border-white/[0.1] bg-[#0D1012]">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full aspect-[1000/560] touch-none cursor-crosshair block"
        />
      </div>
    </div>
  );
};
