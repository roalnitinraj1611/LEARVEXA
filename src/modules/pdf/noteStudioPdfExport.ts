import { PDFDocument } from 'pdf-lib';
import {
  NoteDiagramShape,
  NoteHighlightColor,
  NotePageTemplate,
  NoteRichBlock,
} from '../../core/types';

export interface ExportNoteToPdfInput {
  title: string;
  subjectName: string;
  updatedAtIso: string;
  pageTemplate: NotePageTemplate;
  blocks: NoteRichBlock[];
  diagramShapes?: NoteDiagramShape[];
  diagramDataUrl?: string;
}

const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const CANVAS_W = 1240; // ~150 DPI A4
const CANVAS_H = 1754;
const MARGIN_X = 76;
const CONTENT_W = CANVAS_W - MARGIN_X * 2;
const TOP_MARGIN = 110;
const BOTTOM_MARGIN = 86;

const HIGHLIGHT_LIGHT_BG: Record<NoteHighlightColor, string> = {
  yellow: '#FEF08A',
  green: '#BBF7D0',
  cyan: '#BAE6FD',
  pink: '#FBCFE8',
};

const PRINT_COLOR_MAP: Record<string, string> = {
  '#F5F7F7': '#111827',
  '#FFFFFF': '#111827',
  '#00D68F': '#047857',
  '#438BFF': '#1D4ED8',
  '#38BDF8': '#0369A1',
  '#FACC15': '#B45309',
  '#FB7185': '#BE123C',
  '#C084FC': '#7E22CE',
};

function mapColorForPrint(color: string): string {
  return PRINT_COLOR_MAP[color.toUpperCase()] || PRINT_COLOR_MAP[color] || color;
}

function drawPageTemplate(
  ctx: CanvasRenderingContext2D,
  template: NotePageTemplate
): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  if (template === 'ruled') {
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 1.5;
    for (let y = 136; y < CANVAS_H - 60; y += 46) {
      ctx.beginPath();
      ctx.moveTo(MARGIN_X - 18, y);
      ctx.lineTo(CANVAS_W - MARGIN_X + 18, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#FCA5A5';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X - 10, 108);
    ctx.lineTo(MARGIN_X - 10, CANVAS_H - 60);
    ctx.stroke();
  } else if (template === 'grid') {
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 1;
    const step = 36;
    for (let x = MARGIN_X - 16; x <= CANVAS_W - MARGIN_X + 16; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 108);
      ctx.lineTo(x, CANVAS_H - 60);
      ctx.stroke();
    }
    for (let y = 108; y <= CANVAS_H - 60; y += step) {
      ctx.beginPath();
      ctx.moveTo(MARGIN_X - 16, y);
      ctx.lineTo(CANVAS_W - MARGIN_X + 16, y);
      ctx.stroke();
    }
  } else if (template === 'dotted') {
    ctx.fillStyle = '#CBD5E1';
    const step = 36;
    for (let y = 122; y <= CANVAS_H - 60; y += step) {
      for (let x = MARGIN_X - 8; x <= CANVAS_W - MARGIN_X + 8; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawHeaderAndFooter(
  ctx: CanvasRenderingContext2D,
  input: ExportNoteToPdfInput,
  pageNumber: number
): void {
  // Header strip on every page
  ctx.fillStyle = '#6B7280';
  ctx.font = '600 18px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(`LEARVEXA Note Studio · ${input.subjectName}`, MARGIN_X, 48);

  const dateText = new Date(input.updatedAtIso).toLocaleDateString([], {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const dateWidth = ctx.measureText(dateText).width;
  ctx.fillText(dateText, CANVAS_W - MARGIN_X - dateWidth, 48);

  ctx.strokeStyle = '#D1D5DB';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, 74);
  ctx.lineTo(CANVAS_W - MARGIN_X, 74);
  ctx.stroke();

  // Footer
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
  const footerText = `Page ${pageNumber}`;
  const fw = ctx.measureText(footerText).width;
  ctx.fillText(footerText, CANVAS_W - MARGIN_X - fw, CANVAS_H - 36);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = (text || '').split(/\r?\n/);
  const result: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      result.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate;
      } else {
        if (line) result.push(line);
        // Handle single very long word
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) result.push(chunk);
              chunk = ch;
            }
          }
          line = chunk;
        } else {
          line = word;
        }
      }
    }
    if (line) result.push(line);
  }
  return result.length > 0 ? result : [''];
}

function drawDiagramShapesForPrint(
  ctx: CanvasRenderingContext2D,
  shapes: NoteDiagramShape[],
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
): void {
  ctx.save();
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(boxX, boxY, boxW, boxH, 16);
  } else {
    ctx.rect(boxX, boxY, boxW, boxH);
  }
  ctx.fill();
  // Clip to the full rounded diagram box BEFORE grid loops overwrite the current path
  ctx.clip();

  // subtle grid inside diagram box
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  for (let gx = boxX + 36; gx < boxX + boxW; gx += 36) {
    ctx.beginPath();
    ctx.moveTo(gx, boxY);
    ctx.lineTo(gx, boxY + boxH);
    ctx.stroke();
  }
  for (let gy = boxY + 36; gy < boxY + boxH; gy += 36) {
    ctx.beginPath();
    ctx.moveTo(boxX, gy);
    ctx.lineTo(boxX + boxW, gy);
    ctx.stroke();
  }

  for (const s of shapes) {
    const color = mapColorForPrint(s.color);
    const sx = (nx: number) => boxX + nx * boxW;
    const sy = (ny: number) => boxY + ny * boxH;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (s.kind === 'pen' || s.kind === 'highlighter') {
      const pts = s.points || [];
      if (pts.length > 0) {
        ctx.strokeStyle = color;
        ctx.globalAlpha = s.kind === 'highlighter' ? 0.34 : 1;
        ctx.lineWidth = s.kind === 'highlighter' ? Math.max(18, s.width * 5) : Math.max(2, s.width * 1.4);
        ctx.beginPath();
        ctx.moveTo(sx(pts[0].x), sy(pts[0].y));
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(sx(pts[i].x), sy(pts[i].y));
        }
        if (pts.length === 1) ctx.lineTo(sx(pts[0].x) + 0.5, sy(pts[0].y) + 0.5);
        ctx.stroke();
      }
    } else if (s.kind === 'line' || s.kind === 'arrow') {
      const x1 = sx(s.x1 ?? 0);
      const y1 = sy(s.y1 ?? 0);
      const x2 = sx(s.x2 ?? 0);
      const y2 = sy(s.y2 ?? 0);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = Math.max(2.5, s.width * 1.5);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      if (s.kind === 'arrow') {
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const headLen = 18;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
      }
    } else if (s.kind === 'rect') {
      const rx = sx(Math.min(s.x1 ?? 0, s.x2 ?? 0));
      const ry = sy(Math.min(s.y1 ?? 0, s.y2 ?? 0));
      const rw = Math.abs(sx(s.x2 ?? 0) - sx(s.x1 ?? 0));
      const rh = Math.abs(sy(s.y2 ?? 0) - sy(s.y1 ?? 0));
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2.5, s.width * 1.5);
      ctx.strokeRect(rx, ry, rw, rh);
    } else if (s.kind === 'circle') {
      const x1 = sx(s.x1 ?? 0);
      const y1 = sy(s.y1 ?? 0);
      const x2 = sx(s.x2 ?? 0);
      const y2 = sy(s.y2 ?? 0);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2.5, s.width * 1.5);
      ctx.beginPath();
      ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.kind === 'text' && s.text) {
      ctx.fillStyle = color;
      ctx.font = '600 24px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText(s.text, sx(s.x1 ?? 0), sy(s.y1 ?? 0));
    }

    ctx.restore();
  }
  ctx.restore();

  // Crisp outer border drawn outside the clip region
  ctx.save();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(boxX, boxY, boxW, boxH, 16);
  } else {
    ctx.rect(boxX, boxY, boxW, boxH);
  }
  ctx.stroke();
  ctx.restore();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function generateNoteStudioPdfWithMeta(
  input: ExportNoteToPdfInput
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const pageCanvases: HTMLCanvasElement[] = [];

  const createPage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext('2d')!;
    drawPageTemplate(ctx, input.pageTemplate);
    drawHeaderAndFooter(ctx, input, pageCanvases.length + 1);
    pageCanvases.push(canvas);
    return { canvas, ctx };
  };

  let { ctx } = createPage();
  let y = TOP_MARGIN;

  const ensureSpace = (needed: number) => {
    if (y + needed > CANVAS_H - BOTTOM_MARGIN) {
      ({ ctx } = createPage());
      y = TOP_MARGIN;
    }
  };

  // Title block
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 44px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textBaseline = 'top';
  const titleLines = wrapLines(ctx, input.title || 'Untitled Note', CONTENT_W);
  for (const tl of titleLines) {
    ensureSpace(56);
    ctx.fillText(tl, MARGIN_X, y);
    y += 54;
  }
  y += 18;

  // Rich content blocks
  for (const block of input.blocks) {
    const isCallout =
      block.type === 'formula' ||
      block.type === 'important' ||
      block.type === 'tip';
    const isHeading = block.type === 'heading';
    const fontSize = isHeading ? 31 : isCallout ? 24 : 25;
    const lineH = isHeading ? 42 : 38;
    const weight = block.bold || isHeading ? '700' : isCallout ? '600' : '400';
    const style = block.italic ? 'italic ' : '';

    ctx.font = `${style}${weight} ${fontSize}px system-ui, -apple-system, "Segoe UI", "Noto Sans Devanagari", sans-serif`;
    ctx.textBaseline = 'top';

    const innerPadX = isCallout ? 26 : block.type === 'bullet' || block.type === 'checkbox' ? 36 : 0;
    const maxLineW = CONTENT_W - innerPadX * (isCallout ? 2 : 1);
    const lines = wrapLines(ctx, block.text, maxLineW);
    const blockHeight = lines.length * lineH + (isCallout ? 44 : 10);

    ensureSpace(Math.min(blockHeight, CANVAS_H - TOP_MARGIN - BOTTOM_MARGIN));

    if (isCallout) {
      const palette =
        block.type === 'formula'
          ? { bg: '#EFF6FF', border: '#2563EB', label: 'FORMULA', text: '#1E3A8A' }
          : block.type === 'important'
          ? { bg: '#FEF2F2', border: '#DC2626', label: 'IMPORTANT', text: '#991B1B' }
          : { bg: '#ECFDF5', border: '#059669', label: 'EXAM TIP', text: '#065F46' };

      ctx.fillStyle = palette.bg;
      ctx.beginPath();
      ctx.roundRect(MARGIN_X, y, CONTENT_W, blockHeight, 12);
      ctx.fill();

      ctx.fillStyle = palette.border;
      ctx.fillRect(MARGIN_X, y, 8, blockHeight);

      ctx.font = '700 16px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = palette.border;
      ctx.fillText(palette.label, MARGIN_X + 26, y + 12);

      y += 34;
      ctx.font = `${style}${weight} ${fontSize}px system-ui, -apple-system, "Segoe UI", "Noto Sans Devanagari", sans-serif`;
      ctx.fillStyle = palette.text;
    } else if (block.type === 'bullet') {
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.arc(MARGIN_X + 12, y + lineH * 0.42, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1F2937';
    } else if (block.type === 'checkbox') {
      ctx.strokeStyle = block.checked ? '#059669' : '#64748B';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(MARGIN_X + 2, y + 6, 22, 22);
      if (block.checked) {
        ctx.fillStyle = '#059669';
        ctx.fillRect(MARGIN_X + 2, y + 6, 22, 22);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(MARGIN_X + 7, y + 17);
        ctx.lineTo(MARGIN_X + 12, y + 22);
        ctx.lineTo(MARGIN_X + 20, y + 11);
        ctx.stroke();
      }
      ctx.fillStyle = block.checked ? '#64748B' : '#1F2937';
    } else {
      ctx.fillStyle = isHeading ? '#0F172A' : '#1F2937';
    }

    for (const line of lines) {
      if (y + lineH > CANVAS_H - BOTTOM_MARGIN) {
        ({ ctx } = createPage());
        y = TOP_MARGIN;
        ctx.font = `${style}${weight} ${fontSize}px system-ui, -apple-system, "Segoe UI", "Noto Sans Devanagari", sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillStyle = isHeading ? '#0F172A' : '#1F2937';
      }
      const tx = MARGIN_X + innerPadX;
      if (block.highlight && line) {
        const lw = ctx.measureText(line).width;
        ctx.save();
        ctx.fillStyle = HIGHLIGHT_LIGHT_BG[block.highlight];
        ctx.fillRect(tx - 4, y + 2, lw + 8, lineH - 6);
        ctx.restore();
      }
      ctx.fillText(line, tx, y);
      if (block.underline && line) {
        const lw = ctx.measureText(line).width;
        ctx.save();
        ctx.strokeStyle = isCallout ? '#1E3A8A' : '#059669';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(tx, y + fontSize + 5);
        ctx.lineTo(tx + lw, y + fontSize + 5);
        ctx.stroke();
        ctx.restore();
      }
      y += lineH;
    }

    y += isCallout ? 24 : isHeading ? 12 : 10;
  }

  // Diagram section (if drawn)
  const hasVectorDiagram = input.diagramShapes && input.diagramShapes.length > 0;
  const hasBitmapDiagram = Boolean(input.diagramDataUrl);

  if (hasVectorDiagram || hasBitmapDiagram) {
    const diagramBoxH = Math.round(CONTENT_W * 0.56);
    ensureSpace(diagramBoxH + 56);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('2D Diagram / Visual Sketch', MARGIN_X, y);
    y += 34;

    if (hasVectorDiagram && input.diagramShapes) {
      drawDiagramShapesForPrint(ctx, input.diagramShapes, MARGIN_X, y, CONTENT_W, diagramBoxH);
      y += diagramBoxH + 20;
    } else if (input.diagramDataUrl) {
      const img = await loadImage(input.diagramDataUrl);
      if (img) {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(MARGIN_X, y, CONTENT_W, diagramBoxH);
        ctx.drawImage(img, MARGIN_X, y, CONTENT_W, diagramBoxH);
        y += diagramBoxH + 20;
      }
    }
  }

  // Pack all canvases into a single crisp PDF
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(input.title || 'LEARVEXA Study Note');
  pdfDoc.setCreator('LEARVEXA Note Studio');

  for (const canvas of pageCanvases) {
    const pngDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const base64 = pngDataUrl.split(',')[1];
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const embedded = await pdfDoc.embedJpg(bytes);
    const page = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: A4_WIDTH_PT,
      height: A4_HEIGHT_PT,
    });
  }

  const bytes = await pdfDoc.save();
  return { bytes, pageCount: pageCanvases.length };
}

export async function generateNoteStudioPdfBytes(
  input: ExportNoteToPdfInput
): Promise<Uint8Array> {
  const { bytes } = await generateNoteStudioPdfWithMeta(input);
  return bytes;
}
