import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Prints a PDF without loading Chrome's cross-origin PDF plugin frame.
 * Renders PDF pages via pdfjs-dist into a same-origin srcdoc iframe so
 * `iframe.contentWindow.print()` never throws a cross-origin SecurityError.
 */
export async function printPdfBytesSafely(
  bytes: ArrayBuffer | Uint8Array,
  title: string
): Promise<boolean> {
  const src = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  const copy = new Uint8Array(src.byteLength);
  copy.set(src);

  try {
    const doc = await pdfjsLib.getDocument({ data: copy }).promise;
    const pageImages: string[] = [];

    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.75 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      pageImages.push(canvas.toDataURL('image/png'));
    }

    if (pageImages.length === 0) {
      throw new Error('No printable PDF pages found.');
    }

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { margin: 8mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; background: #fff; }
    .page-wrap { page-break-after: always; display: flex; justify-content: center; }
    .page-wrap:last-child { page-break-after: auto; }
    img { max-width: 100%; width: 100%; height: auto; display: block; }
  </style>
</head>
<body>
  ${pageImages
    .map(
      (srcUrl, idx) =>
        `<div class="page-wrap"><img src="${srcUrl}" alt="Page ${idx + 1}" /></div>`
    )
    .join('\n')}
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';

    const printResult = await new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (!settled) {
          settled = true;
          resolve(ok);
        }
      };

      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          done(true);
        } catch {
          done(false);
        } finally {
          setTimeout(() => {
            if (iframe.parentNode) {
              iframe.parentNode.removeChild(iframe);
            }
          }, 60000);
        }
      };

      iframe.onerror = () => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
        done(false);
      };

      iframe.srcdoc = html;
      document.body.appendChild(iframe);
      setTimeout(() => done(true), 4000);
    });

    return printResult;
  } catch {
    return false;
  }
}
