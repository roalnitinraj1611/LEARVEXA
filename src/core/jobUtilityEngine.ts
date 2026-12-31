import { PDFDocument, PDFPage, StandardFonts, degrees, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth/mammoth.browser.min.js';
import { ResumeProfile } from './types';
import { printPdfBytesSafely } from './pdfPrintHelper';
import { saveOrShareBlob } from './nativeAndroid';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export const A4_PT = { width: 595.28, height: 841.89 };

export function formatBytesHuman(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function triggerDownloadBytes(
  bytes: Uint8Array | ArrayBuffer,
  fileName: string,
  mimeType: string
): void {
  const src = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  const copy = new Uint8Array(new ArrayBuffer(src.byteLength));
  copy.set(src);
  const blob = new Blob([copy], { type: mimeType });
  void saveOrShareBlob(blob, fileName, { title: fileName, share: true });
}

export async function shareOrPrintPdfBytes(
  bytes: Uint8Array,
  title: string,
  mode: 'share' | 'print'
): Promise<string> {
  const copy = new Uint8Array(bytes);
  const blob = new Blob([copy], { type: 'application/pdf' });
  if (mode === 'share' && typeof navigator !== 'undefined' && navigator.share) {
    const file = new File([blob], `${title.replace(/\s+/g, '_')}.pdf`, {
      type: 'application/pdf',
    });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ title, files: [file] });
        return 'Shared PDF via system share sheet.';
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return 'Share cancelled.';
        }
      }
    }
  }
  if (mode === 'print') {
    const ok = await printPdfBytesSafely(copy, title);
    if (ok) {
      return 'Print dialog opened.';
    }
    triggerDownloadBytes(bytes, `${title.replace(/\s+/g, '_')}.pdf`, 'application/pdf');
    return 'Browser frame blocked direct printing; downloaded PDF locally instead.';
  }
  triggerDownloadBytes(bytes, `${title.replace(/\s+/g, '_')}.pdf`, 'application/pdf');
  return 'System share unavailable in this browser; downloaded PDF locally instead.';
}

export async function loadImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Unsupported or corrupted image file.'));
    };
    img.src = url;
  });
}

export interface ImageTransformOptions {
  targetWidth: number;
  targetHeight: number;
  rotateDegrees: number;
  flipHorizontal?: boolean;
  cropRect?: { xPct: number; yPct: number; wPct: number; hPct: number };
  whiteBackground: boolean;
  outputMime: 'image/jpeg' | 'image/png';
  quality?: number;
  nameDateStrip?: {
    enabled: boolean;
    name: string;
    dateText: string;
  };
}

export async function transformImageFile(
  file: Blob,
  opts: ImageTransformOptions
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(file);

  const crop = opts.cropRect || { xPct: 0, yPct: 0, wPct: 1, hPct: 1 };
  const sx = Math.max(0, Math.round(img.naturalWidth * crop.xPct));
  const sy = Math.max(0, Math.round(img.naturalHeight * crop.yPct));
  const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.round(img.naturalWidth * crop.wPct)));
  const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.round(img.naturalHeight * crop.hPct)));

  // First draw cropped, rotated & flipped into intermediate canvas
  const rad = ((opts.rotateDegrees % 360) * Math.PI) / 180;
  const isRightAngle = Math.abs(Math.round(opts.rotateDegrees) % 180) === 90;
  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = isRightAngle ? sh : sw;
  rotCanvas.height = isRightAngle ? sw : sh;
  const rCtx = rotCanvas.getContext('2d');
  if (!rCtx) throw new Error('Canvas 2D context unavailable.');

  if (opts.whiteBackground) {
    rCtx.fillStyle = '#FFFFFF';
    rCtx.fillRect(0, 0, rotCanvas.width, rotCanvas.height);
  }
  rCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
  rCtx.rotate(rad);
  if (opts.flipHorizontal) {
    rCtx.scale(-1, 1);
  }
  rCtx.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);

  // Resize into final target dimensions
  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, Math.round(opts.targetWidth));
  outCanvas.height = Math.max(1, Math.round(opts.targetHeight));
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) throw new Error('Canvas 2D context unavailable.');

  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';
  if (opts.whiteBackground || opts.outputMime === 'image/jpeg') {
    oCtx.fillStyle = '#FFFFFF';
    oCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  }

  const stripEnabled = Boolean(
    opts.nameDateStrip?.enabled &&
      (opts.nameDateStrip.name.trim() || opts.nameDateStrip.dateText.trim())
  );

  if (stripEnabled && opts.nameDateStrip) {
    const nameStr = opts.nameDateStrip.name.trim().toUpperCase();
    const dateStr = opts.nameDateStrip.dateText.trim();
    const lineCount = (nameStr ? 1 : 0) + (dateStr ? 1 : 0);
    const stripRatio = lineCount === 2 ? 0.18 : 0.11;
    const stripHeight = Math.max(24, Math.round(outCanvas.height * stripRatio));
    const photoHeight = Math.max(10, outCanvas.height - stripHeight);

    oCtx.drawImage(rotCanvas, 0, 0, outCanvas.width, photoHeight);
    oCtx.fillStyle = '#FFFFFF';
    oCtx.fillRect(0, photoHeight, outCanvas.width, stripHeight);
    oCtx.strokeStyle = '#D4D4D8';
    oCtx.lineWidth = 1;
    oCtx.beginPath();
    oCtx.moveTo(0, photoHeight + 0.5);
    oCtx.lineTo(outCanvas.width, photoHeight + 0.5);
    oCtx.stroke();

    const maxTextWidth = Math.max(20, outCanvas.width - 12);
    const fontSize = Math.max(
      9,
      Math.min(Math.round(stripHeight / (lineCount === 2 ? 2.6 : 1.9)), Math.round(outCanvas.width * 0.095))
    );
    oCtx.fillStyle = '#111827';
    oCtx.textAlign = 'center';
    oCtx.textBaseline = 'middle';
    oCtx.font = `700 ${fontSize}px system-ui, -apple-system, BlinkMacSystemFont, sans-serif`;

    if (lineCount === 2) {
      oCtx.fillText(nameStr, outCanvas.width / 2, photoHeight + stripHeight * 0.34, maxTextWidth);
      oCtx.font = `600 ${Math.max(8, fontSize - 1)}px system-ui, -apple-system, BlinkMacSystemFont, sans-serif`;
      oCtx.fillText(dateStr, outCanvas.width / 2, photoHeight + stripHeight * 0.72, maxTextWidth);
    } else {
      oCtx.fillText(
        nameStr || dateStr,
        outCanvas.width / 2,
        photoHeight + stripHeight * 0.52,
        maxTextWidth
      );
    }
  } else {
    oCtx.drawImage(rotCanvas, 0, 0, outCanvas.width, outCanvas.height);
  }

  const blob = await canvasToBlob(outCanvas, opts.outputMime, opts.quality ?? 0.92);
  const dataUrl = outCanvas.toDataURL(opts.outputMime, opts.quality ?? 0.92);
  return { blob, dataUrl, width: outCanvas.width, height: outCanvas.height };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (!b) reject(new Error('Failed to encode output image.'));
        else resolve(b);
      },
      mime,
      quality
    );
  });
}

export interface CompressionOutcome {
  blob: Blob;
  dataUrl: string;
  originalBytes: number;
  compressedBytes: number;
  targetBytes: number;
  meetsTarget: boolean;
  compressionPercent: number;
  qualityUsed: number;
  width: number;
  height: number;
  warning: string | null;
}

export async function compressImageToTargetKb(
  file: Blob,
  targetKb: number,
  options?: { allowDimensionScaleDown?: boolean; whiteBackground?: boolean }
): Promise<CompressionOutcome> {
  const img = await loadImageElement(file);
  const targetBytes = Math.max(1024, Math.round(targetKb * 1024));
  const originalBytes = file.size;

  const attemptAtScale = async (scale: number) => {
    const w = Math.max(16, Math.round(img.naturalWidth * scale));
    const h = Math.max(16, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (options?.whiteBackground ?? true) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);

    // Binary search quality between 0.08 and 0.95
    let low = 0.08;
    let high = 0.95;
    let bestBlob: Blob | null = null;
    let bestQ = 0.08;

    // First try max quality
    const maxBlob = await canvasToBlob(canvas, 'image/jpeg', high);
    if (maxBlob.size <= targetBytes) {
      return { blob: maxBlob, quality: high, canvas, w, h };
    }

    for (let i = 0; i < 8; i++) {
      const mid = (low + high) / 2;
      const probe = await canvasToBlob(canvas, 'image/jpeg', mid);
      if (probe.size <= targetBytes) {
        bestBlob = probe;
        bestQ = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    if (!bestBlob) {
      bestBlob = await canvasToBlob(canvas, 'image/jpeg', 0.08);
      bestQ = 0.08;
    }
    return { blob: bestBlob, quality: bestQ, canvas, w, h };
  };

  let res = await attemptAtScale(1);

  if (res.blob.size > targetBytes && options?.allowDimensionScaleDown) {
    for (const s of [0.85, 0.7, 0.55, 0.4, 0.28]) {
      const next = await attemptAtScale(s);
      res = next;
      if (next.blob.size <= targetBytes) break;
    }
  }

  const meetsTarget = res.blob.size <= targetBytes;
  const compressionPercent = Math.round(
    ((originalBytes - res.blob.size) / Math.max(1, originalBytes)) * 100
  );

  let warning: string | null = null;
  if (!meetsTarget) {
    warning = `Target ${targetKb} KB could not be reached without severe quality degradation (lowest achieved: ${(
      res.blob.size / 1024
    ).toFixed(1)} KB). Try enabling gentle resolution scaling or cropping borders.`;
  } else if (res.quality < 0.22) {
    warning = `Target reached using heavy compression (quality ${Math.round(
      res.quality * 100
    )}%). Inspect preview carefully for text or facial clarity.`;
  }

  const dataUrl = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(res.blob);
  });

  return {
    blob: res.blob,
    dataUrl,
    originalBytes,
    compressedBytes: res.blob.size,
    targetBytes,
    meetsTarget,
    compressionPercent,
    qualityUsed: res.quality,
    width: res.w,
    height: res.h,
    warning,
  };
}

export interface EnhanceSettings {
  brightness: number; // -50 .. +50
  contrast: number; // -50 .. +50
  sharpness: number; // 0 .. 100
  noiseReduction: number; // 0 .. 100
  clarity: number; // 0 .. 100
  colorCorrection: number; // -50 .. +50 (warm/cool natural balance + gentle saturation)
}

export async function enhanceImageFile(
  file: Blob,
  settings: EnhanceSettings
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(file);
  // Safe max preview/processing dimension cap (2400px) so large mobile photos never crash memory
  const maxDim = 2400;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(imgData.data);
  const out = imgData.data;

  // 1. Photometric brightness, contrast, clarity & natural color balance (identity-preserving)
  const brightOffset = settings.brightness * 1.8;
  const contrastFactor = Math.pow((100 + settings.contrast * 1.4) / 100, 2);
  const clarityBoost = settings.clarity / 260;
  const satFactor = 1 + settings.colorCorrection / 160;
  const tempShift = settings.colorCorrection * 0.25;

  for (let i = 0; i < out.length; i += 4) {
    let r = src[i];
    let g = src[i + 1];
    let b = src[i + 2];

    // Brightness + Contrast
    r = (r - 128) * contrastFactor + 128 + brightOffset;
    g = (g - 128) * contrastFactor + 128 + brightOffset;
    b = (b - 128) * contrastFactor + 128 + brightOffset;

    // Gentle S-curve clarity for midtone legibility
    if (clarityBoost > 0) {
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const curve = (lum - 0.5) * clarityBoost * 55;
      r += curve;
      g += curve;
      b += curve;
    }

    // Natural color correction (mild white-balance + saturation)
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    r = gray + (r - gray) * satFactor + tempShift;
    g = gray + (g - gray) * satFactor;
    b = gray + (b - gray) * satFactor - tempShift;

    out[i] = Math.min(255, Math.max(0, r));
    out[i + 1] = Math.min(255, Math.max(0, g));
    out[i + 2] = Math.min(255, Math.max(0, b));
  }

  // 2. Spatial Noise Reduction (edge-preserving 3x3 bilateral-style blend)
  if (settings.noiseReduction > 0) {
    const strength = settings.noiseReduction / 100;
    const base = new Uint8ClampedArray(out);
    const threshold = 28;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        let sumR = 0, sumG = 0, sumB = 0, wSum = 0;
        const cR = base[idx], cG = base[idx + 1], cB = base[idx + 2];
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nIdx = ((y + dy) * w + (x + dx)) * 4;
            const diff =
              Math.abs(base[nIdx] - cR) +
              Math.abs(base[nIdx + 1] - cG) +
              Math.abs(base[nIdx + 2] - cB);
            const wt = diff < threshold * 3 ? 1 : 0.12;
            sumR += base[nIdx] * wt;
            sumG += base[nIdx + 1] * wt;
            sumB += base[nIdx + 2] * wt;
            wSum += wt;
          }
        }
        out[idx] = cR * (1 - strength * 0.7) + (sumR / wSum) * (strength * 0.7);
        out[idx + 1] = cG * (1 - strength * 0.7) + (sumG / wSum) * (strength * 0.7);
        out[idx + 2] = cB * (1 - strength * 0.7) + (sumB / wSum) * (strength * 0.7);
      }
    }
  }

  // 3. Unsharp-Mask Sharpness (3x3 Laplacian high-pass detail)
  if (settings.sharpness > 0) {
    const amount = (settings.sharpness / 100) * 1.1;
    const base = new Uint8ClampedArray(out);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          const center = base[idx + c];
          const neighbors =
            (base[((y - 1) * w + x) * 4 + c] +
              base[((y + 1) * w + x) * 4 + c] +
              base[(y * w + (x - 1)) * 4 + c] +
              base[(y * w + (x + 1)) * 4 + c]) *
            0.25;
          const sharpened = center + (center - neighbors) * amount;
          out[idx + c] = Math.min(255, Math.max(0, sharpened));
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.94);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  return { blob, dataUrl, width: w, height: h };
}

// =========================================================================
// A4 SHEET / TWO PHOTOS TO ONE A4 PAGE + IMAGE TO PDF
// =========================================================================

export interface A4SheetConfig {
  orientation: 'portrait' | 'landscape';
  arrangement: 'vertical' | 'horizontal';
  marginMm: number;
  spacingMm: number;
  imageScalePct: number; // 40..100
}

export async function renderA4SheetCanvas(
  files: Blob[],
  config: A4SheetConfig
): Promise<HTMLCanvasElement> {
  if (files.length === 0) throw new Error('Select at least one image.');
  // 150 DPI A4 canvas: 1240 x 1754 px (portrait) or 1754 x 1240 px (landscape)
  const pageW = config.orientation === 'portrait' ? 1240 : 1754;
  const pageH = config.orientation === 'portrait' ? 1754 : 1240;
  const pxPerMm = pageW / (config.orientation === 'portrait' ? 210 : 297);

  const canvas = document.createElement('canvas');
  canvas.width = pageW;
  canvas.height = pageH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, pageW, pageH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const marginPx = Math.max(0, config.marginMm * pxPerMm);
  const gapPx = Math.max(0, config.spacingMm * pxPerMm);
  const usableW = Math.max(100, pageW - marginPx * 2);
  const usableH = Math.max(100, pageH - marginPx * 2);

  const imgs = await Promise.all(files.map(loadImageElement));
  const n = imgs.length;

  const scaleFrac = Math.min(1, Math.max(0.25, config.imageScalePct / 100));

  for (let i = 0; i < n; i++) {
    const img = imgs[i];
    let slotX = marginPx;
    let slotY = marginPx;
    let slotW = usableW;
    let slotH = usableH;

    if (config.arrangement === 'vertical') {
      slotH = (usableH - gapPx * (n - 1)) / n;
      slotY = marginPx + i * (slotH + gapPx);
    } else {
      slotW = (usableW - gapPx * (n - 1)) / n;
      slotX = marginPx + i * (slotW + gapPx);
    }

    const maxDrawW = slotW * scaleFrac;
    const maxDrawH = slotH * scaleFrac;
    const fitRatio = Math.min(
      maxDrawW / img.naturalWidth,
      maxDrawH / img.naturalHeight
    );
    const drawW = img.naturalWidth * fitRatio;
    const drawH = img.naturalHeight * fitRatio;
    const dx = slotX + (slotW - drawW) / 2;
    const dy = slotY + (slotH - drawH) / 2;

    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  return canvas;
}

export async function exportA4SheetOutput(
  files: Blob[],
  config: A4SheetConfig,
  format: 'pdf' | 'jpg' | 'png'
): Promise<Uint8Array> {
  const canvas = await renderA4SheetCanvas(files, config);
  if (format === 'jpg' || format === 'png') {
    const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const blob = await canvasToBlob(canvas, mime, 0.95);
    return new Uint8Array(await blob.arrayBuffer());
  }

  const pdfDoc = await PDFDocument.create();
  const pageW = config.orientation === 'portrait' ? A4_PT.width : A4_PT.height;
  const pageH = config.orientation === 'portrait' ? A4_PT.height : A4_PT.width;
  const page = pdfDoc.addPage([pageW, pageH]);
  const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.95);
  const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
  const embedded = await pdfDoc.embedJpg(jpgBytes);
  page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
  return await pdfDoc.save();
}

export async function imagesToMultiPagePdf(
  files: Blob[],
  opts: {
    orientation: 'portrait' | 'landscape';
    marginPt: number;
    fitMode: 'contain' | 'cover' | 'original';
  }
): Promise<Uint8Array> {
  if (files.length === 0) throw new Error('Select at least one image.');
  const pdfDoc = await PDFDocument.create();
  const pageW = opts.orientation === 'portrait' ? A4_PT.width : A4_PT.height;
  const pageH = opts.orientation === 'portrait' ? A4_PT.height : A4_PT.width;
  const maxW = Math.max(50, pageW - opts.marginPt * 2);
  const maxH = Math.max(50, pageH - opts.marginPt * 2);

  for (const file of files) {
    // Normalize orientation/format safely via high-quality canvas JPEG/PNG
    const img = await loadImageElement(file);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.93);
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    const embedded = await pdfDoc.embedJpg(jpgBytes);

    const page = pdfDoc.addPage([pageW, pageH]);
    let drawW = embedded.width;
    let drawH = embedded.height;

    if (opts.fitMode === 'contain') {
      const ratio = Math.min(maxW / embedded.width, maxH / embedded.height);
      drawW = embedded.width * ratio;
      drawH = embedded.height * ratio;
    } else if (opts.fitMode === 'cover') {
      const ratio = Math.max(maxW / embedded.width, maxH / embedded.height);
      drawW = embedded.width * ratio;
      drawH = embedded.height * ratio;
    } else {
      const ratio = Math.min(1, maxW / embedded.width, maxH / embedded.height);
      drawW = embedded.width * ratio;
      drawH = embedded.height * ratio;
    }

    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;
    page.drawImage(embedded, { x, y, width: drawW, height: drawH });
  }

  return await pdfDoc.save();
}

// =========================================================================
// RESUME BUILDER -> A4 PDF EXPORT (5 TEMPLATES)
// =========================================================================

export async function buildResumeA4Pdf(profile: ResumeProfile): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const margin = 44;
  const contentWidth = A4_PT.width - margin * 2;
  let page = pdfDoc.addPage([A4_PT.width, A4_PT.height]);
  let cursorY = A4_PT.height - margin;

  const palette =
    profile.templateId === 'modern_professional'
      ? { accent: rgb(0.06, 0.45, 0.38), heading: rgb(0.08, 0.1, 0.12), muted: rgb(0.38, 0.42, 0.46) }
      : profile.templateId === 'government_job'
      ? { accent: rgb(0.1, 0.22, 0.45), heading: rgb(0.05, 0.05, 0.08), muted: rgb(0.35, 0.35, 0.4) }
      : { accent: rgb(0.15, 0.18, 0.22), heading: rgb(0.08, 0.09, 0.1), muted: rgb(0.4, 0.42, 0.45) };

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < margin) {
      page = pdfDoc.addPage([A4_PT.width, A4_PT.height]);
      cursorY = A4_PT.height - margin;
    }
  };

  const wrapLines = (text: string, size: number, bold = false, maxW = contentWidth): string[] => {
    const f = bold ? fontBold : fontRegular;
    const words = text.replace(/\r/g, '').split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (f.widthOfTextAtSize(candidate, size) <= maxW) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
    return lines;
  };

  const drawTextLines = (
    text: string,
    size: number,
    options?: { bold?: boolean; color?: ReturnType<typeof rgb>; indent?: number; lineGap?: number }
  ) => {
    const bold = options?.bold ?? false;
    const indent = options?.indent ?? 0;
    const lineGap = options?.lineGap ?? size + 4;
    const f = bold ? fontBold : fontRegular;
    const color = options?.color ?? rgb(0.12, 0.14, 0.16);
    const paragraphs = text.split('\n');
    for (const p of paragraphs) {
      const lines = wrapLines(p, size, bold, contentWidth - indent);
      if (lines.length === 0) {
        cursorY -= lineGap * 0.5;
        continue;
      }
      for (const line of lines) {
        ensureSpace(lineGap);
        page.drawText(line, { x: margin + indent, y: cursorY - size, size, font: f, color });
        cursorY -= lineGap;
      }
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(28);
    cursorY -= 8;
    const label =
      profile.templateId === 'government_job' ? title.toUpperCase() : title;
    page.drawText(label, {
      x: margin,
      y: cursorY - 11,
      size: 11,
      font: fontBold,
      color: palette.accent,
    });
    cursorY -= 16;
    page.drawLine({
      start: { x: margin, y: cursorY },
      end: { x: A4_PT.width - margin, y: cursorY },
      thickness: profile.templateId === 'modern_professional' ? 1.4 : 0.75,
      color: palette.accent,
    });
    cursorY -= 8;
  };

  // Header (never invent blank fields)
  if (profile.fullName.trim()) {
    drawTextLines(profile.fullName.trim(), 20, { bold: true, color: palette.heading, lineGap: 24 });
  }
  const contactParts = [profile.mobile.trim(), profile.email.trim(), profile.address.trim()].filter(Boolean);
  if (contactParts.length > 0) {
    drawTextLines(contactParts.join('  |  '), 9.5, { color: palette.muted, lineGap: 14 });
  }
  cursorY -= 6;
  page.drawLine({
    start: { x: margin, y: cursorY },
    end: { x: A4_PT.width - margin, y: cursorY },
    thickness: 1.5,
    color: palette.accent,
  });
  cursorY -= 8;

  if (profile.careerObjective.trim()) {
    drawSectionHeading('Career Objective');
    drawTextLines(profile.careerObjective.trim(), 10, { lineGap: 14 });
  }

  const orderedSections =
    profile.templateId === 'experienced'
      ? ['experience', 'education', 'skills', 'achievements', 'languages']
      : ['education', 'experience', 'skills', 'achievements', 'languages'];

  for (const sec of orderedSections) {
    if (sec === 'education') {
      const validEdu = profile.education.filter(
        (e) => e.level.trim() || e.boardOrUniversity.trim() || e.passingYear.trim() || e.percentageOrCgpa.trim()
      );
      if (validEdu.length > 0) {
        drawSectionHeading('Educational Qualifications');
        for (const edu of validEdu) {
          const head = [edu.level.trim(), edu.boardOrUniversity.trim()].filter(Boolean).join(' — ');
          const meta = [
            edu.passingYear.trim() ? `Year: ${edu.passingYear.trim()}` : '',
            edu.percentageOrCgpa.trim() ? `Score: ${edu.percentageOrCgpa.trim()}` : '',
            edu.gradeOrDivision.trim() ? `Grade: ${edu.gradeOrDivision.trim()}` : '',
          ]
            .filter(Boolean)
            .join('  |  ');
          if (head) drawTextLines(`• ${head}`, 10, { bold: true, lineGap: 14 });
          if (meta) drawTextLines(meta, 9.5, { indent: 12, color: palette.muted, lineGap: 13 });
        }
      }
    }

    if (sec === 'experience') {
      const validWork = profile.workExperience.filter(
        (w) => w.role.trim() || w.organization.trim() || w.summary.trim()
      );
      if (validWork.length > 0) {
        drawSectionHeading('Work Experience');
        for (const w of validWork) {
          const title = [w.role.trim(), w.organization.trim(), w.duration.trim()].filter(Boolean).join(' · ');
          if (title) drawTextLines(`• ${title}`, 10, { bold: true, lineGap: 14 });
          if (w.summary.trim()) drawTextLines(w.summary.trim(), 9.5, { indent: 12, lineGap: 13 });
        }
      }
    }

    if (sec === 'skills') {
      const skills = profile.computerSkills.map((s) => s.trim()).filter(Boolean);
      const certs = profile.certifications.map((c) => c.trim()).filter(Boolean);
      if (skills.length > 0 || certs.length > 0) {
        drawSectionHeading('Computer Skills & Certifications');
        if (skills.length > 0) {
          drawTextLines(`Skills: ${skills.join(', ')}`, 10, { lineGap: 14 });
        }
        for (const cert of certs) {
          drawTextLines(`• ${cert}`, 9.5, { indent: 8, lineGap: 13 });
        }
      }
    }

    if (sec === 'achievements') {
      const ach = profile.achievements.map((a) => a.trim()).filter(Boolean);
      if (ach.length > 0) {
        drawSectionHeading('Achievements');
        for (const a of ach) {
          drawTextLines(`• ${a}`, 9.5, { indent: 8, lineGap: 13 });
        }
      }
    }

    if (sec === 'languages') {
      const langs = profile.languages.map((l) => l.trim()).filter(Boolean);
      if (langs.length > 0) {
        drawSectionHeading('Languages Known');
        drawTextLines(langs.join(', '), 10, { lineGap: 14 });
      }
    }
  }

  if (profile.declarationText.trim() || profile.signatureName.trim()) {
    drawSectionHeading('Declaration');
    if (profile.declarationText.trim()) {
      drawTextLines(profile.declarationText.trim(), 9.5, { lineGap: 13 });
    }
    ensureSpace(36);
    cursorY -= 12;
    const footerLeft = [
      profile.place.trim() ? `Place: ${profile.place.trim()}` : '',
      profile.date.trim() ? `Date: ${profile.date.trim()}` : '',
    ]
      .filter(Boolean)
      .join('   ');
    if (footerLeft) {
      page.drawText(footerLeft, { x: margin, y: cursorY, size: 9.5, font: fontRegular, color: palette.muted });
    }
    if (profile.signatureName.trim()) {
      const sigText = `(${profile.signatureName.trim()})`;
      const sigW = fontBold.widthOfTextAtSize(sigText, 10);
      page.drawText(sigText, {
        x: A4_PT.width - margin - sigW,
        y: cursorY,
        size: 10,
        font: fontBold,
        color: palette.heading,
      });
    }
  }

  return await pdfDoc.save();
}

// =========================================================================
// DOCX TO A4 PDF CONVERTER (mammoth + DOMParser + pdf-lib)
// =========================================================================

export interface DocxConversionResult {
  pdfBytes: Uint8Array;
  htmlPreview: string;
  warnings: string[];
  pageCount: number;
}

export async function convertDocxToA4Pdf(
  fileName: string,
  buffer: ArrayBuffer
): Promise<DocxConversionResult> {
  const bytes = new Uint8Array(buffer.slice(0, 8));
  const isZipDocx = bytes[0] === 0x50 && bytes[1] === 0x4b; // PK
  const isLegacyBinaryDoc =
    bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;

  if (isLegacyBinaryDoc) {
    throw new Error(
      `"${fileName}" is a legacy binary .doc (Word 97–2003) file. Offline conversion without an external server requires OOXML .docx format. Please open it in Word/Docs, Save As .docx, and convert again.`
    );
  }
  if (!isZipDocx) {
    throw new Error(
      `"${fileName}" does not contain a valid .docx OOXML archive header.`
    );
  }

  const result = await mammoth.convertToHtml(
    { arrayBuffer: buffer },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const b64 = await image.read('base64');
        return { src: `data:${image.contentType};base64,${b64}` };
      }),
    }
  );

  const warnings: string[] = result.messages
    .map((m) => m.message)
    .filter(Boolean);

  const parser = new DOMParser();
  const doc = parser.parseFromString(result.value, 'text/html');

  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const margin = 46;
  const maxW = A4_PT.width - margin * 2;
  let page = pdfDoc.addPage([A4_PT.width, A4_PT.height]);
  let cursorY = A4_PT.height - margin;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < margin) {
      page = pdfDoc.addPage([A4_PT.width, A4_PT.height]);
      cursorY = A4_PT.height - margin;
    }
  };

  const drawWrapped = (text: string, size: number, bold = false, indent = 0) => {
    const f = bold ? fontBold : fontRegular;
    const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    if (words.length === 0) return;
    let line = '';
    const lineH = size + 5;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (f.widthOfTextAtSize(test, size) <= maxW - indent) {
        line = test;
      } else {
        ensureSpace(lineH);
        page.drawText(line, { x: margin + indent, y: cursorY - size, size, font: f, color: rgb(0.1, 0.12, 0.14) });
        cursorY -= lineH;
        line = word;
      }
    }
    if (line) {
      ensureSpace(lineH);
      page.drawText(line, { x: margin + indent, y: cursorY - size, size, font: f, color: rgb(0.1, 0.12, 0.14) });
      cursorY -= lineH;
    }
  };

  const renderElement = async (el: Element): Promise<void> => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      const size = tag === 'h1' ? 16 : tag === 'h2' ? 13.5 : 11.5;
      cursorY -= 6;
      drawWrapped(el.textContent || '', size, true);
      cursorY -= 4;
      return;
    }
    if (tag === 'p') {
      const imgs = el.querySelectorAll('img');
      if (el.textContent?.trim()) {
        const hasStrong = el.querySelector('strong,b') !== null && el.textContent === el.querySelector('strong,b')?.textContent;
        drawWrapped(el.textContent, 10.5, hasStrong);
        cursorY -= 4;
      }
      for (const imgEl of Array.from(imgs)) {
        await embedDataUrlImage(imgEl.getAttribute('src'));
      }
      return;
    }
    if (tag === 'ul' || tag === 'ol') {
      let idx = 1;
      for (const li of Array.from(el.children)) {
        const prefix = tag === 'ol' ? `${idx++}. ` : '• ';
        drawWrapped(`${prefix}${li.textContent || ''}`, 10.5, false, 12);
      }
      cursorY -= 4;
      return;
    }
    if (tag === 'table') {
      const rows = Array.from(el.querySelectorAll('tr'));
      for (const tr of rows) {
        const cells = Array.from(tr.querySelectorAll('th,td'));
        if (cells.length === 0) continue;
        const colW = maxW / cells.length;
        const rowLines = cells.map((c) => {
          const text = (c.textContent || '').replace(/\s+/g, ' ').trim();
          return text;
        });
        const rowH = 22;
        ensureSpace(rowH);
        const topY = cursorY;
        const isHeader = tr.querySelector('th') !== null;
        for (let cIdx = 0; cIdx < cells.length; cIdx++) {
          const x = margin + cIdx * colW;
          page.drawRectangle({
            x,
            y: topY - rowH,
            width: colW,
            height: rowH,
            borderWidth: 0.6,
            borderColor: rgb(0.65, 0.68, 0.72),
            color: isHeader ? rgb(0.94, 0.96, 0.98) : undefined,
          });
          const f = isHeader ? fontBold : fontRegular;
          let txt = rowLines[cIdx];
          while (txt.length > 1 && f.widthOfTextAtSize(txt, 9) > colW - 8) {
            txt = txt.slice(0, -1);
          }
          page.drawText(txt, {
            x: x + 4,
            y: topY - 14,
            size: 9,
            font: f,
            color: rgb(0.1, 0.12, 0.14),
          });
        }
        cursorY -= rowH;
      }
      cursorY -= 6;
      return;
    }
    if (tag === 'img') {
      await embedDataUrlImage(el.getAttribute('src'));
      return;
    }
    for (const child of Array.from(el.children)) {
      await renderElement(child);
    }
  };

  const embedDataUrlImage = async (src: string | null) => {
    if (!src || !src.startsWith('data:image/')) return;
    try {
      const resp = await fetch(src);
      const imgBlob = await resp.blob();
      const imgEl = await loadImageElement(imgBlob);
      const canvas = document.createElement('canvas');
      canvas.width = imgEl.naturalWidth;
      canvas.height = imgEl.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(imgEl, 0, 0);
      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
      const embedded = await pdfDoc.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
      const scale = Math.min(1, maxW / embedded.width, 280 / embedded.height);
      const dw = embedded.width * scale;
      const dh = embedded.height * scale;
      ensureSpace(dh + 10);
      page.drawImage(embedded, { x: margin, y: cursorY - dh, width: dw, height: dh });
      cursorY -= dh + 8;
    } catch {
      warnings.push('One embedded image could not be rasterized into PDF.');
    }
  };

  for (const child of Array.from(doc.body.children)) {
    await renderElement(child);
  }

  const pdfBytes = await pdfDoc.save();
  return {
    pdfBytes,
    htmlPreview: result.value,
    warnings,
    pageCount: pdfDoc.getPageCount(),
  };
}

// =========================================================================
// PDF UTILITY TOOLS (Merge, Split, Extract, Reorder, Rotate, Compress, PDF->Images)
// =========================================================================

export async function mergePdfBuffers(buffers: ArrayBuffer[]): Promise<Uint8Array> {
  if (buffers.length < 2) throw new Error('Select at least 2 PDF files to merge.');
  const merged = await PDFDocument.create();
  for (const buf of buffers) {
    const doc = await PDFDocument.load(buf);
    const copied = await merged.copyPages(doc, doc.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  return await merged.save();
}

export function parsePageSelection(spec: string, totalPages: number): number[] {
  const result: number[] = [];
  const parts = spec
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-').map((x) => x.trim());
      const a = Number(aStr);
      const b = Number(bStr);
      if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b > totalPages || a > b) {
        throw new Error(`Invalid page range "${part}" (valid: 1-${totalPages}).`);
      }
      for (let p = a; p <= b; p++) result.push(p);
    } else {
      const n = Number(part);
      if (!Number.isInteger(n) || n < 1 || n > totalPages) {
        throw new Error(`Invalid page number "${part}" (valid: 1-${totalPages}).`);
      }
      result.push(n);
    }
  }
  if (result.length === 0) throw new Error('Enter at least one page number.');
  return result;
}

export async function extractOrReorderPdfPages(
  buffer: ArrayBuffer,
  oneBasedOrder: number[]
): Promise<Uint8Array> {
  const src = await PDFDocument.load(buffer);
  const out = await PDFDocument.create();
  const indices = oneBasedOrder.map((p) => p - 1);
  const copied = await out.copyPages(src, indices);
  copied.forEach((p) => out.addPage(p));
  return await out.save();
}

export async function splitPdfIntoIndividualPages(
  buffer: ArrayBuffer
): Promise<Array<{ pageNumber: number; bytes: Uint8Array }>> {
  const src = await PDFDocument.load(buffer);
  const total = src.getPageCount();
  const outputs: Array<{ pageNumber: number; bytes: Uint8Array }> = [];
  for (let i = 0; i < total; i++) {
    const single = await PDFDocument.create();
    const [copied] = await single.copyPages(src, [i]);
    single.addPage(copied);
    outputs.push({ pageNumber: i + 1, bytes: await single.save() });
  }
  return outputs;
}

export async function rotatePdfPages(
  buffer: ArrayBuffer,
  angleDelta: 90 | 180 | 270,
  oneBasedPages?: number[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buffer);
  const pages = doc.getPages();
  const targetSet = oneBasedPages ? new Set(oneBasedPages) : null;
  pages.forEach((p: PDFPage, idx: number) => {
    if (!targetSet || targetSet.has(idx + 1)) {
      const current = p.getRotation().angle;
      p.setRotation(degrees((current + angleDelta) % 360));
    }
  });
  return await doc.save();
}

export async function deletePdfPages(
  buffer: ArrayBuffer,
  oneBasedPagesToDelete: number[]
): Promise<Uint8Array> {
  const src = await PDFDocument.load(buffer);
  const total = src.getPageCount();
  const removeSet = new Set(oneBasedPagesToDelete);
  const keepIndices: number[] = [];
  for (let i = 0; i < total; i++) {
    if (!removeSet.has(i + 1)) keepIndices.push(i);
  }
  if (keepIndices.length === 0) {
    throw new Error('Cannot delete all pages — at least 1 page must remain.');
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, keepIndices);
  copied.forEach((p) => out.addPage(p));
  return await out.save();
}

export async function addPdfWatermark(
  buffer: ArrayBuffer,
  watermarkText: string,
  opacity: number = 0.22
): Promise<Uint8Array> {
  const cleanText = watermarkText.trim();
  if (!cleanText) throw new Error('Enter watermark text first.');
  if (!/^[\x20-\x7E]+$/.test(cleanText)) {
    throw new Error('Watermark supports English letters, numbers, and basic symbols.');
  }
  const doc = await PDFDocument.load(buffer);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const safeOpacity = Math.max(0.05, Math.min(0.65, opacity));
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const baseSize = Math.min(width, height) * 0.095;
    const textWidth = font.widthOfTextAtSize(cleanText, baseSize);
    const maxSpan = Math.min(width, height) * 0.85;
    const fontSize =
      textWidth > maxSpan ? Math.max(16, (baseSize * maxSpan) / textWidth) : baseSize;
    const finalWidth = font.widthOfTextAtSize(cleanText, fontSize);
    page.drawText(cleanText, {
      x: width / 2 - finalWidth * 0.35,
      y: height / 2 - finalWidth * 0.25,
      size: fontSize,
      font,
      color: rgb(0.35, 0.38, 0.42),
      opacity: safeOpacity,
      rotate: degrees(38),
    });
  }
  return await doc.save();
}

export async function addPdfPageNumbers(
  buffer: ArrayBuffer,
  position: 'bottom-center' | 'bottom-right' | 'top-right' = 'bottom-right'
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buffer);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();
    const label = `${idx + 1} / ${total}`;
    const size = 9.5;
    const labelW = font.widthOfTextAtSize(label, size);
    const margin = 24;
    const x =
      position === 'bottom-center'
        ? (width - labelW) / 2
        : Math.max(margin, width - labelW - margin);
    const y = position === 'top-right' ? Math.max(18, height - margin) : 18;
    page.drawText(label, {
      x,
      y,
      size,
      font,
      color: rgb(0.28, 0.32, 0.38),
    });
  });
  return await doc.save();
}

export async function compressPdfBuffer(
  buffer: ArrayBuffer,
  mode: 'lossless' | 'raster_medium' | 'raster_compact'
): Promise<{
  bytes: Uint8Array;
  originalBytes: number;
  compressedBytes: number;
  note: string;
}> {
  const originalBytes = buffer.byteLength;
  if (mode === 'lossless') {
    const doc = await PDFDocument.load(buffer);
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    const saved = await doc.save({ useObjectStreams: true });
    const note =
      saved.byteLength < originalBytes
        ? 'Lossless stream compression reduced file size while keeping vector text intact.'
        : 'PDF streams are already compressed; switch to Raster Recompression if smaller KB size is needed for scanned pages.';
    return {
      bytes: saved,
      originalBytes,
      compressedBytes: saved.byteLength,
      note,
    };
  }

  // Raster recompression via pdfjs-dist -> JPEG -> pdf-lib
  const scale = mode === 'raster_medium' ? 1.35 : 0.95;
  const quality = mode === 'raster_medium' ? 0.72 : 0.48;
  const pdf = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
  const outDoc = await PDFDocument.create();

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const origViewport = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
    const embedded = await outDoc.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
    const outPage = outDoc.addPage([origViewport.width, origViewport.height]);
    outPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: origViewport.width,
      height: origViewport.height,
    });
  }

  const saved = await outDoc.save({ useObjectStreams: true });
  return {
    bytes: saved,
    originalBytes,
    compressedBytes: saved.byteLength,
    note: `Rasterized & recompressed ${pdf.numPages} page(s) at ${Math.round(
      quality * 100
    )}% JPEG quality.`,
  };
}

export async function convertPdfPagesToImages(
  buffer: ArrayBuffer,
  format: 'png' | 'jpg',
  scale = 1.8
): Promise<Array<{ pageNumber: number; blob: Blob; dataUrl: string }>> {
  const pdf = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const results: Array<{ pageNumber: number; blob: Blob; dataUrl: string }> = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const blob = await canvasToBlob(canvas, mime, 0.94);
    const dataUrl = canvas.toDataURL(mime, 0.94);
    results.push({ pageNumber: p, blob, dataUrl });
  }
  return results;
}
