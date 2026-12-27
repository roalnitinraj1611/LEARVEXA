import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  MessageSquareText,
  Minus,
  Pause,
  Play,
  Plus,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PdfReadingTheme } from './PdfPageCanvasEditor';
import { ParsedDocBlock, ParsedStructuredDocument } from './documentArchiveParser';

export interface StructuredDocReaderProps {
  doc: ParsedStructuredDocument;
  docId: string;
  currentPage: number; // 1-based slide or chapter index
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
  onPageChange: (nextPage: number) => void;
  onToggleControls: () => void;
}

function splitTextIntoChunks(text: string, maxLen = 210): string[] {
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

function blockToSpeakableText(block: ParsedDocBlock): string {
  if (block.kind === 'img') return '';
  if (block.kind === 'table' && block.rows) {
    return block.rows.map((r) => r.filter(Boolean).join(', ')).join('. ');
  }
  return (block.text || '').trim();
}

const TTS_SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export const StructuredDocReader: React.FC<StructuredDocReaderProps> = ({
  doc,
  docId,
  currentPage,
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
  onPageChange,
  onToggleControls,
}) => {
  const totalSections = Math.max(1, doc.sections.length);
  const safeIndex = Math.min(totalSections, Math.max(1, currentPage)) - 1;
  const section = doc.sections[safeIndex];
  const isPptx = doc.format === 'pptx';

  const [showIndexDrawer, setShowIndexDrawer] = useState(false);
  const [showNotes, setShowNotes] = useState(true);
  const [ttsStatus, setTtsStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [activeBlockIdx, setActiveBlockIdx] = useState<number | null>(null);
  const [ttsError, setTtsError] = useState('');

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const blockRefs = useRef<Array<HTMLElement | null>>([]);
  const touchStartRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const autoAdvancePendingRef = useRef(false);
  const queueRef = useRef<Array<{ blockIdx: number; text: string }>>([]);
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
      if (speechAvailable) window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors
    }
    setTtsStatus('idle');
    setActiveBlockIdx(null);
  }, [speechAvailable]);

  // Build speakable queue entries for the active slide/chapter
  const speakableBlocks = useMemo(() => {
    if (!section) return [];
    const list: Array<{ blockIdx: number; text: string }> = [];
    section.blocks.forEach((b, idx) => {
      const txt = blockToSpeakableText(b);
      if (txt) list.push({ blockIdx: idx, text: txt });
    });
    if (section.notes?.trim()) {
      list.push({ blockIdx: -1, text: `Speaker notes: ${section.notes.trim()}` });
    }
    return list;
  }, [section]);

  // Reset scroll & stop speech when changing slide/chapter (unless auto-advancing)
  useEffect(() => {
    blockRefs.current = [];
    setTtsError('');
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0 });
    }
    if (!autoAdvancePendingRef.current) {
      stopSpeech();
    }
  }, [docId, currentPage, stopSpeech]);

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
      if (!speechAvailable || token !== sessionTokenRef.current) return;
      const item = queueRef.current[startIdx];
      if (!item) {
        if (autoAdvanceRef.current && currentPage < totalSections) {
          autoAdvancePendingRef.current = true;
          onPageChange(currentPage + 1);
        } else {
          setTtsStatus('idle');
          setActiveBlockIdx(null);
          autoAdvancePendingRef.current = false;
        }
        return;
      }

      queuePosRef.current = startIdx;
      setActiveBlockIdx(item.blockIdx >= 0 ? item.blockIdx : null);
      setTtsStatus('playing');

      if (item.blockIdx >= 0) {
        const el = blockRefs.current[item.blockIdx];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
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
          setActiveBlockIdx(null);
          autoAdvancePendingRef.current = false;
        };
        window.speechSynthesis.speak(utter);
      } catch {
        setTtsError('Read-Aloud is unavailable on this device.');
        setTtsStatus('idle');
        setActiveBlockIdx(null);
        autoAdvancePendingRef.current = false;
      }
    },
    [speechAvailable, currentPage, totalSections, onPageChange]
  );

  const startReadingFrom = useCallback(
    (startBlockIdx = 0) => {
      setTtsError('');
      if (!speechAvailable) {
        setTtsError('Offline Read-Aloud (TTS) is not supported in this browser/WebView.');
        return;
      }
      const filtered = speakableBlocks.filter(
        (b) => b.blockIdx === -1 || b.blockIdx >= startBlockIdx
      );
      if (filtered.length === 0) {
        setTtsError('No readable text found on this page.');
        return;
      }

      const queue: Array<{ blockIdx: number; text: string }> = [];
      for (const item of filtered) {
        for (const chunk of splitTextIntoChunks(item.text)) {
          queue.push({ blockIdx: item.blockIdx, text: chunk });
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
    [speechAvailable, speakableBlocks, speakFromQueueIndex]
  );

  // Resume speech automatically after auto-advance
  useEffect(() => {
    if (autoAdvancePendingRef.current && section) {
      if (speakableBlocks.length > 0 && speechAvailable) {
        startReadingFrom(0);
      } else if (currentPage < totalSections) {
        onPageChange(currentPage + 1);
      } else {
        autoAdvancePendingRef.current = false;
        setTtsStatus('idle');
        setActiveBlockIdx(null);
      }
    }
  }, [currentPage, section, speakableBlocks, speechAvailable, startReadingFrom, totalSections, onPageChange]);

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
        startReadingFrom(activeBlockIdx ?? 0);
      }
      return;
    }
    startReadingFrom(activeBlockIdx ?? 0);
  };

  const handleCycleSpeed = () => {
    const idx = TTS_SPEEDS.indexOf(ttsSpeed);
    const nextSpeed = TTS_SPEEDS[(idx + 1) % TTS_SPEEDS.length];
    onTtsSpeedChange(nextSpeed);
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
      if (dx < 0 && currentPage < totalSections) onPageChange(currentPage + 1);
      else if (dx > 0 && currentPage > 1) onPageChange(currentPage - 1);
    }
  };

  const surfaceStyles =
    readingTheme === 'sepia'
      ? 'bg-[#EFE2C6] text-[#2F2314]'
      : readingTheme === 'night'
      ? 'bg-[#090B0D] text-[#DCE2E2]'
      : isPptx
      ? 'bg-[#ECEFF3] text-[#111618]'
      : 'bg-[#F7F9FA] text-[#111618]';

  const cardSurface =
    readingTheme === 'sepia'
      ? 'bg-[#F6ECDA] border-[#C9B38D]/80 text-[#2F2314]'
      : readingTheme === 'night'
      ? 'bg-[#141A1D] border-[#263036] text-[#F0F4F4]'
      : 'bg-white border-slate-200 text-[#111618]';

  const toolbarSurface =
    readingTheme === 'sepia'
      ? 'bg-[#E8D9BC] border-[#C9B38D]/80 text-[#2F2314]'
      : readingTheme === 'night'
      ? 'bg-[#141A1D] border-[#263036] text-[#EEF2F4]'
      : 'bg-white border-slate-200 text-[#111618]';

  const mutedText =
    readingTheme === 'sepia'
      ? 'text-[#6A5438]'
      : readingTheme === 'night'
      ? 'text-[#9AA5A8]'
      : 'text-[#526065]';

  const activeHighlight =
    readingTheme === 'sepia'
      ? 'bg-[#D6B87A]/45 ring-1 ring-[#9A7432]/40'
      : readingTheme === 'night'
      ? 'bg-[#00D68F]/15 ring-1 ring-[#00D68F]/45'
      : 'bg-[#00D68F]/18 ring-1 ring-[#00D68F]/50';

  const accentBadge = isPptx
    ? readingTheme === 'night'
      ? 'bg-amber-400/15 text-[#FCD34D] border-amber-400/30'
      : 'bg-amber-500/12 text-amber-800 border-amber-500/30'
    : readingTheme === 'night'
    ? 'bg-[#00D68F]/15 text-[#34D399] border-[#00D68F]/35'
    : 'bg-[#00D68F]/15 text-[#006B47] border-[#00D68F]/40';

  if (!section) return null;

  return (
    <div
      ref={scrollRef}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onClick={(e) => {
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
      <div
        className={`w-full mx-auto px-4 sm:px-8 lg:px-10 space-y-4 ${
          isPptx ? 'max-w-4xl' : 'max-w-3xl'
        }`}
      >
        {/* Compact Read-Aloud + Typography + Slides/Chapters Index Bar */}
        <div
          className={`rounded-2xl border px-3 py-2.5 shadow-sm transition-opacity duration-200 ${toolbarSurface} ${
            zenReadMode && !controlsVisible ? 'opacity-70' : 'opacity-100'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleTogglePlayPause}
                className="min-h-[34px] px-2.5 rounded-xl bg-[#00D68F] text-[#050607] text-[11px] font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform"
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
                  className="min-h-[34px] min-w-[34px] rounded-xl border border-current/15 inline-flex items-center justify-center"
                  aria-label="Stop read aloud"
                >
                  <Square className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={handleCycleSpeed}
                className="min-h-[34px] px-2 rounded-xl border border-current/15 text-[11px] font-mono tabular-nums font-semibold"
              >
                {ttsSpeed}x
              </button>

              <button
                type="button"
                onClick={() => onTtsAutoAdvanceChange(!ttsAutoAdvance)}
                className={`min-h-[34px] px-2 rounded-xl border text-[11px] font-medium inline-flex items-center gap-1 ${
                  ttsAutoAdvance
                    ? 'border-[#00D68F] bg-[#00D68F]/15 text-[#008C5D] dark:text-[#00D68F]'
                    : 'border-current/15 opacity-70'
                }`}
                title="Automatically continue to next slide or chapter"
              >
                {ttsAutoAdvance ? (
                  <Volume2 className="w-3 h-3" />
                ) : (
                  <VolumeX className="w-3 h-3" />
                )}
                <span className="hidden sm:inline">Auto-next</span>
              </button>

              <button
                type="button"
                onClick={() => setShowIndexDrawer((v) => !v)}
                className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 ${
                  showIndexDrawer
                    ? 'border-[#00D68F] bg-[#00D68F]/15'
                    : 'border-current/15'
                }`}
              >
                {isPptx ? (
                  <>
                    <LayoutGrid className="w-3.5 h-3.5" />
                    Slides
                  </>
                ) : (
                  <>
                    <List className="w-3.5 h-3.5" />
                    Chapters
                  </>
                )}
              </button>
            </div>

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
                title="Change line spacing"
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

        {/* Collapsible Slides Grid / Chapters Index */}
        {showIndexDrawer && (
          <div className={`rounded-2xl border p-3.5 shadow-md space-y-2.5 ${toolbarSurface}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold">
                {isPptx
                  ? `All Slides (${doc.sections.length})`
                  : `Table of Contents (${doc.sections.length})`}
              </h3>
              <button
                type="button"
                onClick={() => setShowIndexDrawer(false)}
                className="p-1 opacity-70 hover:opacity-100"
                aria-label="Close index"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div
              className={
                isPptx
                  ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-1'
                  : 'space-y-1 max-h-64 overflow-y-auto pr-1'
              }
            >
              {doc.sections.map((s) => {
                const active = s.index === currentPage;
                return (
                  <button
                    key={s.index}
                    type="button"
                    onClick={() => {
                      onPageChange(s.index);
                      setShowIndexDrawer(false);
                    }}
                    className={`text-left rounded-xl border px-2.5 py-2 transition-colors ${
                      active
                        ? 'border-[#00D68F] bg-[#00D68F]/15 font-semibold'
                        : 'border-current/12 hover:bg-current/[0.04]'
                    }`}
                  >
                    <div className={`text-[10px] font-mono tabular-nums ${mutedText}`}>
                      {isPptx ? `Slide ${s.index}` : `Ch ${s.index}`}
                    </div>
                    <div className="text-xs truncate">{s.title}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Slide or Chapter Surface */}
        <article
          className={`rounded-2xl border shadow-sm overflow-hidden ${cardSurface} ${
            isPptx ? 'p-5 sm:p-8 lg:p-10 min-h-[48dvh] flex flex-col justify-start' : 'p-5 sm:p-8 lg:p-10'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-current/10">
            <span
              className={`px-2.5 py-1 rounded-full border text-[10px] font-mono font-semibold uppercase tracking-wide ${accentBadge}`}
            >
              {isPptx
                ? `PPTX · Slide ${section.index} / ${totalSections}`
                : `EPUB · Chapter ${section.index} / ${totalSections}`}
            </span>
            <span className={`text-[11px] truncate max-w-[60%] ${mutedText}`}>
              {section.title}
            </span>
          </div>

          {section.blocks.length === 0 ? (
            <p className={`text-sm italic py-10 text-center ${mutedText}`}>
              This {isPptx ? 'slide' : 'chapter'} has no extractable text or images.
            </p>
          ) : (
            <div
              className="space-y-3.5 select-text"
              style={{ fontSize: `${fontSize}px`, lineHeight }}
            >
              {section.blocks.map((block, idx) => {
                const isActive = activeBlockIdx === idx;
                const bindRef = (el: HTMLElement | null) => {
                  blockRefs.current[idx] = el;
                };
                const onReadTap = (e: React.MouseEvent) => {
                  if (ttsStatus === 'idle' || block.kind === 'img') return;
                  e.stopPropagation();
                  startReadingFrom(idx);
                };

                if (block.kind === 'h1') {
                  return (
                    <h1
                      key={idx}
                      ref={bindRef}
                      onClick={onReadTap}
                      onDoubleClick={() => startReadingFrom(idx)}
                      className={`font-bold tracking-tight leading-snug rounded-xl px-2 py-1 -mx-2 break-words ${
                        isActive ? activeHighlight : ''
                      }`}
                      style={{ fontSize: `${Math.round(fontSize * 1.42)}px` }}
                    >
                      {block.text}
                    </h1>
                  );
                }

                if (block.kind === 'h2') {
                  return (
                    <h2
                      key={idx}
                      ref={bindRef}
                      onClick={onReadTap}
                      onDoubleClick={() => startReadingFrom(idx)}
                      className={`font-semibold leading-snug rounded-xl px-2 py-1 -mx-2 break-words ${
                        isActive ? activeHighlight : ''
                      }`}
                      style={{ fontSize: `${Math.round(fontSize * 1.2)}px` }}
                    >
                      {block.text}
                    </h2>
                  );
                }

                if (block.kind === 'h3') {
                  return (
                    <h3
                      key={idx}
                      ref={bindRef}
                      onClick={onReadTap}
                      onDoubleClick={() => startReadingFrom(idx)}
                      className={`font-semibold rounded-xl px-2 py-0.5 -mx-2 break-words ${
                        isActive ? activeHighlight : ''
                      }`}
                      style={{ fontSize: `${Math.round(fontSize * 1.08)}px` }}
                    >
                      {block.text}
                    </h3>
                  );
                }

                if (block.kind === 'quote') {
                  return (
                    <blockquote
                      key={idx}
                      ref={bindRef}
                      onClick={onReadTap}
                      onDoubleClick={() => startReadingFrom(idx)}
                      className={`border-l-4 border-[#00D68F] pl-4 py-1.5 italic rounded-r-xl break-words ${
                        mutedText
                      } ${isActive ? activeHighlight : ''}`}
                    >
                      {block.text}
                    </blockquote>
                  );
                }

                if (block.kind === 'li') {
                  const indentPx = Math.min(4, block.level || 0) * 18;
                  return (
                    <div
                      key={idx}
                      ref={bindRef}
                      onClick={onReadTap}
                      onDoubleClick={() => startReadingFrom(idx)}
                      style={{ paddingLeft: `${indentPx + 8}px` }}
                      className={`flex items-start gap-2.5 rounded-xl py-1 pr-2 -mx-2 break-words ${
                        isActive ? activeHighlight : ''
                      }`}
                    >
                      <span className="text-[#00D68F] font-bold shrink-0 mt-[0.08em]">•</span>
                      <span className="min-w-0 flex-1">{block.text}</span>
                    </div>
                  );
                }

                if (block.kind === 'table' && block.rows) {
                  return (
                    <div
                      key={idx}
                      ref={bindRef}
                      className={`w-full overflow-x-auto rounded-xl border border-current/15 ${
                        isActive ? activeHighlight : ''
                      }`}
                    >
                      <table className="w-full text-left border-collapse text-[0.88em]">
                        <tbody>
                          {block.rows.map((row, rIdx) => (
                            <tr
                              key={rIdx}
                              className={rIdx === 0 ? 'font-semibold bg-current/[0.05]' : 'border-t border-current/10'}
                            >
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="px-3 py-2 align-top">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                }

                if (block.kind === 'img' && block.src) {
                  return (
                    <figure key={idx} className="py-2 flex flex-col items-center">
                      <img
                        src={block.src}
                        alt={block.alt || 'Embedded visual'}
                        className="max-w-full max-h-[60dvh] object-contain rounded-xl border border-current/10 shadow-sm"
                      />
                    </figure>
                  );
                }

                return (
                  <p
                    key={idx}
                    ref={bindRef}
                    onClick={onReadTap}
                    onDoubleClick={() => startReadingFrom(idx)}
                    className={`rounded-xl px-2 py-1 -mx-2 break-words ${
                      isActive ? activeHighlight : 'hover:bg-current/[0.03]'
                    }`}
                  >
                    {block.text}
                  </p>
                );
              })}
            </div>
          )}
        </article>

        {/* PPTX Speaker Notes Panel */}
        {isPptx && section.notes && (
          <div className={`rounded-2xl border overflow-hidden ${toolbarSurface}`}>
            <button
              type="button"
              onClick={() => setShowNotes((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold"
            >
              <span className="inline-flex items-center gap-2">
                <MessageSquareText className="w-4 h-4 text-amber-500" />
                Speaker Notes
              </span>
              <span className={`text-[11px] font-normal ${mutedText}`}>
                {showNotes ? 'Hide' : 'Show'}
              </span>
            </button>
            {showNotes && (
              <div className={`px-4 pb-4 pt-1 text-xs sm:text-sm whitespace-pre-line leading-relaxed border-t border-current/10 ${mutedText}`}>
                {section.notes}
              </div>
            )}
          </div>
        )}

        {/* Bottom Prev / Next Buttons */}
        <div className="pt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            className={`min-h-[42px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-35 ${toolbarSurface}`}
          >
            <ChevronLeft className="w-4 h-4" />
            {isPptx ? 'Prev Slide' : 'Prev Chapter'}
          </button>
          <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
            {currentPage} / {totalSections}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalSections, currentPage + 1))}
            disabled={currentPage >= totalSections}
            className={`min-h-[42px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-35 ${toolbarSurface}`}
          >
            {isPptx ? 'Next Slide' : 'Next Chapter'}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
