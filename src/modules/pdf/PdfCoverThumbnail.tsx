import React, { useEffect, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { FileText } from 'lucide-react';
import { getPdfBlob } from '../../core/storage';

// In-memory LRU-style cache of rendered page-1 cover data URLs so scrolling the Library is instant.
const coverCache = new Map<string, string>();
const failedCoverIds = new Set<string>();

interface PdfCoverThumbnailProps {
  docId: string;
  title: string;
  className?: string;
}

export const PdfCoverThumbnail: React.FC<PdfCoverThumbnailProps> = ({
  docId,
  title,
  className = '',
}) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(() => coverCache.get(docId) || null);

  useEffect(() => {
    if (coverCache.has(docId)) {
      setThumbUrl(coverCache.get(docId) || null);
      return;
    }
    if (failedCoverIds.has(docId)) {
      setThumbUrl(null);
      return;
    }

    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    async function generateCover() {
      try {
        const buf = await getPdfBlob(docId);
        if (!buf || cancelled) {
          failedCoverIds.add(docId);
          return;
        }
        loadingTask = pdfjsLib.getDocument({ data: buf.slice(0) });
        const doc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy().catch(() => {});
          return;
        }
        const page = await doc.getPage(1);
        const rawViewport = page.getViewport({ scale: 1 });
        const targetWidth = 220;
        const scale = targetWidth / Math.max(1, rawViewport.width);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          await doc.cleanup().catch(() => {});
          await loadingTask.destroy().catch(() => {});
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        await doc.cleanup().catch(() => {});
        await loadingTask.destroy().catch(() => {});

        if (cancelled) return;
        if (coverCache.size > 40) {
          const oldest = coverCache.keys().next().value;
          if (oldest) coverCache.delete(oldest);
        }
        coverCache.set(docId, dataUrl);
        setThumbUrl(dataUrl);
      } catch {
        failedCoverIds.add(docId);
      } finally {
        if (loadingTask && !cancelled) {
          // Document already destroyed above
        }
      }
    }

    const timer = window.setTimeout(() => {
      void generateCover();
    }, 30);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      loadingTask?.destroy?.().catch(() => {});
    };
  }, [docId]);

  if (thumbUrl) {
    return (
      <div
        className={`relative overflow-hidden rounded-xl bg-white/95 border border-white/[0.12] shadow-md shrink-0 ${className}`}
      >
        <img
          src={thumbUrl}
          alt={title}
          loading="lazy"
          className="w-full h-full object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center justify-center rounded-xl bg-gradient-to-br from-[#171D20] to-[#0D1012] border border-white/[0.08] text-[#438BFF] shrink-0 ${className}`}
    >
      <FileText className="w-6 h-6 opacity-80" />
    </div>
  );
};
