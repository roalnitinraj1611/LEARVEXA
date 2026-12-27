import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
  FileImage,
  Minus,
  Plus,
} from 'lucide-react';
import { PdfReadingTheme } from './PdfPageCanvasEditor';

export interface PdfReflowReaderProps {
  pdfProxy: pdfjsLib.PDFDocumentProxy;
  docId: string;
  currentPage: number;
  totalPages: number;
  readingTheme: PdfReadingTheme;
  fontSize: number;
  lineHeight: number;
  ttsSpeed: number;
  ttsAutoAdvance: boolean;
  controlsVisible: boolean;
  zenReadMode: boolean;
  onFontSizeChange: (next: number) => void;
  onLineHeightChange: (next: number) => void;
  onTtsSpeedChange: (next: number) => void;
  onTtsAutoAdvanceChange: (next: boolean) => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  onSwitchToPdfView: () => void;
  onToggleControls: () => void;
}

interface TextLineItem {
  str: string;
  x: number;
  y: number;
  h: number;
  hasEOL: boolean;
}

function extractReadableParagraphs(
  items: Array<{ str?: string; transform?: number[]; height?: number; hasEOL?: boolean }>
): string[] {
  const positioned: TextLineItem[] = [];
  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    const raw = item.str;
    if (!raw.trim()) continue;
    const tr = item.transform;
    const x = Array.isArray(tr) && tr.length >= 6 ? Number(tr[4]) || 0 : 0;
    const y = Array.isArray(tr) && tr.length >= 6 ? Number(tr[5]) || 0 : 0;
    const h =
      typeof item.height === 'number' && item.height > 1
        ? item.height
        : Array.isArray(tr) && tr.length >= 4
        ? Math.max(8, Math.hypot(Number(tr[0]) || 0, Number(tr[1]) || 0))
        : 12;
    positioned.push({ str: raw, x, y, h, hasEOL: Boolean(item.hasEOL) });
  }

  if (positioned.length === 0) return [];

  // Sort top-to-bottom (higher PDF Y first), then left-to-right
  positioned.sort((a, b) => {
    const tol = Math.max(3, Math.min(a.h, b.h) * 0.45);
    if (Math.abs(a.y - b.y) > tol) return b.y - a.y;
    return a.x - b.x;
  });

  // Group into visual lines
  const lines: Array<{ y: number; h: number; text: string }> = [];
  for (const item of positioned) {
    const last = lines[lines.length - 1];
    const tol = last ? Math.max(3, Math.min(last.h, item.h) * 0.5) : 0;
    if (last && Math.abs(last.y - item.y) <= tol) {
      const needsSpace =
        last.text.length > 0 &&
        !last.text.endsWith(' ') &&
        !last.text.endsWith('-') &&
        !item.str.startsWith(' ');
      last.text = last.text.endsWith('-')
        ? last.text.slice(0, -1) + item.str.trimStart()
        : `${last.text}${needsSpace ? ' ' : ''}${item.str.trimStart()}`;
      last.h = Math.max(last.h, item.h);
    } else {
      lines.push({ y: item.y, h: item.h, text: item.str.trim() });
    }
  }

  // Merge consecutive lines into clean paragraphs
  const heights = lines.map((l) => l.h).sort((a, b) => a - b);
  const medianH = heights[Math.floor(heights.length / 2)] || 12;
  const paragraphs: string[] = [];
  let buf = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const cleaned = line.text.replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;

    if (!buf) {
      buf = cleaned;
      continue;
    }

    const prev = lines[i - 1];
    const gap = Math.abs(prev.y - line.y);
    const isLargeGap = gap > Math.max(prev.h, medianH) * 1.65;
    const isBulletStart = /^[•●▪◦\-*]\s+|^\d+[.)]\s+/.test(cleaned);
    const prevEndedSentence = /[.!?:;]["')\]]?$/.test(buf);
    const isHeadingShift = Math.abs(line.h - prev.h) > 2.2;

    if (isLargeGap || isBulletStart || isHeadingShift || (gap > medianH * 1.32 && prevEndedSentence)) {
      paragraphs.push(buf.trim());
      buf = cleaned;
    } else if (buf.endsWith('-') && /^[a-z]/.test(cleaned)) {
      buf = buf.slice(0, -1) + cleaned;
    } else {
      buf = `${buf} ${cleaned}`;
    }
  }
  if (buf.trim()) {
    paragraphs.push(buf.trim());
  }
  return paragraphs;
}

function splitParagraphIntoChunks(text: string, maxLen = 210): string[] {
  const trimmed = text.replace(/\s+/g, ' ').trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxLen) return [trimmed];

  const sentences = trimmed.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [trimmed];
  const chunks: string[] = [];
  let current = '';
  for (const s of sentences) {
    const piece = s.trim();
    if (!piece) continue;
    if ((current + ' ' + piece).trim().length <= maxLen) {
      current = (current + ' ' + piece).trim();
    } else {
      if (current) chunks.push(current);
      if (piece.length <= maxLen) {
        current = piece;
      } else {
        // Split very long sentence on whitespace safely
        const words = piece.split(' ');
        let wBuf = '';
        for (const w of words) {
          if ((wBuf + ' ' + w).trim().length <= maxLen) {
            wBuf = (wBuf + ' ' + w).trim();
          } else {
            if (wBuf) chunks.push(wBuf);
            wBuf = w;
          }
        }
        current = wBuf;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

const TTS_SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export const PdfReflowReader: React.FC<PdfReflowReaderProps> = ({
  pdfProxy,
  docId,
  currentPage,
  totalPages,
  readingTheme,
  fontSize,
  lineHeight,
  ttsSpeed,
  ttsAutoAdvance,
  controlsVisible,
  zenReadMode,
  onFontSizeChange,
  onLineHeightChange,
  onTtsSpeedChange,
  onTtsAutoAdvanceChange,
  onPrevPage,
  onNextPage,
  onSwitchToPdfView,
  onToggleControls,
}) => {
  const [paragraphs, setParagraphs] = useState<string[]>([]);
  const [loadingPage, setLoadingPage] = useState(true);
  const [ttsStatus, setTtsStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [activeParaIndex, setActiveParaIndex] = useState<number | null>(null);
  const [ttsError, setTtsError] = useState('');

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const paraRefs = useRef<Array<HTMLParagraphElement | null>>([]);
  const touchStartRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const autoAdvancePendingRef = useRef(false);
  const queueRef = useRef<Array<{ paraIndex: number; text: string }>>([]);
  const queuePosRef = useRef(0);
  const sessionTokenRef = useRef(0);
  const speedRef = useRef(ttsSpeed);
  speedRef.current = ttsSpeed;
  const autoAdvanceRef = useRef(ttsAutoAdvance);
  autoAdvanceRef.current = ttsAutoAdvance;

  const speechAvailable =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const stopSpeech = useCallback(() => {
    sessionTokenRef.current += 1;
    autoAdvancePendingRef.current = false;
    queueRef.current = [];
    queuePosRef.current = 0;
    try {
      if (speechAvailable) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore synthesis cancel errors
    }
    setTtsStatus('idle');
    setActiveParaIndex(null);
  }, [speechAvailable]);

  // Extract clean paragraphs for active page
  useEffect(() => {
    let cancelled = false;
    setLoadingPage(true);
    setTtsError('');
    paraRefs.current = [];

    if (!autoAdvancePendingRef.current) {
      stopSpeech();
    }

    (async () => {
      try {
        const page = await pdfProxy.getPage(currentPage);
        if (cancelled) return;
        const content = await page.getTextContent();
        if (cancelled) return;
        const extracted = extractReadableParagraphs(
          content.items as Array<{
            str?: string;
            transform?: number[];
            height?: number;
            hasEOL?: boolean;
          }>
        );
        setParagraphs(extracted);
        if (scrollRef.current) {
          scrollRef.current.scrollTo({ top: 0 });
        }
      } catch {
        if (!cancelled) {
          setParagraphs([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingPage(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfProxy, docId, currentPage, stopSpeech]);

  // Cleanup speech on unmount
  useEffect(() => {
    return () => {
      sessionTokenRef.current += 1;
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore
      }
    };
  }, []);

  const speakFromQueueIndex = useCallback(
    (token: number, startIdx: number) => {
      if (!speechAvailable) return;
      if (token !== sessionTokenRef.current) return;

      const item = queueRef.current[startIdx];
      if (!item) {
        if (autoAdvanceRef.current && currentPage < totalPages) {
          autoAdvancePendingRef.current = true;
          onNextPage();
        } else {
          setTtsStatus('idle');
          setActiveParaIndex(null);
          autoAdvancePendingRef.current = false;
        }
        return;
      }

      queuePosRef.current = startIdx;
      setActiveParaIndex(item.paraIndex);
      setTtsStatus('playing');

      const el = paraRefs.current[item.paraIndex];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      try {
        const utter = new SpeechSynthesisUtterance(item.text);
        utter.rate = speedRef.current;
        utter.onend = () => {
          if (token !== sessionTokenRef.current) return;
          speakFromQueueIndex(token, startIdx + 1);
        };
        utter.onerror = (ev) => {
          if (token !== sessionTokenRef.current) return;
          if (ev.error === 'canceled' || ev.error === 'interrupted') return;
          setTtsError('Device speech engine could not read this section offline.');
          setTtsStatus('idle');
          setActiveParaIndex(null);
          autoAdvancePendingRef.current = false;
        };
        window.speechSynthesis.speak(utter);
      } catch {
        setTtsError('Read-Aloud is unavailable on this device.');
        setTtsStatus('idle');
        setActiveParaIndex(null);
        autoAdvancePendingRef.current = false;
      }
    },
    [speechAvailable, currentPage, totalPages, onNextPage]
  );

  const startReadingFrom = useCallback(
    (startParaIdx = 0) => {
      setTtsError('');
      if (!speechAvailable) {
        setTtsError('Offline Read-Aloud (TTS) is not supported in this browser/WebView.');
        return;
      }
      if (paragraphs.length === 0) {
        setTtsError('No selectable text found on this page.');
        return;
      }

      const queue: Array<{ paraIndex: number; text: string }> = [];
      for (let i = startParaIdx; i < paragraphs.length; i++) {
        const chunks = splitParagraphIntoChunks(paragraphs[i]);
        for (const chunk of chunks) {
          queue.push({ paraIndex: i, text: chunk });
        }
      }
      if (queue.length === 0) return;

      sessionTokenRef.current += 1;
      const token = sessionTokenRef.current;
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
      queueRef.current = queue;
      queuePosRef.current = 0;
      autoAdvancePendingRef.current = false;
      speakFromQueueIndex(token, 0);
    },
    [speechAvailable, paragraphs, speakFromQueueIndex]
  );

  // If page changed because of auto-advance, automatically begin speaking the new page
  useEffect(() => {
    if (!loadingPage && autoAdvancePendingRef.current) {
      if (paragraphs.length > 0 && speechAvailable) {
        startReadingFrom(0);
      } else {
        autoAdvancePendingRef.current = false;
        setTtsStatus('idle');
        setActiveParaIndex(null);
      }
    }
  }, [loadingPage, paragraphs, speechAvailable, startReadingFrom]);

  const handleTogglePlayPause = () => {
    if (!speechAvailable) {
      setTtsError('Offline Read-Aloud (TTS) is not supported in this browser/WebView.');
      return;
    }
    if (ttsStatus === 'playing') {
      try {
        window.speechSynthesis.pause();
        setTtsStatus('paused');
      } catch {
        stopSpeech();
      }
      return;
    }
    if (ttsStatus === 'paused') {
      try {
        window.speechSynthesis.resume();
        setTtsStatus('playing');
      } catch {
        startReadingFrom(activeParaIndex ?? 0);
      }
      return;
    }
    startReadingFrom(activeParaIndex ?? 0);
  };

  const handleCycleSpeed = () => {
    const idx = TTS_SPEEDS.indexOf(ttsSpeed);
    const nextSpeed = TTS_SPEEDS[(idx + 1) % TTS_SPEEDS.length];
    onTtsSpeedChange(nextSpeed);
    // Restart current chunk at new speed if actively playing
    if (ttsStatus === 'playing' && speechAvailable) {
      sessionTokenRef.current += 1;
      const token = sessionTokenRef.current;
      const resumePos = queuePosRef.current;
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
      speakFromQueueIndex(token, resumePos);
    }
  };

  // Horizontal swipe gesture for page turning (ignores vertical reading scroll)
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY, t: Date.now() };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const dt = Date.now() - start.t;
    if (dt < 550 && Math.abs(dx) > 72 && Math.abs(dx) > Math.abs(dy) * 1.8) {
      if (dx < 0 && currentPage < totalPages) onNextPage();
      else if (dx > 0 && currentPage > 1) onPrevPage();
    }
  };

  const surfaceStyles =
    readingTheme === 'sepia'
      ? 'bg-[#F2E7D0] text-[#2F2314]'
      : readingTheme === 'night'
      ? 'bg-[#0B0D0F] text-[#DCE2E2]'
      : 'bg-[#F7F9FA] text-[#111618]';

  const mutedText =
    readingTheme === 'sepia'
      ? 'text-[#6A5438]'
      : readingTheme === 'night'
      ? 'text-[#8C9696]'
      : 'text-[#526065]';

  const cardSurface =
    readingTheme === 'sepia'
      ? 'bg-[#E8D9BC] border-[#C9B38D]/70 text-[#2F2314]'
      : readingTheme === 'night'
      ? 'bg-[#141A1D] border-[#263036] text-[#EEF2F4]'
      : 'bg-white border-slate-200 text-[#111618]';

  const activeHighlight =
    readingTheme === 'sepia'
      ? 'bg-[#D6B87A]/45 ring-1 ring-[#9A7432]/40'
      : readingTheme === 'night'
      ? 'bg-[#00D68F]/15 ring-1 ring-[#00D68F]/45'
      : 'bg-[#00D68F]/18 ring-1 ring-[#00D68F]/50';

  return (
    <div
      ref={scrollRef}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onClick={(e) => {
        // Avoid toggling controls when tapping interactive buttons
        const target = e.target as HTMLElement;
        if (target.closest('button')) return;
        onToggleControls();
      }}
      className={`flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden ${surfaceStyles} transition-colors ${
        zenReadMode
          ? 'pt-[max(4.5rem,calc(env(safe-area-inset-top)+3.75rem))] pb-[max(6.2rem,calc(env(safe-area-inset-bottom)+5.5rem))]'
          : 'rounded-2xl border border-white/[0.08] min-h-[70dvh] pt-4 pb-24'
      }`}
    >
      <div className="w-full max-w-3xl mx-auto px-5 sm:px-8 lg:px-10 space-y-4">
        {/* Compact Inline Typography + Offline Read-Aloud Bar */}
        <div
          className={`rounded-2xl border px-3 py-2.5 shadow-sm transition-opacity duration-200 ${cardSurface} ${
            zenReadMode && !controlsVisible ? 'opacity-65' : 'opacity-100'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Read-Aloud Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleTogglePlayPause}
                className="min-h-[34px] px-2.5 rounded-xl bg-[#00D68F] text-[#050607] text-[11px] font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform"
                aria-label={ttsStatus === 'playing' ? 'Pause read aloud' : 'Read aloud'}
              >
                {ttsStatus === 'playing' ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    {ttsStatus === 'paused' ? 'Resume' : 'Listen'}
                  </>
                )}
              </button>

              {ttsStatus !== 'idle' && (
                <button
                  type="button"
                  onClick={stopSpeech}
                  className="min-h-[34px] min-w-[34px] rounded-xl border border-current/15 inline-flex items-center justify-center opacity-80 hover:opacity-100"
                  aria-label="Stop read aloud"
                >
                  <Square className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={handleCycleSpeed}
                className="min-h-[34px] px-2 rounded-xl border border-current/15 text-[11px] font-mono tabular-nums font-semibold"
                aria-label="Change read aloud speed"
                title="Playback speed"
              >
                {ttsSpeed}x
              </button>

              <button
                type="button"
                onClick={() => onTtsAutoAdvanceChange(!ttsAutoAdvance)}
                className={`min-h-[34px] px-2 rounded-xl border text-[11px] font-medium inline-flex items-center gap-1 ${
                  ttsAutoAdvance
                    ? 'border-[#00D68F] bg-[#00D68F]/15 text-[#009966] dark:text-[#00D68F]'
                    : 'border-current/15 opacity-70'
                }`}
                title="Automatically continue to next page"
              >
                {ttsAutoAdvance ? (
                  <Volume2 className="w-3 h-3" />
                ) : (
                  <VolumeX className="w-3 h-3" />
                )}
                <span className="hidden xs:inline">Auto-next</span>
              </button>
            </div>

            {/* Font Size & Line Spacing Controls */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onFontSizeChange(Math.max(14, fontSize - 1))}
                className="min-h-[34px] min-w-[34px] rounded-xl border border-current/15 inline-flex items-center justify-center"
                aria-label="Decrease font size"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="min-w-[38px] text-center text-[11px] font-mono tabular-nums">
                {fontSize}px
              </span>
              <button
                type="button"
                onClick={() => onFontSizeChange(Math.min(28, fontSize + 1))}
                className="min-h-[34px] min-w-[34px] rounded-xl border border-current/15 inline-flex items-center justify-center"
                aria-label="Increase font size"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const steps = [1.4, 1.65, 1.85, 2.0];
                  const next = steps.find((s) => s > lineHeight + 0.05) ?? steps[0];
                  onLineHeightChange(next);
                }}
                className="min-h-[34px] px-2 rounded-xl border border-current/15 text-[11px] font-mono tabular-nums ml-0.5"
                title="Toggle line spacing"
                aria-label="Change line spacing"
              >
                {lineHeight.toFixed(2)}×
              </button>
            </div>
          </div>

          {ttsError && (
            <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-400">
              {ttsError}
            </p>
          )}
        </div>

        {/* Page Marker */}
        <div className={`flex items-center justify-between text-[11px] font-mono tabular-nums ${mutedText}`}>
          <span>Text Reflow · Page {currentPage} of {totalPages}</span>
          <span>Double-tap paragraph to listen</span>
        </div>

        {/* Extracted Paragraphs */}
        {loadingPage ? (
          <div className="space-y-3 py-6">
            <div className="h-4 w-11/12 rounded bg-current/10 animate-pulse" />
            <div className="h-4 w-full rounded bg-current/10 animate-pulse" />
            <div className="h-4 w-4/5 rounded bg-current/10 animate-pulse" />
            <div className="h-4 w-full rounded bg-current/10 animate-pulse mt-5" />
            <div className="h-4 w-10/12 rounded bg-current/10 animate-pulse" />
          </div>
        ) : paragraphs.length === 0 ? (
          <div className={`rounded-2xl border p-6 text-center space-y-3 my-6 ${cardSurface}`}>
            <FileImage className="w-8 h-8 mx-auto opacity-60" />
            <div className="space-y-1">
              <h3 className="text-sm font-semibold">No selectable text on this page</h3>
              <p className={`text-xs max-w-sm mx-auto ${mutedText}`}>
                This page appears to be a scanned image or diagram. Switch back to PDF Page View to read or zoom clearly.
              </p>
            </div>
            <button
              type="button"
              onClick={onSwitchToPdfView}
              className="min-h-[38px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
            >
              Switch to PDF View
            </button>
          </div>
        ) : (
          <article
            className="space-y-4 select-text"
            style={{ fontSize: `${fontSize}px`, lineHeight }}
          >
            {paragraphs.map((para, idx) => (
              <p
                key={`${currentPage}-${idx}`}
                ref={(el) => {
                  paraRefs.current[idx] = el;
                }}
                onClick={(e) => {
                  if (ttsStatus === 'idle') return;
                  e.stopPropagation();
                  startReadingFrom(idx);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  startReadingFrom(idx);
                }}
                className={`rounded-xl px-2.5 py-1.5 -mx-2.5 transition-colors break-words ${
                  activeParaIndex === idx ? activeHighlight : 'hover:bg-current/[0.03]'
                }`}
              >
                {para}
              </p>
            ))}
          </article>
        )}

        {/* Bottom Prev / Next Buttons (extra convenient on phones & tablets in Reflow mode) */}
        <div className="pt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onPrevPage}
            disabled={currentPage <= 1}
            className={`min-h-[42px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-35 ${cardSurface}`}
          >
            <ChevronLeft className="w-4 h-4" />
            Previous Page
          </button>
          <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
            {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            onClick={onNextPage}
            disabled={currentPage >= totalPages}
            className={`min-h-[42px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-35 ${cardSurface}`}
          >
            Next Page
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
