import React, { useEffect, useRef, useState } from 'react';
import { X, Type, ChevronLeft, ChevronRight } from 'lucide-react';
import { PdfAnnotationTool, PdfPageAnnotation } from '../../core/types';

interface PdfPageCanvasEditorProps {
  pdfCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  renderTick: number;
  activeTool: PdfAnnotationTool;
  activeColor: string;
  strokeSize: 'thin' | 'medium' | 'thick';
  annotations: PdfPageAnnotation[];
  onCommitPageAnnotations: (next: PdfPageAnnotation[]) => void;
  onPrevPage?: () => void;
  onNextPage?: () => void;
  canPrev?: boolean;
  canNext?: boolean;
  focusLockEmbedded?: boolean;
}

function getStrokeWidthInRef(
  tool: PdfAnnotationTool,
  size: 'thin' | 'medium' | 'thick'
): number {
  if (tool === 'highlighter') {
    return size === 'thin' ? 18 : size === 'medium' ? 28 : 42;
  }
  if (tool === 'underline' || tool === 'rect') {
    return size === 'thin' ? 2.5 : size === 'medium' ? 4 : 6.5;
  }
  return size === 'thin' ? 2.5 : size === 'medium' ? 5 : 9;
}

function distancePointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function hitTestAnnotation(
  ann: PdfPageAnnotation,
  nx: number,
  ny: number
): boolean {
  const tolerance = ann.kind === 'highlighter' ? 0.032 : 0.022;

  if (
    (ann.kind === 'pen' || ann.kind === 'highlighter' || ann.kind === 'underline') &&
    ann.points &&
    ann.points.length > 0
  ) {
    if (ann.points.length === 1) {
      return Math.hypot(nx - ann.points[0].x, ny - ann.points[0].y) <= tolerance;
    }
    for (let i = 1; i < ann.points.length; i++) {
      const p0 = ann.points[i - 1];
      const p1 = ann.points[i];
      if (distancePointToSegment(nx, ny, p0.x, p0.y, p1.x, p1.y) <= tolerance) {
        return true;
      }
    }
    return false;
  }

  if (
    ann.kind === 'rect' &&
    typeof ann.x === 'number' &&
    typeof ann.y === 'number' &&
    typeof ann.width === 'number' &&
    typeof ann.height === 'number'
  ) {
    const left = ann.width >= 0 ? ann.x : ann.x + ann.width;
    const right = left + Math.abs(ann.width);
    const top = ann.height >= 0 ? ann.y : ann.y + ann.height;
    const bottom = top + Math.abs(ann.height);
    return (
      nx >= left - tolerance &&
      nx <= right + tolerance &&
      ny >= top - tolerance &&
      ny <= bottom + tolerance
    );
  }

  if (ann.kind === 'text' && typeof ann.x === 'number' && typeof ann.y === 'number') {
    const approxW = Math.max(0.12, Math.min(0.45, (ann.text?.length || 6) * 0.014));
    const approxH = 0.06;
    return (
      nx >= ann.x - 0.015 &&
      nx <= ann.x + approxW &&
      ny >= ann.y - 0.015 &&
      ny <= ann.y + approxH
    );
  }

  return false;
}

function drawAnnotationList(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  list: PdfPageAnnotation[]
) {
  ctx.clearRect(0, 0, width, height);
  const refScale = width / 1000;

  for (const ann of list) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (
      (ann.kind === 'pen' || ann.kind === 'highlighter' || ann.kind === 'underline') &&
      ann.points &&
      ann.points.length >= 2
    ) {
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = Math.max(1.5, ann.strokeWidth * refScale);
      ctx.globalAlpha = ann.kind === 'highlighter' ? 0.36 : 0.96;

      ctx.beginPath();
      ctx.moveTo(ann.points[0].x * width, ann.points[0].y * height);
      if (ann.kind === 'pen' && ann.points.length > 2) {
        for (let i = 1; i < ann.points.length - 1; i++) {
          const midX = ((ann.points[i].x + ann.points[i + 1].x) / 2) * width;
          const midY = ((ann.points[i].y + ann.points[i + 1].y) / 2) * height;
          ctx.quadraticCurveTo(
            ann.points[i].x * width,
            ann.points[i].y * height,
            midX,
            midY
          );
        }
        const last = ann.points[ann.points.length - 1];
        ctx.lineTo(last.x * width, last.y * height);
      } else {
        for (let i = 1; i < ann.points.length; i++) {
          ctx.lineTo(ann.points[i].x * width, ann.points[i].y * height);
        }
      }
      ctx.stroke();
    } else if (
      ann.kind === 'rect' &&
      typeof ann.x === 'number' &&
      typeof ann.y === 'number' &&
      typeof ann.width === 'number' &&
      typeof ann.height === 'number'
    ) {
      const rx = (ann.width >= 0 ? ann.x : ann.x + ann.width) * width;
      const ry = (ann.height >= 0 ? ann.y : ann.y + ann.height) * height;
      const rw = Math.abs(ann.width) * width;
      const rh = Math.abs(ann.height) * height;

      ctx.strokeStyle = ann.color;
      ctx.fillStyle = ann.color;
      ctx.lineWidth = Math.max(1.5, ann.strokeWidth * refScale);
      ctx.globalAlpha = 0.12;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.globalAlpha = 0.96;
      ctx.strokeRect(rx, ry, rw, rh);
    } else if (
      ann.kind === 'text' &&
      typeof ann.x === 'number' &&
      typeof ann.y === 'number' &&
      ann.text?.trim()
    ) {
      const fontSize = Math.max(11, (ann.fontSize || 20) * refScale);
      ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
      const lines = ann.text.trim().split(/\r?\n/);
      const padX = Math.max(6, 7 * refScale);
      const padY = Math.max(4, 5 * refScale);
      const lineH = fontSize * 1.25;
      const maxW = Math.max(
        32,
        ...lines.map((l) => ctx.measureText(l || ' ').width)
      );
      const bx = ann.x * width;
      const by = ann.y * height;
      const bw = maxW + padX * 2;
      const bh = lines.length * lineH + padY * 2;

      ctx.fillStyle = 'rgba(13, 16, 18, 0.86)';
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = Math.max(1.2, 1.8 * refScale);
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, Math.max(4, 6 * refScale));
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ann.color;
      ctx.textBaseline = 'top';
      lines.forEach((line, idx) => {
        ctx.fillText(line, bx + padX, by + padY + idx * lineH);
      });
    }

    ctx.restore();
  }
}

export const PdfPageCanvasEditor: React.FC<PdfPageCanvasEditorProps> = ({
  pdfCanvasRef,
  renderTick,
  activeTool,
  activeColor,
  strokeSize,
  annotations,
  onCommitPageAnnotations,
  onPrevPage,
  onNextPage,
  canPrev = false,
  canNext = false,
  focusLockEmbedded = false,
}) => {
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const [draftAnn, setDraftAnn] = useState<PdfPageAnnotation | null>(null);
  const isDrawingRef = useRef(false);
  const erasedInDragRef = useRef(false);
  const workingListRef = useRef<PdfPageAnnotation[]>(annotations);
  const touchSwipeRef = useRef<{ x: number; y: number; time: number } | null>(null);

  // Text input popover state
  const [pendingTextPos, setPendingTextPos] = useState<{ x: number; y: number } | null>(
    null
  );
  const [pendingTextValue, setPendingTextValue] = useState('');

  useEffect(() => {
    workingListRef.current = annotations;
  }, [annotations]);

  // Repaint overlay whenever rendered page dimensions or annotations change
  useEffect(() => {
    const base = pdfCanvasRef.current;
    const overlay = overlayRef.current;
    if (!base || !overlay) return;

    const w = Math.max(1, base.width);
    const h = Math.max(1, base.height);
    if (overlay.width !== w || overlay.height !== h) {
      overlay.width = w;
      overlay.height = h;
    }
    const ctx = overlay.getContext('2d');
    if (!ctx) return;

    const listToDraw = draftAnn ? [...annotations, draftAnn] : annotations;
    drawAnnotationList(ctx, w, h, listToDraw);
  }, [pdfCanvasRef, renderTick, annotations, draftAnn]);

  const getNormalizedCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const el = overlayRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool === 'hand') return;
    e.preventDefault();
    const pt = getNormalizedCoords(e);

    if (activeTool === 'text') {
      setPendingTextPos(pt);
      setPendingTextValue('');
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;

    if (activeTool === 'eraser') {
      erasedInDragRef.current = false;
      const next = workingListRef.current.filter(
        (ann) => !hitTestAnnotation(ann, pt.x, pt.y)
      );
      if (next.length !== workingListRef.current.length) {
        workingListRef.current = next;
        erasedInDragRef.current = true;
        onCommitPageAnnotations(next);
      }
      return;
    }

    const widthVal = getStrokeWidthInRef(activeTool, strokeSize);
    const id = `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();

    if (activeTool === 'pen' || activeTool === 'highlighter') {
      setDraftAnn({
        id,
        kind: activeTool,
        color: activeColor,
        strokeWidth: widthVal,
        points: [pt],
        createdAt: nowIso,
      });
    } else if (activeTool === 'underline') {
      setDraftAnn({
        id,
        kind: 'underline',
        color: activeColor,
        strokeWidth: widthVal,
        points: [pt, pt],
        createdAt: nowIso,
      });
    } else if (activeTool === 'rect') {
      setDraftAnn({
        id,
        kind: 'rect',
        color: activeColor,
        strokeWidth: widthVal,
        x: pt.x,
        y: pt.y,
        width: 0,
        height: 0,
        createdAt: nowIso,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const pt = getNormalizedCoords(e);

    if (activeTool === 'eraser') {
      const next = workingListRef.current.filter(
        (ann) => !hitTestAnnotation(ann, pt.x, pt.y)
      );
      if (next.length !== workingListRef.current.length) {
        workingListRef.current = next;
        onCommitPageAnnotations(next);
      }
      return;
    }

    setDraftAnn((prev) => {
      if (!prev) return prev;
      if (prev.kind === 'pen' || prev.kind === 'highlighter') {
        const pts = prev.points || [];
        const last = pts[pts.length - 1];
        if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.0025) {
          return prev;
        }
        return { ...prev, points: [...pts, pt] };
      }
      if (prev.kind === 'underline' && prev.points && prev.points.length >= 1) {
        const start = prev.points[0];
        // Snap nearly horizontal underline cleanly if within subtle vertical drift
        const snappedY = Math.abs(pt.y - start.y) < 0.015 ? start.y : pt.y;
        return { ...prev, points: [start, { x: pt.x, y: snappedY }] };
      }
      if (
        prev.kind === 'rect' &&
        typeof prev.x === 'number' &&
        typeof prev.y === 'number'
      ) {
        return {
          ...prev,
          width: pt.x - prev.x,
          height: pt.y - prev.y,
        };
      }
      return prev;
    });
  };

  const finishStroke = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    if (draftAnn) {
      let valid = false;
      if (
        (draftAnn.kind === 'pen' ||
          draftAnn.kind === 'highlighter' ||
          draftAnn.kind === 'underline') &&
        draftAnn.points
      ) {
        const pts = draftAnn.points;
        if (pts.length === 1) {
          draftAnn.points = [
            pts[0],
            { x: Math.min(1, pts[0].x + 0.002), y: pts[0].y },
          ];
          valid = true;
        } else {
          valid =
            Math.hypot(
              pts[pts.length - 1].x - pts[0].x,
              pts[pts.length - 1].y - pts[0].y
            ) > 0.003 || pts.length > 2;
        }
      } else if (draftAnn.kind === 'rect') {
        valid =
          Math.abs(draftAnn.width || 0) > 0.01 &&
          Math.abs(draftAnn.height || 0) > 0.01;
      }

      if (valid) {
        onCommitPageAnnotations([...annotations, draftAnn]);
      }
      setDraftAnn(null);
    }
  };

  const handleSaveTextLabel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTextPos || !pendingTextValue.trim()) {
      setPendingTextPos(null);
      return;
    }
    const newTextAnn: PdfPageAnnotation = {
      id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'text',
      color: activeColor,
      strokeWidth: 2,
      x: pendingTextPos.x,
      y: pendingTextPos.y,
      text: pendingTextValue.trim(),
      fontSize: strokeSize === 'thin' ? 16 : strokeSize === 'medium' ? 20 : 25,
      createdAt: new Date().toISOString(),
    };
    onCommitPageAnnotations([...annotations, newTextAnn]);
    setPendingTextPos(null);
    setPendingTextValue('');
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (activeTool !== 'hand' || e.touches.length !== 1) {
      touchSwipeRef.current = null;
      return;
    }
    const t = e.touches[0];
    touchSwipeRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchSwipeRef.current;
    touchSwipeRef.current = null;
    if (!start || activeTool !== 'hand' || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const dt = Date.now() - start.time;
    if (dt < 700 && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      if (dx < 0 && canNext && onNextPage) {
        onNextPage();
      } else if (dx > 0 && canPrev && onPrevPage) {
        onPrevPage();
      }
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`relative inline-block max-w-full group select-none ${
        activeTool === 'hand' ? 'touch-pan-y' : ''
      }`}
    >
      <canvas
        ref={pdfCanvasRef}
        className="block rounded-lg shadow-lg max-w-full h-auto"
      />
      <canvas
        ref={overlayRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        className={`absolute inset-0 w-full h-full rounded-lg ${
          activeTool === 'hand'
            ? 'pointer-events-none'
            : activeTool === 'eraser'
            ? 'cursor-crosshair touch-none'
            : activeTool === 'text'
            ? 'cursor-text touch-none'
            : 'cursor-crosshair touch-none'
        }`}
      />

      {/* PC Mouse Click Edge Zones + Hover Chevrons when in Read mode */}
      {activeTool === 'hand' && canPrev && onPrevPage && (
        <button
          type="button"
          onClick={onPrevPage}
          aria-label="Previous page"
          title="Previous page (Click left side or press ←)"
          className="hidden sm:flex absolute inset-y-0 left-0 w-[14%] z-10 items-center justify-start pl-2.5 cursor-pointer bg-gradient-to-r from-black/15 to-transparent opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity rounded-l-lg"
        >
          <span className="w-10 h-10 rounded-full bg-[#0D1012]/85 border border-white/15 text-[#F5F7F7] flex items-center justify-center shadow-lg">
            <ChevronLeft className="w-5 h-5" />
          </span>
        </button>
      )}
      {activeTool === 'hand' && canNext && onNextPage && (
        <button
          type="button"
          onClick={onNextPage}
          aria-label="Next page"
          title="Next page (Click right side or press →)"
          className="hidden sm:flex absolute inset-y-0 right-0 w-[14%] z-10 items-center justify-end pr-2.5 cursor-pointer bg-gradient-to-l from-black/15 to-transparent opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity rounded-r-lg"
        >
          <span className="w-10 h-10 rounded-full bg-[#0D1012]/85 border border-white/15 text-[#F5F7F7] flex items-center justify-center shadow-lg">
            <ChevronRight className="w-5 h-5" />
          </span>
        </button>
      )}

      {pendingTextPos && (
        <div
          className={`fixed inset-0 ${
            focusLockEmbedded ? 'z-[115]' : 'z-50'
          } bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4`}
        >
          <form
            onSubmit={handleSaveTextLabel}
            className="mobile-sheet-enter w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#121719] border border-white/[0.1] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-3"
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F5F7F7] inline-flex items-center gap-2">
                <Type className="w-4 h-4 text-[#00D68F]" />
                Add Text Note on PDF Page
              </h3>
              <button
                type="button"
                onClick={() => setPendingTextPos(null)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={3}
              autoFocus
              value={pendingTextValue}
              onChange={(e) => setPendingTextValue(e.target.value)}
              placeholder="Type key formula, Hindi/English note, or reminder..."
              className="w-full rounded-xl bg-[#0D1012] border border-white/[0.08] p-3 text-sm text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingTextPos(null)}
                className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] text-xs font-medium text-[#929B9B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
              >
                Place Text on Page
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
