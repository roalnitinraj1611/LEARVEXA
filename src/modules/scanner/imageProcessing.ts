import {
  DEFAULT_PAGE_ADJUSTMENTS,
  FULL_FRAME_QUAD,
  ScannerCorner,
  ScannerPageAdjustments,
  ScannerPageRecord,
  ScannerQuad,
} from './scannerTypes';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(',');
  if (idx === -1) return 0;
  const b64Len = dataUrl.length - idx - 1;
  return Math.max(0, Math.floor((b64Len * 3) / 4));
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

export async function fileToNormalizedDataUrl(
  file: File,
  maxDimension = 2400,
  jpegQuality = 0.92
): Promise<{ dataUrl: string; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
    return { dataUrl, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function generateThumbnail(
  dataUrl: string,
  maxWidth = 280
): Promise<string> {
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, maxWidth / Math.max(1, img.naturalWidth));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.72);
}

/**
 * Pure TypeScript document boundary detector.
 * Uses luminance + Sobel edge energy + bright-paper region heuristics on a downscaled canvas
 * to find the 4 extreme corners of the likely document sheet.
 * Always returns ordered [TL, TR, BR, BL] normalized coordinates and honest confidence.
 */
export async function detectDocumentBounds(dataUrl: string): Promise<{
  corners: ScannerQuad;
  autoDetected: boolean;
  confidence: number;
}> {
  const img = await loadImage(dataUrl);
  const maxDim = 320;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(32, Math.round(img.naturalWidth * scale));
  const h = Math.max(32, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      corners: defaultInsetQuad(),
      autoDetected: false,
      confidence: 0,
    };
  }
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const pixels = imgData.data;

  // Step 1: Grayscale luminance
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    gray[i] = 0.299 * pixels[o] + 0.587 * pixels[o + 1] + 0.114 * pixels[o + 2];
  }

  // Step 2: Light 3x3 box blur to suppress sensor noise
  const blurred = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const row = (y + dy) * w;
        sum += gray[row + x - 1] + gray[row + x] + gray[row + x + 1];
      }
      blurred[y * w + x] = sum / 9;
    }
  }

  // Step 3: Sobel gradient magnitude
  const grad = new Float32Array(w * h);
  let sumGrad = 0;
  let maxGrad = 0;
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = y * w + x;
      const gx =
        -blurred[idx - w - 1] +
        blurred[idx - w + 1] -
        2 * blurred[idx - 1] +
        2 * blurred[idx + 1] -
        blurred[idx + w - 1] +
        blurred[idx + w + 1];
      const gy =
        -blurred[idx - w - 1] -
        2 * blurred[idx - w] -
        blurred[idx - w + 1] +
        blurred[idx + w - 1] +
        2 * blurred[idx + w] +
        blurred[idx + w + 1];
      const mag = Math.hypot(gx, gy);
      grad[idx] = mag;
      sumGrad += mag;
      if (mag > maxGrad) maxGrad = mag;
    }
  }

  const meanGrad = sumGrad / Math.max(1, (w - 4) * (h - 4));
  const edgeThreshold = Math.max(42, Math.min(maxGrad * 0.42, meanGrad * 2.5));

  // Step 4: Try bright-page vs background segmentation first (best for paper on desk)
  const borderSamples: number[] = [];
  for (let x = 0; x < w; x += 2) {
    borderSamples.push(blurred[2 * w + x]);
    borderSamples.push(blurred[(h - 3) * w + x]);
  }
  for (let y = 0; y < h; y += 2) {
    borderSamples.push(blurred[y * w + 2]);
    borderSamples.push(blurred[y * w + (w - 3)]);
  }
  borderSamples.sort((a, b) => a - b);
  const borderMedian = borderSamples[Math.floor(borderSamples.length * 0.5)] || 0;

  let centerSum = 0;
  let centerCount = 0;
  for (let y = Math.floor(h * 0.3); y < Math.floor(h * 0.7); y += 2) {
    for (let x = Math.floor(w * 0.3); x < Math.floor(w * 0.7); x += 2) {
      centerSum += blurred[y * w + x];
      centerCount++;
    }
  }
  const centerMean = centerSum / Math.max(1, centerCount);
  const contrastDelta = centerMean - borderMedian;

  // Build candidate points belonging to the document boundary
  const candidates: Array<{ x: number; y: number }> = [];

  if (contrastDelta > 28) {
    // Paper is noticeably brighter than the surrounding surface
    const lumThresh = borderMedian + contrastDelta * 0.45;
    for (let y = 2; y < h - 2; y += 2) {
      let rowStart = -1;
      let rowEnd = -1;
      for (let x = 2; x < w - 2; x++) {
        if (blurred[y * w + x] >= lumThresh) {
          if (rowStart === -1) rowStart = x;
          rowEnd = x;
        }
      }
      if (rowStart !== -1 && rowEnd - rowStart > w * 0.16) {
        candidates.push({ x: rowStart, y }, { x: rowEnd, y });
      }
    }
  }

  // Fallback / reinforce with strong Sobel edge pixels when bright-paper delta is weak
  if (candidates.length < 40) {
    candidates.length = 0;
    for (let y = 3; y < h - 3; y += 2) {
      let left = -1;
      let right = -1;
      for (let x = 3; x < w - 3; x++) {
        if (grad[y * w + x] >= edgeThreshold) {
          if (left === -1) left = x;
          right = x;
        }
      }
      if (left !== -1 && right - left > w * 0.2) {
        candidates.push({ x: left, y }, { x: right, y });
      }
    }
  }

  if (candidates.length < 24) {
    return {
      corners: defaultInsetQuad(),
      autoDetected: false,
      confidence: 0.2,
    };
  }

  // Find extremal corners using (x+y) and (x-y) projections with gentle percentile trimming
  const sumSorted = [...candidates].sort((a, b) => a.x + a.y - (b.x + b.y));
  const diffSorted = [...candidates].sort((a, b) => a.x - a.y - (b.x - b.y));
  const pickIdx = Math.min(sumSorted.length - 1, Math.max(0, Math.floor(sumSorted.length * 0.012)));

  const tl = sumSorted[pickIdx];
  const br = sumSorted[sumSorted.length - 1 - pickIdx];
  const tr = diffSorted[diffSorted.length - 1 - pickIdx];
  const bl = diffSorted[pickIdx];

  const quad: ScannerQuad = [
    clampCorner({ x: tl.x / w, y: tl.y / h }),
    clampCorner({ x: tr.x / w, y: tr.y / h }),
    clampCorner({ x: br.x / w, y: br.y / h }),
    clampCorner({ x: bl.x / w, y: bl.y / h }),
  ];

  const area = quadArea(quad);
  // Sanity checks: must cover meaningful area (14%..96%) and be convex & ordered
  if (area < 0.14 || area > 0.96 || !isValidConvexQuad(quad)) {
    return {
      corners: area > 0.96 ? FULL_FRAME_QUAD : defaultInsetQuad(),
      autoDetected: false,
      confidence: 0.25,
    };
  }

  const confidence = Math.min(
    0.96,
    Math.max(0.5, contrastDelta > 28 ? 0.68 + Math.min(0.28, contrastDelta / 220) : 0.56)
  );

  return {
    corners: quad,
    autoDetected: true,
    confidence,
  };
}

export function defaultInsetQuad(): ScannerQuad {
  return [
    { x: 0.05, y: 0.05 },
    { x: 0.95, y: 0.05 },
    { x: 0.95, y: 0.95 },
    { x: 0.05, y: 0.95 },
  ];
}

function clampCorner(c: ScannerCorner): ScannerCorner {
  return {
    x: Math.max(0, Math.min(1, c.x)),
    y: Math.max(0, Math.min(1, c.y)),
  };
}

function quadArea(q: ScannerQuad): number {
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

function isValidConvexQuad(q: ScannerQuad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    const c = q[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-4) return false;
    const curSign = cross > 0 ? 1 : -1;
    if (sign === 0) sign = curSign;
    else if (sign !== curSign) return false;
  }
  return true;
}

/**
 * Solve 8x8 linear system Ax = b via Gaussian elimination with partial pivoting.
 */
function solve8x8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivotRow][col])) {
        pivotRow = r;
      }
    }
    if (Math.abs(M[pivotRow][col]) < 1e-10) return null;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const pivot = M[col][col];
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }
  return M.map((row) => row[n]);
}

/**
 * Computes projective homography H mapping destination rectangle (0..dw, 0..dh)
 * back to source quadrilateral pixel coordinates (TL, TR, BR, BL).
 */
function computeInverseHomography(
  dstW: number,
  dstH: number,
  srcPts: Array<{ x: number; y: number }>
): number[] | null {
  const dstPts = [
    { x: 0, y: 0 },
    { x: dstW, y: 0 },
    { x: dstW, y: dstH },
    { x: 0, y: dstH },
  ];

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const u = dstPts[i].x;
    const v = dstPts[i].y;
    const x = srcPts[i].x;
    const y = srcPts[i].y;
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }

  const h = solve8x8(A, b);
  if (!h) return null;
  return [...h, 1];
}

/**
 * True perspective correction (projective homography warp with bilinear sampling).
 */
export async function applyPerspectiveCrop(
  originalDataUrl: string,
  corners: ScannerQuad,
  maxOutputDim = 2000
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImage(originalDataUrl);
  const sw = img.naturalWidth;
  const sh = img.naturalHeight;

  const isNearFull =
    Math.abs(corners[0].x) < 0.005 &&
    Math.abs(corners[0].y) < 0.005 &&
    Math.abs(corners[1].x - 1) < 0.005 &&
    Math.abs(corners[1].y) < 0.005 &&
    Math.abs(corners[2].x - 1) < 0.005 &&
    Math.abs(corners[2].y - 1) < 0.005 &&
    Math.abs(corners[3].x) < 0.005 &&
    Math.abs(corners[3].y - 1) < 0.005;

  if (isNearFull) {
    const scale = Math.min(1, maxOutputDim / Math.max(sw, sh));
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable.');
    ctx.drawImage(img, 0, 0, dw, dh);
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.92), width: dw, height: dh };
  }

  const srcPts = corners.map((c) => ({ x: c.x * (sw - 1), y: c.y * (sh - 1) }));
  const widthTop = Math.hypot(srcPts[1].x - srcPts[0].x, srcPts[1].y - srcPts[0].y);
  const widthBottom = Math.hypot(srcPts[2].x - srcPts[3].x, srcPts[2].y - srcPts[3].y);
  const heightLeft = Math.hypot(srcPts[3].x - srcPts[0].x, srcPts[3].y - srcPts[0].y);
  const heightRight = Math.hypot(srcPts[2].x - srcPts[1].x, srcPts[2].y - srcPts[1].y);

  const rawW = Math.max(100, Math.round((widthTop + widthBottom) / 2));
  const rawH = Math.max(100, Math.round((heightLeft + heightRight) / 2));
  const outScale = Math.min(1, maxOutputDim / Math.max(rawW, rawH));
  const dw = Math.max(64, Math.round(rawW * outScale));
  const dh = Math.max(64, Math.round(rawH * outScale));

  const H = computeInverseHomography(dw - 1, dh - 1, srcPts);
  if (!H) {
    throw new Error('Selected corners cannot form a valid document rectangle. Adjust the corners.');
  }

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = sw;
  srcCanvas.height = sh;
  const sCtx = srcCanvas.getContext('2d');
  if (!sCtx) throw new Error('Canvas context unavailable.');
  sCtx.drawImage(img, 0, 0);
  const srcData = sCtx.getImageData(0, 0, sw, sh).data;

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = dw;
  dstCanvas.height = dh;
  const dCtx = dstCanvas.getContext('2d');
  if (!dCtx) throw new Error('Canvas context unavailable.');
  const dstImg = dCtx.createImageData(dw, dh);
  const dstData = dstImg.data;

  const [h0, h1, h2, h3, h4, h5, h6, h7, h8] = H;

  for (let y = 0; y < dh; y++) {
    const rowOff = y * dw * 4;
    for (let x = 0; x < dw; x++) {
      const denom = h6 * x + h7 * y + h8;
      const sx = (h0 * x + h1 * y + h2) / denom;
      const sy = (h3 * x + h4 * y + h5) / denom;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const outIdx = rowOff + x * 4;

      if (x0 < 0 || y0 < 0 || x0 >= sw - 1 || y0 >= sh - 1) {
        const cx = Math.max(0, Math.min(sw - 1, Math.round(sx)));
        const cy = Math.max(0, Math.min(sh - 1, Math.round(sy)));
        const sIdx = (cy * sw + cx) * 4;
        dstData[outIdx] = srcData[sIdx];
        dstData[outIdx + 1] = srcData[sIdx + 1];
        dstData[outIdx + 2] = srcData[sIdx + 2];
        dstData[outIdx + 3] = 255;
        continue;
      }

      const fx = sx - x0;
      const fy = sy - y0;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;

      dstData[outIdx] =
        srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
      dstData[outIdx + 1] =
        srcData[i00 + 1] * w00 +
        srcData[i10 + 1] * w10 +
        srcData[i01 + 1] * w01 +
        srcData[i11 + 1] * w11;
      dstData[outIdx + 2] =
        srcData[i00 + 2] * w00 +
        srcData[i10 + 2] * w10 +
        srcData[i01 + 2] * w01 +
        srcData[i11 + 2] * w11;
      dstData[outIdx + 3] = 255;
    }
  }

  dCtx.putImageData(dstImg, 0, 0);
  return {
    dataUrl: dstCanvas.toDataURL('image/jpeg', 0.92),
    width: dw,
    height: dh,
  };
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/**
 * Applies rotation, filter mode (Original / B&W / Grayscale / Enhanced Color),
 * brightness, contrast, and optional 3x3 sharpening convolution kernel.
 */
export async function applyImageAdjustments(
  croppedDataUrl: string,
  adjustments: ScannerPageAdjustments,
  options?: { maxDimension?: number; quality?: number }
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImage(croppedDataUrl);
  const maxDim = options?.maxDimension ?? 2000;
  const quality = options?.quality ?? 0.9;

  const swapDims = adjustments.rotation === 90 || adjustments.rotation === 270;
  const baseW = swapDims ? img.naturalHeight : img.naturalWidth;
  const baseH = swapDims ? img.naturalWidth : img.naturalHeight;
  const scale = Math.min(1, maxDim / Math.max(baseW, baseH));
  const w = Math.max(1, Math.round(baseW * scale));
  const h = Math.max(1, Math.round(baseH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  ctx.rotate((adjustments.rotation * Math.PI) / 180);
  const drawW = swapDims ? h : w;
  const drawH = swapDims ? w : h;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const brightnessOffset = adjustments.brightness * 1.4; // -140..140
  const contrastSlider = Math.max(-99, Math.min(100, adjustments.contrast)) * 1.4;
  const contrastFactor =
    (259 * (contrastSlider + 255)) / (255 * (259 - contrastSlider));

  // Filter modes
  if (adjustments.filter === 'bw') {
    // Adaptive local-mean thresholding using integral image (fast O(n) for crisp B&W scans)
    const lum = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      let yVal = 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2];
      yVal = contrastFactor * (yVal - 128) + 128 + brightnessOffset;
      lum[i] = clampByte(yVal);
    }

    const integral = new Uint32Array((w + 1) * (h + 1));
    const iw = w + 1;
    for (let y = 1; y <= h; y++) {
      let rowSum = 0;
      const srcRow = (y - 1) * w;
      const dstRow = y * iw;
      const prevRow = (y - 1) * iw;
      for (let x = 1; x <= w; x++) {
        rowSum += lum[srcRow + x - 1];
        integral[dstRow + x] = integral[prevRow + x] + rowSum;
      }
    }

    const radius = Math.max(8, Math.round(Math.min(w, h) / 48));
    const bias = 12 - adjustments.brightness * 0.12;
    for (let y = 0; y < h; y++) {
      const y1 = Math.max(0, y - radius);
      const y2 = Math.min(h - 1, y + radius);
      for (let x = 0; x < w; x++) {
        const x1 = Math.max(0, x - radius);
        const x2 = Math.min(w - 1, x + radius);
        const count = (x2 - x1 + 1) * (y2 - y1 + 1);
        const sum =
          integral[(y2 + 1) * iw + (x2 + 1)] -
          integral[y1 * iw + (x2 + 1)] -
          integral[(y2 + 1) * iw + x1] +
          integral[y1 * iw + x1];
        const localMean = sum / count;
        const val = lum[y * w + x] < localMean - bias ? 0 : 255;
        const o = (y * w + x) * 4;
        d[o] = val;
        d[o + 1] = val;
        d[o + 2] = val;
        d[o + 3] = 255;
      }
    }
  } else if (adjustments.filter === 'grayscale') {
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      let g = 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2];
      g = clampByte(contrastFactor * (g - 128) + 128 + brightnessOffset);
      d[o] = g;
      d[o + 1] = g;
      d[o + 2] = g;
    }
  } else if (adjustments.filter === 'enhanced') {
    // Estimate bright paper white point (97th percentile luminance) to whiten paper cleanly
    const hist = new Uint32Array(256);
    for (let i = 0; i < w * h; i += 4) {
      const o = i * 4;
      const g = Math.min(255, Math.round(0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2]));
      hist[g]++;
    }
    const sampleTotal = Math.ceil((w * h) / 4);
    let acc = 0;
    let whitePt = 240;
    let blackPt = 10;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= sampleTotal * 0.02 && blackPt === 10) blackPt = v;
      if (acc >= sampleTotal * 0.94) {
        whitePt = Math.max(155, v);
        break;
      }
    }
    const span = Math.max(60, whitePt - blackPt);
    const satBoost = 1.18;

    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      let r = ((d[o] - blackPt) * 255) / span;
      let g = ((d[o + 1] - blackPt) * 255) / span;
      let b = ((d[o + 2] - blackPt) * 255) / span;

      // Apply user brightness & contrast
      r = contrastFactor * (r - 128) + 128 + brightnessOffset;
      g = contrastFactor * (g - 128) + 128 + brightnessOffset;
      b = contrastFactor * (b - 128) + 128 + brightnessOffset;

      // Gentle saturation boost so ink/stamps pop
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gray + (r - gray) * satBoost;
      g = gray + (g - gray) * satBoost;
      b = gray + (b - gray) * satBoost;

      d[o] = clampByte(r);
      d[o + 1] = clampByte(g);
      d[o + 2] = clampByte(b);
    }
  } else {
    // Original mode: only apply user brightness/contrast if non-zero
    if (adjustments.brightness !== 0 || adjustments.contrast !== 0) {
      for (let i = 0; i < w * h; i++) {
        const o = i * 4;
        d[o] = clampByte(contrastFactor * (d[o] - 128) + 128 + brightnessOffset);
        d[o + 1] = clampByte(contrastFactor * (d[o + 1] - 128) + 128 + brightnessOffset);
        d[o + 2] = clampByte(contrastFactor * (d[o + 2] - 128) + 128 + brightnessOffset);
      }
    }
  }

  // Optional 3x3 sharpening convolution kernel
  if (adjustments.sharpen > 0 && adjustments.filter !== 'bw') {
    const k = (adjustments.sharpen / 100) * 0.85;
    const copy = new Uint8ClampedArray(d);
    const centerW = 1 + 4 * k;
    for (let y = 1; y < h - 1; y++) {
      const row = y * w * 4;
      const up = (y - 1) * w * 4;
      const dn = (y + 1) * w * 4;
      for (let x = 1; x < w - 1; x++) {
        const o = row + x * 4;
        const l = o - 4;
        const r = o + 4;
        const u = up + x * 4;
        const dnIdx = dn + x * 4;
        d[o] = clampByte(
          copy[o] * centerW - k * (copy[l] + copy[r] + copy[u] + copy[dnIdx])
        );
        d[o + 1] = clampByte(
          copy[o + 1] * centerW -
            k * (copy[l + 1] + copy[r + 1] + copy[u + 1] + copy[dnIdx + 1])
        );
        d[o + 2] = clampByte(
          copy[o + 2] * centerW -
            k * (copy[l + 2] + copy[r + 2] + copy[u + 2] + copy[dnIdx + 2])
        );
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return {
    dataUrl: canvas.toDataURL('image/jpeg', quality),
    width: w,
    height: h,
  };
}

/**
 * Full pipeline helper: creates a brand-new ScannerPageRecord from an image data URL,
 * automatically detecting boundaries, applying perspective warp, default filter, and thumbnail.
 */
export async function buildScannerPageFromImage(
  documentId: string,
  orderIndex: number,
  originalDataUrl: string,
  options?: {
    autoCrop?: boolean;
    adjustments?: Partial<ScannerPageAdjustments>;
  }
): Promise<ScannerPageRecord> {
  const origImg = await loadImage(originalDataUrl);
  const autoCrop = options?.autoCrop ?? true;
  const detected = autoCrop
    ? await detectDocumentBounds(originalDataUrl)
    : { corners: FULL_FRAME_QUAD, autoDetected: false, confidence: 0 };

  const corners: ScannerQuad = detected.autoDetected ? detected.corners : FULL_FRAME_QUAD;
  const cropped = await applyPerspectiveCrop(originalDataUrl, corners, 2000);
  const adjustments: ScannerPageAdjustments = {
    ...DEFAULT_PAGE_ADJUSTMENTS,
    ...(options?.adjustments || {}),
  };
  const processed = await applyImageAdjustments(cropped.dataUrl, adjustments, {
    maxDimension: 2000,
    quality: 0.9,
  });
  const thumb = await generateThumbnail(processed.dataUrl, 280);
  const now = new Date().toISOString();

  return {
    id: `scan_pg_${Date.now()}_${orderIndex}_${Math.random().toString(36).slice(2, 6)}`,
    documentId,
    orderIndex,
    originalDataUrl,
    croppedDataUrl: cropped.dataUrl,
    processedDataUrl: processed.dataUrl,
    thumbnailDataUrl: thumb,
    originalWidth: origImg.naturalWidth,
    originalHeight: origImg.naturalHeight,
    width: processed.width,
    height: processed.height,
    corners,
    autoDetected: detected.autoDetected,
    detectionConfidence: detected.confidence,
    adjustments,
    ocrText: '',
    sizeBytes: estimateDataUrlBytes(processed.dataUrl),
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Re-render a page after editing corners or adjustments.
 */
export async function reprocessScannerPage(
  page: ScannerPageRecord,
  updates: {
    corners?: ScannerQuad;
    autoDetected?: boolean;
    detectionConfidence?: number;
    adjustments?: ScannerPageAdjustments;
  }
): Promise<ScannerPageRecord> {
  const nextCorners = updates.corners ?? page.corners;
  const nextAdjustments = updates.adjustments ?? page.adjustments;
  const needCrop = Boolean(updates.corners);

  const cropped = needCrop
    ? await applyPerspectiveCrop(page.originalDataUrl, nextCorners, 2000)
    : { dataUrl: page.croppedDataUrl, width: page.width, height: page.height };

  const processed = await applyImageAdjustments(cropped.dataUrl, nextAdjustments, {
    maxDimension: 2000,
    quality: 0.9,
  });
  const thumb = await generateThumbnail(processed.dataUrl, 280);

  return {
    ...page,
    corners: nextCorners,
    autoDetected: updates.autoDetected ?? page.autoDetected,
    detectionConfidence: updates.detectionConfidence ?? page.detectionConfidence,
    croppedDataUrl: cropped.dataUrl,
    processedDataUrl: processed.dataUrl,
    thumbnailDataUrl: thumb,
    width: processed.width,
    height: processed.height,
    adjustments: nextAdjustments,
    sizeBytes: estimateDataUrlBytes(processed.dataUrl),
    updatedAt: new Date().toISOString(),
  };
}
