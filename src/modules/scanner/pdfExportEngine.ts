import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import {
  PdfCompressionLevel,
  PdfPageSize,
  ScannerPageRecord,
} from './scannerTypes';
import { loadImage } from './imageProcessing';
import { printPdfBytesSafely } from '../../core/pdfPrintHelper';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export const COMPRESSION_PRESETS: Record<
  PdfCompressionLevel,
  { label: string; desc: string; maxDim: number; quality: number }
> = {
  high: {
    label: 'High Quality',
    desc: 'Crisp prints & archival',
    maxDim: 2200,
    quality: 0.9,
  },
  balanced: {
    label: 'Balanced',
    desc: 'Sharp text, smaller PDF',
    maxDim: 1650,
    quality: 0.72,
  },
  compact: {
    label: 'Compact',
    desc: 'Fast sharing & upload',
    maxDim: 1180,
    quality: 0.5,
  },
};

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const idx = dataUrl.indexOf(',');
  const b64 = idx === -1 ? dataUrl : dataUrl.slice(idx + 1);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function reencodeImage(
  dataUrl: string,
  mime: 'image/jpeg' | 'image/png',
  maxDim: number,
  quality: number
): Promise<{ dataUrl: string; width: number; height: number; bytes: Uint8Array }> {
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas export context unavailable.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  const outUrl =
    mime === 'image/png'
      ? canvas.toDataURL('image/png')
      : canvas.toDataURL('image/jpeg', quality);
  return {
    dataUrl: outUrl,
    width,
    height,
    bytes: dataUrlToUint8Array(outUrl),
  };
}

function getPageTargetDimensions(
  pageSize: PdfPageSize,
  imgW: number,
  imgH: number
): { pageW: number; pageH: number; margin: number } {
  const isLandscape = imgW > imgH * 1.05;
  if (pageSize === 'a4') {
    const short = 595.28;
    const long = 841.89;
    return isLandscape
      ? { pageW: long, pageH: short, margin: 18 }
      : { pageW: short, pageH: long, margin: 18 };
  }
  if (pageSize === 'letter') {
    const short = 612;
    const long = 792;
    return isLandscape
      ? { pageW: long, pageH: short, margin: 18 }
      : { pageW: short, pageH: long, margin: 18 };
  }
  // Original aspect ratio in PDF points (clamped to reasonable 96 DPI scale)
  const scale = 72 / 96;
  return {
    pageW: Math.max(100, imgW * scale),
    pageH: Math.max(100, imgH * scale),
    margin: 0,
  };
}

export async function buildPdfFromPages(
  pages: ScannerPageRecord[],
  options: {
    title: string;
    pageSize: PdfPageSize;
    compression: PdfCompressionLevel;
  }
): Promise<{ pdfBytes: Uint8Array; byteLength: number; pageCount: number }> {
  if (pages.length === 0) {
    throw new Error('Add at least one scanned page before exporting PDF.');
  }
  const preset = COMPRESSION_PRESETS[options.compression];
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(options.title || 'Scanned Document');
  pdfDoc.setCreator('LEARVEXA Smart Document Scanner');
  pdfDoc.setCreationDate(new Date());

  const sorted = [...pages].sort((a, b) => a.orderIndex - b.orderIndex);
  for (const pg of sorted) {
    const encoded = await reencodeImage(
      pg.processedDataUrl,
      'image/jpeg',
      preset.maxDim,
      preset.quality
    );
    const embedded = await pdfDoc.embedJpg(encoded.bytes);
    const { pageW, pageH, margin } = getPageTargetDimensions(
      options.pageSize,
      encoded.width,
      encoded.height
    );
    const pdfPage = pdfDoc.addPage([pageW, pageH]);
    const availW = pageW - margin * 2;
    const availH = pageH - margin * 2;
    const fitScale = Math.min(availW / encoded.width, availH / encoded.height);
    const drawW = encoded.width * fitScale;
    const drawH = encoded.height * fitScale;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    pdfPage.drawImage(embedded, {
      x,
      y,
      width: drawW,
      height: drawH,
    });
  }

  const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
  return {
    pdfBytes,
    byteLength: pdfBytes.byteLength,
    pageCount: sorted.length,
  };
}

export async function exportPageAsImage(
  page: ScannerPageRecord,
  format: 'jpg' | 'png',
  compression: PdfCompressionLevel
): Promise<{ blob: Blob; byteLength: number; extension: string }> {
  const preset = COMPRESSION_PRESETS[compression];
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const encoded = await reencodeImage(
    page.processedDataUrl,
    mime,
    preset.maxDim,
    preset.quality
  );
  const buffer = encoded.bytes.buffer.slice(
    encoded.bytes.byteOffset,
    encoded.bytes.byteOffset + encoded.bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([buffer], { type: mime });
  return {
    blob,
    byteLength: blob.size,
    extension: format,
  };
}

/**
 * Renders every page of a local PDF file into JPEG image data URLs
 * so users can import existing PDFs to merge, reorder, crop, or OCR.
 */
export async function importPdfFileToPageImages(
  file: File,
  maxPages = 20
): Promise<Array<{ dataUrl: string; width: number; height: number }>> {
  const raw = await file.arrayBuffer();
  const copy = new Uint8Array(raw.byteLength);
  copy.set(new Uint8Array(raw));
  const pdf = await pdfjsLib.getDocument({ data: copy }).promise;
  const count = Math.min(pdf.numPages, maxPages);
  const results: Array<{ dataUrl: string; width: number; height: number }> = [];

  for (let i = 1; i <= count; i++) {
    const page = await pdf.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const scale = Math.min(2.2, 1600 / Math.max(baseVp.width, baseVp.height));
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
    results.push({
      dataUrl: canvas.toDataURL('image/jpeg', 0.9),
      width: canvas.width,
      height: canvas.height,
    });
  }
  return results;
}

export function sanitizeFilename(name: string): string {
  return (name || 'learvexa_scan')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 80);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function triggerBytesDownload(
  bytes: Uint8Array,
  filename: string,
  mimeType = 'application/pdf'
): void {
  const ab = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([ab], { type: mimeType });
  triggerBlobDownload(blob, filename);
}

export async function shareBytesFile(
  bytes: Uint8Array,
  filename: string,
  mimeType: string,
  title: string
): Promise<'shared' | 'unsupported' | 'cancelled' | 'error'> {
  try {
    const ab = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const file = new File([ab], filename, { type: mimeType });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({ title, files: [file] });
      return 'shared';
    }
    return 'unsupported';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'error';
  }
}

export async function printScannerPdf(
  pdfBytes: Uint8Array,
  title: string
): Promise<boolean> {
  return printPdfBytesSafely(pdfBytes, title);
}
