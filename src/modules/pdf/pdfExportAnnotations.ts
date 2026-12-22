import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { PdfPageAnnotation } from '../../core/types';

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return rgb(0.98, 0.8, 0.08);
  }
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

function isWinAnsiSafe(text: string): boolean {
  return /^[\x20-\x7E\r\n\t]+$/.test(text);
}

function renderUnicodeTextToPngBytes(
  text: string,
  colorHex: string,
  fontPx: number
): { bytes: Uint8Array; widthPx: number; heightPx: number } | null {
  if (typeof document === 'undefined') return null;
  const scale = 2;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const lines = text.split(/\r?\n/);
  const font = `600 ${fontPx}px system-ui, -apple-system, sans-serif`;
  ctx.font = font;
  const maxTextW = Math.max(
    40,
    ...lines.map((line) => ctx.measureText(line || ' ').width)
  );
  const padX = 10;
  const padY = 6;
  const lineHeight = Math.round(fontPx * 1.28);
  const logicalW = Math.ceil(maxTextW + padX * 2);
  const logicalH = Math.ceil(lines.length * lineHeight + padY * 2);

  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(13, 16, 18, 0.86)';
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(0.75, 0.75, logicalW - 1.5, logicalH - 1.5, 6);
  ctx.fill();
  ctx.stroke();

  ctx.font = font;
  ctx.fillStyle = colorHex;
  ctx.textBaseline = 'top';
  lines.forEach((line, idx) => {
    ctx.fillText(line, padX, padY + idx * lineHeight);
  });

  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1] || '';
  const binStr = atob(base64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return { bytes, widthPx: logicalW, heightPx: logicalH };
}

export async function exportAnnotatedPdfBytes(
  originalBytes: ArrayBuffer | Uint8Array,
  annotationsByPage: Record<number, PdfPageAnnotation[]>
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(originalBytes);
  const pages = pdfDoc.getPages();
  const helvetica = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  for (const [pageKey, items] of Object.entries(annotationsByPage)) {
    const pageNum = Number(pageKey);
    if (!Number.isFinite(pageNum) || pageNum < 1 || pageNum > pages.length) {
      continue;
    }
    if (!items || items.length === 0) continue;

    const page = pages[pageNum - 1];
    const { width, height } = page.getSize();
    const scaleFactor = width / 1000;

    for (const ann of items) {
      const color = hexToRgb(ann.color);
      const thickness = Math.max(0.8, ann.strokeWidth * scaleFactor);

      if (
        (ann.kind === 'pen' || ann.kind === 'highlighter' || ann.kind === 'underline') &&
        ann.points &&
        ann.points.length >= 2
      ) {
        const opacity = ann.kind === 'highlighter' ? 0.34 : 0.96;
        for (let i = 1; i < ann.points.length; i++) {
          const p0 = ann.points[i - 1];
          const p1 = ann.points[i];
          page.drawLine({
            start: { x: p0.x * width, y: (1 - p0.y) * height },
            end: { x: p1.x * width, y: (1 - p1.y) * height },
            thickness,
            color,
            opacity,
          });
        }
      } else if (
        ann.kind === 'rect' &&
        typeof ann.x === 'number' &&
        typeof ann.y === 'number' &&
        typeof ann.width === 'number' &&
        typeof ann.height === 'number'
      ) {
        const rw = Math.abs(ann.width) * width;
        const rh = Math.abs(ann.height) * height;
        const left = (ann.width >= 0 ? ann.x : ann.x + ann.width) * width;
        const topNorm = ann.height >= 0 ? ann.y : ann.y + ann.height;
        const bottom = (1 - (topNorm + Math.abs(ann.height))) * height;

        page.drawRectangle({
          x: left,
          y: bottom,
          width: Math.max(2, rw),
          height: Math.max(2, rh),
          borderColor: color,
          borderWidth: thickness,
          color,
          opacity: 0.12,
          borderOpacity: 0.95,
        });
      } else if (
        ann.kind === 'text' &&
        typeof ann.x === 'number' &&
        typeof ann.y === 'number' &&
        ann.text?.trim()
      ) {
        const textVal = ann.text.trim();
        const fontSize = Math.max(9, (ann.fontSize || 20) * scaleFactor);
        const px = Math.max(8, Math.min(width - 24, ann.x * width));
        const pyTop = (1 - ann.y) * height;

        if (isWinAnsiSafe(textVal)) {
          const lines = textVal.split(/\r?\n/);
          const maxLineW = Math.max(
            28,
            ...lines.map((l) => helvetica.widthOfTextAtSize(l || ' ', fontSize))
          );
          const padX = 5 * scaleFactor + 3;
          const padY = 4 * scaleFactor + 2;
          const lineH = fontSize * 1.25;
          const boxW = maxLineW + padX * 2;
          const boxH = lines.length * lineH + padY * 2;

          page.drawRectangle({
            x: px,
            y: Math.max(4, pyTop - boxH),
            width: boxW,
            height: boxH,
            color: rgb(0.06, 0.08, 0.09),
            opacity: 0.85,
            borderColor: color,
            borderWidth: 1,
          });

          lines.forEach((line, idx) => {
            page.drawText(line, {
              x: px + padX,
              y: Math.max(6, pyTop - padY - fontSize - idx * lineH),
              size: fontSize,
              font: helvetica,
              color,
            });
          });
        } else {
          const png = renderUnicodeTextToPngBytes(
            textVal,
            ann.color,
            Math.max(13, Math.round(fontSize * 1.1))
          );
          if (png) {
            const img = await pdfDoc.embedPng(png.bytes);
            const drawW = png.widthPx * 0.72;
            const drawH = png.heightPx * 0.72;
            page.drawImage(img, {
              x: px,
              y: Math.max(4, pyTop - drawH),
              width: drawW,
              height: drawH,
            });
          } else {
            const fallback = textVal.replace(/[^\x20-\x7E\r\n\t]/g, '?');
            page.drawText(fallback, {
              x: px,
              y: Math.max(8, pyTop - fontSize),
              size: fontSize,
              font: helvetica,
              color,
            });
          }
        }
      }
    }
  }

  return pdfDoc.save();
}
