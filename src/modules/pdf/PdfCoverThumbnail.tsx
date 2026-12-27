import React, { useEffect, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { BookOpen, FileText, Presentation } from 'lucide-react';
import { getPdfBlob } from '../../core/storage';
import { LibraryDocFormat } from './documentArchiveParser';

// In-memory LRU-style cache of rendered page-1 cover data URLs so scrolling the Library is instant.
const coverCache = new Map<string, string>();
const failedCoverIds = new Set<string>();

interface PdfCoverThumbnailProps {
  docId: string;
  title: string;
  docFormat?: LibraryDocFormat;
  className?: string;
}

export const PdfCoverThumbnail: React.FC<PdfCoverThumbnailProps> = ({
  docId,
  title,
  docFormat = 'pdf',
  className = '',
}) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(() =>
    docFormat === 'pdf' ? coverCache.get(docId) || null : null
  );

  useEffect(() => {
    if (docFormat !== 'pdf') {
      setThumbUrl(null);
      return;
    }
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
  }, [docId, docFormat]);

  if (docFormat === 'pptx') {
    return (
      <div
        className={`relative flex flex-col items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-amber-50 via-amber-100/75 to-orange-50 border border-amber-300/75 text-amber-700 dark:from-[#2B1F0F] dark:via-[#1C1610] dark:to-[#0D1012] dark:border-amber-400/30 dark:text-amber-400 p-2 text-center shrink-0 ${className}`}
      >
        <Presentation className="w-6 h-6 opacity-90" />
        <span className="text-[10px] font-mono font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 dark:bg-amber-400/15 dark:border-amber-400/25">
          PPTX
        </span>
      </div>
    );
  }

  if (docFormat === 'epub') {
    return (
      <div
        className={`relative flex flex-col items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-emerald-50 via-teal-50 to-emerald-100/70 border border-emerald-300/75 text-emerald-700 dark:from-[#0F261F] dark:via-[#111C1B] dark:to-[#0D1012] dark:border-[#00D68F]/30 dark:text-[#00D68F] p-2 text-center shrink-0 ${className}`}
      >
        <BookOpen className="w-6 h-6 opacity-90" />
        <span className="text-[10px] font-mono font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 dark:bg-[#00D68F]/15 dark:border-[#00D68F]/25">
          EPUB
        </span>
      </div>
    );
  }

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
      className={`relative flex flex-col items-center justify-center rounded-xl bg-gradient-to-br from-slate-100 via-blue-50/80 to-slate-200/70 border border-slate-200 text-blue-600 dark:from-[#171D20] dark:to-[#0D1012] dark:border-white/[0.08] dark:text-[#438BFF] shrink-0 ${className}`}
    >
      <FileText className="w-6 h-6 opacity-80" />
    </div>
  );
};
