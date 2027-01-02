import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ProBadge } from '../../components/ProBadge';
import * as pdfjsLib from 'pdfjs-dist';
import {
  FileText,
  FolderOpen,
  Search,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Trash2,
  Plus,
  StickyNote,
  Highlighter,
  X,
  Upload,
  Printer,
  Share2,
  Edit3,
  Layers,
  Maximize2,
  Minimize2,
  PenTool,
  MoreVertical,
  LayoutGrid,
  List,
  RotateCcw,
  Sun,
  Moon,
  BookOpen,
  AlignLeft,
  Crop,
  Smartphone,
  Eye,
  Ruler,
} from 'lucide-react';
import {
  AppDatabaseState,
  FlashcardItem,
  PDFDocumentRecord,
  PDFProgress,
  PdfAnnotationTool,
  PdfPageAnnotation,
  StudyNote,
} from '../../core/types';
import {
  deletePdfBlob,
  getPdfBlob,
  getPdfCompletionPercent,
  savePdfBlob,
} from '../../core/storage';
import { FlashcardsDeckPanel } from './FlashcardsDeckPanel';
import { NoteStudioPanel } from './NoteStudioPanel';
import { PdfAnnotationToolbar } from './PdfAnnotationToolbar';
import {
  PDF_MAX_ZOOM,
  PDF_MIN_ZOOM,
  PdfPageCanvasEditor,
  PdfReadingTheme,
} from './PdfPageCanvasEditor';
import { PdfCoverThumbnail } from './PdfCoverThumbnail';
import { PdfReflowReader } from './PdfReflowReader';
import { StructuredDocReader } from './StructuredDocReader';
import {
  ParsedStructuredDocument,
  detectDocumentFormat,
  getDocumentMimeType,
  isValidZipHeader,
  parseEpubDocument,
  parsePptxDocument,
} from './documentArchiveParser';
import {
  saveOrShareBlob,
  setKeepScreenOn,
  setNativeScreenOrientation,
} from '../../core/nativeAndroid';
import { exportAnnotatedPdfBytes } from './pdfExportAnnotations';
import { printPdfBytesSafely } from '../../core/pdfPrintHelper';

// Configure local Vite-bundled PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const PDF_THEME_PREF_KEY = 'learvexa_pdf_theme_v1';
const PDF_VIEW_PREF_KEY = 'learvexa_pdf_library_view_v1';
const PDF_READER_PREFS_KEY = 'learvexa_pdf_reader_prefs_v1';
const PDF_MAX_CANVAS_SIDE = 4096;
const PDF_MAX_CANVAS_PIXELS = 8_000_000;
const PDF_BASE_CACHE_MAX_PIXELS = 2_400_000;
const PDF_ZOOM_DEBOUNCE_MS = 120;

function computeSafeCanvasSize(cssW: number, cssH: number, preferredDpr: number) {
  const safeCssW = Math.max(1, cssW);
  const safeCssH = Math.max(1, cssH);
  const sideCap = PDF_MAX_CANVAS_SIDE / Math.max(safeCssW, safeCssH);
  const areaCap = Math.sqrt(PDF_MAX_CANVAS_PIXELS / Math.max(1, safeCssW * safeCssH));
  const safeDpr = Math.max(0.25, Math.min(preferredDpr, 2, sideCap, areaCap));
  return {
    dpr: safeDpr,
    width: Math.max(1, Math.min(PDF_MAX_CANVAS_SIDE, Math.floor(safeCssW * safeDpr))),
    height: Math.max(1, Math.min(PDF_MAX_CANVAS_SIDE, Math.floor(safeCssH * safeDpr))),
  };
}

function releaseCanvasBuffer(canvas: HTMLCanvasElement | null | undefined) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

function isRenderCancelledError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string };
  return (
    e.name === 'RenderingCancelledException' ||
    (typeof e.message === 'string' && e.message.toLowerCase().includes('cancel'))
  );
}

type LibrarySortMode = 'recent' | 'title' | 'progress' | 'size';
type OrientationPref = 'auto' | 'portrait' | 'landscape';
type FormatFilter = 'all' | 'pdf' | 'pptx' | 'epub';

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getUnitLabels(fmt: 'pdf' | 'pptx' | 'epub') {
  if (fmt === 'pptx') return { singular: 'Slide', plural: 'Slides', short: 's.' };
  if (fmt === 'epub') return { singular: 'Chapter', plural: 'Chapters', short: 'ch.' };
  return { singular: 'Page', plural: 'Pages', short: 'p.' };
}

interface StoredReaderPrefs {
  autoCropMargins: boolean;
  brightness: number;
  warmth: number;
  keepAwake: boolean;
  readingRuler: boolean;
  rulerYPercent: number;
  reflowFontSize: number;
  reflowLineHeight: number;
  ttsSpeed: number;
  ttsAutoAdvance: boolean;
}

const DEFAULT_READER_PREFS: StoredReaderPrefs = {
  autoCropMargins: false,
  brightness: 100,
  warmth: 0,
  keepAwake: true,
  readingRuler: false,
  rulerYPercent: 42,
  reflowFontSize: 17,
  reflowLineHeight: 1.65,
  ttsSpeed: 1,
  ttsAutoAdvance: true,
};

function readStoredReaderPrefs(): StoredReaderPrefs {
  try {
    const raw = localStorage.getItem(PDF_READER_PREFS_KEY);
    if (!raw) return DEFAULT_READER_PREFS;
    const parsed = JSON.parse(raw) as Partial<StoredReaderPrefs>;
    return {
      autoCropMargins: Boolean(parsed.autoCropMargins),
      brightness:
        typeof parsed.brightness === 'number'
          ? Math.min(100, Math.max(50, parsed.brightness))
          : 100,
      warmth:
        typeof parsed.warmth === 'number'
          ? Math.min(60, Math.max(0, parsed.warmth))
          : 0,
      keepAwake: typeof parsed.keepAwake === 'boolean' ? parsed.keepAwake : true,
      readingRuler: Boolean(parsed.readingRuler),
      rulerYPercent:
        typeof parsed.rulerYPercent === 'number'
          ? Math.min(85, Math.max(12, parsed.rulerYPercent))
          : 42,
      reflowFontSize:
        typeof parsed.reflowFontSize === 'number'
          ? Math.min(28, Math.max(14, parsed.reflowFontSize))
          : 17,
      reflowLineHeight:
        typeof parsed.reflowLineHeight === 'number'
          ? Math.min(2.0, Math.max(1.4, parsed.reflowLineHeight))
          : 1.65,
      ttsSpeed:
        typeof parsed.ttsSpeed === 'number' && parsed.ttsSpeed >= 0.75 && parsed.ttsSpeed <= 2
          ? parsed.ttsSpeed
          : 1,
      ttsAutoAdvance:
        typeof parsed.ttsAutoAdvance === 'boolean' ? parsed.ttsAutoAdvance : true,
    };
  } catch {
    return DEFAULT_READER_PREFS;
  }
}

function detectSafeContentCropBox(
  sourceCanvas: HTMLCanvasElement
): { sx: number; sy: number; sw: number; sh: number } | null {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  if (w < 40 || h < 40) return null;

  const sampleW = Math.min(220, w);
  const scale = sampleW / w;
  const sampleH = Math.max(20, Math.round(h * scale));

  const probe = document.createElement('canvas');
  probe.width = sampleW;
  probe.height = sampleH;
  const pCtx = probe.getContext('2d', { willReadFrequently: true });
  if (!pCtx) return null;
  pCtx.drawImage(sourceCanvas, 0, 0, sampleW, sampleH);

  let data: Uint8ClampedArray;
  try {
    data = pCtx.getImageData(0, 0, sampleW, sampleH).data;
  } catch {
    return null;
  }

  let minX = sampleW;
  let minY = sampleH;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < sampleH; y++) {
    const rowOff = y * sampleW * 4;
    for (let x = 0; x < sampleW; x++) {
      const i = rowOff + x * 4;
      const a = data[i + 3];
      if (a < 20) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Treat near-white pixels as outer margin
      if (r < 242 || g < 242 || b < 242) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) return null;

  const padX = Math.max(2, Math.round(sampleW * 0.025));
  const padY = Math.max(2, Math.round(sampleH * 0.02));
  const cx0 = Math.max(0, minX - padX);
  const cy0 = Math.max(0, minY - padY);
  const cx1 = Math.min(sampleW, maxX + 1 + padX);
  const cy1 = Math.min(sampleH, maxY + 1 + padY);

  const cwRatio = (cx1 - cx0) / sampleW;
  const chRatio = (cy1 - cy0) / sampleH;

  // Skip crop if margins are already tiny or content looks suspiciously empty
  if (cwRatio < 0.32 || chRatio < 0.25) return null;
  if (cwRatio > 0.94 && chRatio > 0.94) return null;

  return {
    sx: Math.round(cx0 / scale),
    sy: Math.round(cy0 / scale),
    sw: Math.max(20, Math.round((cx1 - cx0) / scale)),
    sh: Math.max(20, Math.round((cy1 - cy0) / scale)),
  };
}

function readStoredTheme(): PdfReadingTheme {
  try {
    const v = localStorage.getItem(PDF_THEME_PREF_KEY);
    if (v === 'sepia' || v === 'night' || v === 'original') return v;
  } catch {
    // Ignore storage errors
  }
  return 'original';
}

function readStoredViewMode(): 'grid' | 'list' {
  try {
    const v = localStorage.getItem(PDF_VIEW_PREF_KEY);
    if (v === 'grid' || v === 'list') return v;
  } catch {
    // Ignore storage errors
  }
  return 'grid';
}

interface PdfLibraryViewProps {
  db: AppDatabaseState;
  focusLockEmbedded?: boolean;
  onAddPdfDocument: (doc: PDFDocumentRecord) => void;
  onRenamePdfDocument?: (docId: string, newTitle: string) => void;
  onDeletePdfDocument: (docId: string) => void;
  onUpdatePdfProgress: (progress: PDFProgress, pagesDelta: number) => void;
  onAddStudyNote: (note: Omit<StudyNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateStudyNote?: (note: StudyNote) => void;
  onDeleteStudyNote?: (noteId: string) => void;
  onSaveFlashcard: (card: FlashcardItem) => void;
  onDeleteFlashcard: (cardId: string) => void;
}

export const PdfLibraryView: React.FC<PdfLibraryViewProps> = ({
  db,
  focusLockEmbedded = false,
  onAddPdfDocument,
  onRenamePdfDocument,
  onDeletePdfDocument,
  onUpdatePdfProgress,
  onAddStudyNote,
  onUpdateStudyNote,
  onDeleteStudyNote,
  onSaveFlashcard,
  onDeleteFlashcard,
}) => {
  const [libraryTab, setLibraryTab] = useState<'pdfs' | 'notes' | 'flashcards'>('pdfs');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<LibrarySortMode>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(readStoredViewMode);
  const [openCardMenuId, setOpenCardMenuId] = useState<string | null>(null);
  const [importSubjectId, setImportSubjectId] = useState(
    db.subjects[0]?.id || 'general'
  );
  const [importError, setImportError] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  // Reader State
  const [activeDoc, setActiveDoc] = useState<PDFDocumentRecord | null>(null);
  const [pdfProxy, setPdfProxy] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [structuredDoc, setStructuredDoc] = useState<ParsedStructuredDocument | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  // Relative zoom multiplier: 1.0 = crisp Fit-to-Width on the active device
  const [zoomScale, setZoomScale] = useState(1.0);
  const [liveZoomPreview, setLiveZoomPreview] = useState<number | null>(null);
  const [showZoomBadge, setShowZoomBadge] = useState(false);
  const [displaySize, setDisplaySize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 400
  );
  const [readingTheme, setReadingTheme] = useState<PdfReadingTheme>(readStoredTheme);
  const [readerMode, setReaderMode] = useState<'pdf' | 'reflow'>('pdf');
  const [readerPrefs, setReaderPrefs] = useState<StoredReaderPrefs>(readStoredReaderPrefs);
  const [orientationPref, setOrientationPref] = useState<OrientationPref>('auto');
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showJumpModal, setShowJumpModal] = useState(false);
  const [jumpInput, setJumpInput] = useState('');
  const [scrubPage, setScrubPage] = useState<number | null>(null);

  const [readerError, setReaderError] = useState('');
  const [pageTextExcerpt, setPageTextExcerpt] = useState('');
  const [highlightInput, setHighlightInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [showSidebarTools, setShowSidebarTools] = useState(false);
  const [showEditToolbar, setShowEditToolbar] = useState(false);
  const [zenReadMode, setZenReadMode] = useState(false);
  const [docTextQuery, setDocTextQuery] = useState('');
  const [textMatches, setTextMatches] = useState<Array<{ page: number; excerpt: string }>>([]);
  const [hasSearchedDoc, setHasSearchedDoc] = useState(false);
  const [searchingDoc, setSearchingDoc] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');

  const readerScrollRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasRenderTick, setCanvasRenderTick] = useState(0);
  const [canvasRecoveryTick, setCanvasRecoveryTick] = useState(0);
  const autoHideTimerRef = useRef<number | null>(null);
  const zoomBadgeTimerRef = useRef<number | null>(null);
  const lastSavedPageRef = useRef<string>('');
  const activeRenderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);
  const renderDebounceTimerRef = useRef<number | null>(null);
  const renderGenRef = useRef(0);
  const prevZoomRef = useRef(1.0);
  const activePdfPageRef = useRef<{
    docId: string;
    pageNum: number;
    page: pdfjsLib.PDFPageProxy;
  } | null>(null);
  const basePageCacheRef = useRef<{
    key: string;
    autoCrop: boolean;
    canvas: HTMLCanvasElement;
    cssW: number;
    cssH: number;
  } | null>(null);
  const prevRenderDepsRef = useRef<{
    docId: string;
    page: number;
    zoom: number;
    readerMode: 'pdf' | 'reflow';
    containerWidth: number;
    autoCrop: boolean;
    editToolbar: boolean;
  }>({
    docId: '',
    page: 0,
    zoom: 1.0,
    readerMode: 'pdf',
    containerWidth: 0,
    autoCrop: false,
    editToolbar: false,
  });

  const cancelActiveRenderTask = useCallback(() => {
    if (renderDebounceTimerRef.current !== null) {
      window.clearTimeout(renderDebounceTimerRef.current);
      renderDebounceTimerRef.current = null;
    }
    const task = activeRenderTaskRef.current;
    activeRenderTaskRef.current = null;
    if (task) {
      try {
        task.cancel();
      } catch {
        // Ignore already-completed task cancellation
      }
    }
  }, []);

  const clearBasePageCache = useCallback(() => {
    if (basePageCacheRef.current) {
      releaseCanvasBuffer(basePageCacheRef.current.canvas);
      basePageCacheRef.current = null;
    }
  }, []);

  const cleanupOutOfViewportPage = useCallback(() => {
    cancelActiveRenderTask();
    renderGenRef.current += 1;
    if (activePdfPageRef.current) {
      try {
        activePdfPageRef.current.page.cleanup();
      } catch {
        // Ignore cleanup errors on destroyed docs
      }
      activePdfPageRef.current = null;
    }
    clearBasePageCache();
  }, [cancelActiveRenderTask, clearBasePageCache]);

  const blitBasePageToVisible = useCallback(
    (expectedKey: string, expectedAutoCrop: boolean, targetCssW?: number, targetCssH?: number) => {
      const cache = basePageCacheRef.current;
      const canvas = canvasRef.current;
      if (!cache || !canvas || cache.key !== expectedKey || cache.autoCrop !== expectedAutoCrop) {
        return false;
      }
      if (cache.canvas.width <= 1 || cache.canvas.height <= 1) return false;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;

      const outW = cache.canvas.width;
      const outH = cache.canvas.height;
      canvas.width = outW;
      canvas.height = outH;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, outW, outH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(cache.canvas, 0, 0, outW, outH);

      const cssW = targetCssW && targetCssW > 0 ? targetCssW : cache.cssW;
      const cssH = targetCssH && targetCssH > 0 ? targetCssH : cache.cssH;
      setDisplaySize((prev) =>
        prev.w === cssW && prev.h === cssH ? prev : { w: cssW, h: cssH }
      );
      setCanvasRenderTick((t) => t + 1);
      return true;
    },
    []
  );

  // Interactive PDF Annotation Editor State
  const [activeTool, setActiveTool] = useState<PdfAnnotationTool>('hand');
  const [activeColor, setActiveColor] = useState<string>('#FACC15');
  const [strokeSize, setStrokeSize] = useState<'thin' | 'medium' | 'thick'>('medium');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [undoStacks, setUndoStacks] = useState<Record<string, PdfPageAnnotation[][]>>({});
  const [redoStacks, setRedoStacks] = useState<Record<string, PdfPageAnnotation[][]>>({});
  const latestProgressRef = useRef(db.pdfProgress);
  latestProgressRef.current = db.pdfProgress;

  const updateReadingTheme = (next: PdfReadingTheme) => {
    setReadingTheme(next);
    try {
      localStorage.setItem(PDF_THEME_PREF_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const updateViewMode = (next: 'grid' | 'list') => {
    setViewMode(next);
    try {
      localStorage.setItem(PDF_VIEW_PREF_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const updateReaderPrefs = useCallback((patch: Partial<StoredReaderPrefs>) => {
    setReaderPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(PDF_READER_PREFS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleSetOrientation = useCallback((next: OrientationPref) => {
    setOrientationPref(next);
    void setNativeScreenOrientation(next);
  }, []);

  const flashZoomBadge = useCallback(() => {
    setShowZoomBadge(true);
    if (zoomBadgeTimerRef.current !== null) {
      window.clearTimeout(zoomBadgeTimerRef.current);
    }
    zoomBadgeTimerRef.current = window.setTimeout(() => {
      setShowZoomBadge(false);
    }, 1100);
  }, []);

  const applyZoom = useCallback(
    (next: number) => {
      const clamped = Math.min(PDF_MAX_ZOOM, Math.max(PDF_MIN_ZOOM, +next.toFixed(2)));
      setZoomScale(clamped);
      if (clamped <= 1.02 && readerScrollRef.current) {
        readerScrollRef.current.scrollTo({ top: 0, left: 0 });
      }
      flashZoomBadge();
    },
    [flashZoomBadge]
  );

  const handleDoubleTapZoom = useCallback(() => {
    applyZoom(zoomScale > 1.15 ? 1.0 : 1.85);
  }, [applyZoom, zoomScale]);

  // Close 3-dot card menu when clicking anywhere outside
  useEffect(() => {
    if (!openCardMenuId) return;
    const onOutside = () => {
      setOpenCardMenuId(null);
      setConfirmDeleteDocId(null);
    };
    window.addEventListener('click', onOutside);
    return () => window.removeEventListener('click', onOutside);
  }, [openCardMenuId]);

  // Keep screen awake while actively reading a PDF document (respects user toggle)
  useEffect(() => {
    if (!activeDoc) return;
    void setKeepScreenOn(readerPrefs.keepAwake);
    return () => {
      void setKeepScreenOn(false);
    };
  }, [activeDoc?.id, readerPrefs.keepAwake]);

  // Reset orientation lock cleanly when exiting reader or unmounting
  useEffect(() => {
    if (!activeDoc) return;
    return () => {
      void setNativeScreenOrientation('auto');
      setOrientationPref('auto');
    };
  }, [activeDoc?.id]);

  // Intercept Android back gesture/button so Reader pops back to PDF Library cleanly
  useEffect(() => {
    if (!activeDoc) return;
    const onBackIntercept = (e: Event) => {
      if (showJumpModal) {
        e.preventDefault();
        setShowJumpModal(false);
      } else if (showMoreMenu) {
        e.preventDefault();
        setShowMoreMenu(false);
      } else if (showSidebarTools) {
        e.preventDefault();
        setShowSidebarTools(false);
      } else if (showEditToolbar) {
        e.preventDefault();
        setShowEditToolbar(false);
        setActiveTool('hand');
      } else {
        e.preventDefault();
        cleanupOutOfViewportPage();
        releaseCanvasBuffer(canvasRef.current);
        setActiveDoc(null);
        setPdfProxy((prev) => {
          if (prev) void prev.cleanup().catch(() => {});
          return null;
        });
        setStructuredDoc(null);
        setZenReadMode(false);
        setReaderMode('pdf');
        setControlsVisible(true);
        setZoomScale(1.0);
        prevZoomRef.current = 1.0;
        setScrubPage(null);
        setDisplaySize({ w: 0, h: 0 });
      }
    };
    window.addEventListener('learvexa:back-intercept', onBackIntercept);
    return () => window.removeEventListener('learvexa:back-intercept', onBackIntercept);
  }, [
    activeDoc,
    showJumpModal,
    showMoreMenu,
    showSidebarTools,
    showEditToolbar,
    cleanupOutOfViewportPage,
  ]);

  // Recover base page if Android WebView evicted canvas buffer while backgrounded
  useEffect(() => {
    if (!activeDoc || !pdfProxy || readerMode !== 'pdf') return;
    const recoverIfBlank = () => {
      if (document.visibilityState === 'hidden') {
        cancelActiveRenderTask();
        return;
      }
      const canvas = canvasRef.current;
      const pageKey = `${activeDoc.id}:${currentPage}`;
      const useMarginCrop = readerPrefs.autoCropMargins && !showEditToolbar;
      if (!canvas || canvas.width <= 1 || canvas.height <= 1) {
        if (!blitBasePageToVisible(pageKey, useMarginCrop)) {
          setCanvasRecoveryTick((t) => t + 1);
        }
      }
    };
    document.addEventListener('visibilitychange', recoverIfBlank);
    window.addEventListener('pageshow', recoverIfBlank);
    return () => {
      document.removeEventListener('visibilitychange', recoverIfBlank);
      window.removeEventListener('pageshow', recoverIfBlank);
    };
  }, [
    activeDoc?.id,
    pdfProxy,
    readerMode,
    currentPage,
    readerPrefs.autoCropMargins,
    showEditToolbar,
    cancelActiveRenderTask,
    blitBasePageToVisible,
  ]);

  // Clean up timers, pending render tasks, and offscreen buffers on unmount
  useEffect(() => {
    return () => {
      if (autoHideTimerRef.current !== null) window.clearTimeout(autoHideTimerRef.current);
      if (zoomBadgeTimerRef.current !== null) window.clearTimeout(zoomBadgeTimerRef.current);
      cleanupOutOfViewportPage();
      releaseCanvasBuffer(canvasRef.current);
    };
  }, [cleanupOutOfViewportPage]);

  // Measure active reader container width cleanly (so 100% = crisp Fit-to-Width on every screen)
  useEffect(() => {
    if (!activeDoc) return;
    const el = readerScrollRef.current;
    const measure = () => {
      if (readerScrollRef.current) {
        const cw = readerScrollRef.current.clientWidth;
        if (cw > 120) setContainerWidth(cw);
      } else {
        setContainerWidth(window.innerWidth);
      }
    };
    measure();
    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(el);
    }
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [activeDoc?.id, zenReadMode]);

  // Auto-hide immersive controls after brief inactivity when reading cleanly
  const resetAutoHide = useCallback(() => {
    if (autoHideTimerRef.current !== null) {
      window.clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
    if (
      !zenReadMode ||
      !controlsVisible ||
      showEditToolbar ||
      showSidebarTools ||
      showMoreMenu ||
      showJumpModal ||
      scrubPage !== null
    ) {
      return;
    }
    autoHideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 4000);
  }, [
    zenReadMode,
    controlsVisible,
    showEditToolbar,
    showSidebarTools,
    showMoreMenu,
    showJumpModal,
    scrubPage,
  ]);

  useEffect(() => {
    resetAutoHide();
    return () => {
      if (autoHideTimerRef.current !== null) {
        window.clearTimeout(autoHideTimerRef.current);
      }
    };
  }, [resetAutoHide]);

  // PC Keyboard Navigation (ArrowLeft/Right, PageUp/Down, +/-/0 zoom, Escape)
  useEffect(() => {
    const maxPages = pdfProxy?.numPages ?? structuredDoc?.sections.length ?? 0;
    if (!activeDoc || maxPages === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        setCurrentPage((p) => Math.min(maxPages, p + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setCurrentPage((p) => Math.max(1, p - 1));
      } else if (pdfProxy && (e.key === '+' || e.key === '=')) {
        e.preventDefault();
        applyZoom(zoomScale + 0.15);
      } else if (pdfProxy && (e.key === '-' || e.key === '_')) {
        e.preventDefault();
        applyZoom(zoomScale - 0.15);
      } else if (pdfProxy && e.key === '0') {
        e.preventDefault();
        applyZoom(1.0);
      } else if (e.key === 'Escape') {
        if (showJumpModal) {
          setShowJumpModal(false);
        } else if (showMoreMenu) {
          setShowMoreMenu(false);
        } else if (showSidebarTools) {
          setShowSidebarTools(false);
        } else if (zenReadMode) {
          setZenReadMode(false);
          setControlsVisible(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeDoc,
    pdfProxy,
    structuredDoc,
    showSidebarTools,
    showMoreMenu,
    showJumpModal,
    zenReadMode,
    zoomScale,
    applyZoom,
  ]);

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setImportError('');
    setIsImporting(true);

    try {
      for (const file of Array.from(files)) {
        const lowerName = file.name.toLowerCase();
        if (lowerName.endsWith('.ppt') && !lowerName.endsWith('.pptx')) {
          setImportError(
            `"${file.name}" uses the old binary .ppt format. Please save it as .pptx or .pdf and import again.`
          );
          continue;
        }

        const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
        const isPptx = lowerName.endsWith('.pptx');
        const isEpub = lowerName.endsWith('.epub');

        if (!isPdf && !isPptx && !isEpub) {
          setImportError(
            `Skipped "${file.name}": only .pdf, .pptx, and .epub files are supported.`
          );
          continue;
        }

        const buffer = await file.arrayBuffer();
        const nowIso = new Date().toISOString();

        if (isPdf) {
          const headerBytes = new Uint8Array(buffer.slice(0, 5));
          const headerStr = String.fromCharCode(...headerBytes);
          if (!headerStr.startsWith('%PDF-')) {
            setImportError(`"${file.name}" failed local PDF header validation.`);
            continue;
          }

          const loadingTask = pdfjsLib.getDocument({ data: buffer.slice(0) });
          const doc = await loadingTask.promise;
          const totalPages = doc.numPages;
          await doc.cleanup().catch(() => {});
          await loadingTask.destroy().catch(() => {});
          const docId = `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

          await savePdfBlob(docId, buffer);

          onAddPdfDocument({
            id: docId,
            title: file.name.replace(/\.pdf$/i, ''),
            fileName: file.name,
            fileSizeBytes: file.size,
            subjectId: importSubjectId,
            totalPages,
            addedAt: nowIso,
            lastOpenedAt: nowIso,
            hasLocalBlob: true,
            docFormat: 'pdf',
          });
        } else if (isPptx) {
          if (!isValidZipHeader(buffer)) {
            setImportError(`"${file.name}" failed local .pptx validation.`);
            continue;
          }
          const parsed = await parsePptxDocument(
            buffer.slice(0),
            file.name.replace(/\.pptx$/i, '')
          );
          const docId = `pptx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          await savePdfBlob(docId, buffer);
          onAddPdfDocument({
            id: docId,
            title: parsed.title,
            fileName: file.name,
            fileSizeBytes: file.size,
            subjectId: importSubjectId,
            totalPages: Math.max(1, parsed.sections.length),
            addedAt: nowIso,
            lastOpenedAt: nowIso,
            hasLocalBlob: true,
            docFormat: 'pptx',
          });
        } else if (isEpub) {
          if (!isValidZipHeader(buffer)) {
            setImportError(`"${file.name}" failed local .epub validation.`);
            continue;
          }
          const parsed = await parseEpubDocument(
            buffer.slice(0),
            file.name.replace(/\.epub$/i, '')
          );
          const docId = `epub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          await savePdfBlob(docId, buffer);
          onAddPdfDocument({
            id: docId,
            title: parsed.title,
            fileName: file.name,
            fileSizeBytes: file.size,
            subjectId: importSubjectId,
            totalPages: Math.max(1, parsed.sections.length),
            addedAt: nowIso,
            lastOpenedAt: nowIso,
            hasLocalBlob: true,
            docFormat: 'epub',
          });
        }
      }
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Failed to import local document.'
      );
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  const closeReader = useCallback(() => {
    cleanupOutOfViewportPage();
    releaseCanvasBuffer(canvasRef.current);
    setActiveDoc(null);
    setPdfProxy((prev) => {
      if (prev) void prev.cleanup().catch(() => {});
      return null;
    });
    setStructuredDoc(null);
    setActiveTool('hand');
    setShowEditToolbar(false);
    setShowSidebarTools(false);
    setShowMoreMenu(false);
    setShowJumpModal(false);
    setZenReadMode(false);
    setReaderMode('pdf');
    setControlsVisible(true);
    setZoomScale(1.0);
    prevZoomRef.current = 1.0;
    setScrubPage(null);
    setDisplaySize({ w: 0, h: 0 });
    setDocTextQuery('');
    setTextMatches([]);
    setHasSearchedDoc(false);
    setHighlightInput('');
    setNoteInput('');
    setPageTextExcerpt('');
    void setKeepScreenOn(false);
    void setNativeScreenOrientation('auto');
    setOrientationPref('auto');
  }, [cleanupOutOfViewportPage]);

  const openReader = async (docRecord: PDFDocumentRecord) => {
    setReaderError('');
    setOpenCardMenuId(null);
    setConfirmDeleteDocId(null);
    setDocTextQuery('');
    setTextMatches([]);
    setHasSearchedDoc(false);
    setHighlightInput('');
    setNoteInput('');
    setPageTextExcerpt('');
    const fmt = detectDocumentFormat(docRecord.fileName, docRecord.docFormat);
    try {
      const blobBuffer = await getPdfBlob(docRecord.id);
      if (!blobBuffer) {
        setReaderError(
          'This file is not available on this device. Please re-import it.'
        );
        return;
      }
      const savedProgress = db.pdfProgress[docRecord.id];

      if (fmt === 'pptx' || fmt === 'epub') {
        const parsed =
          fmt === 'pptx'
            ? await parsePptxDocument(blobBuffer.slice(0), docRecord.title)
            : await parseEpubDocument(blobBuffer.slice(0), docRecord.title);
        const startPage = Math.min(
          Math.max(1, parsed.sections.length),
          Math.max(1, savedProgress?.lastReadPage || 1)
        );
        lastSavedPageRef.current = `${docRecord.id}:${startPage}`;
        setPdfProxy((prev) => {
          if (prev) void prev.cleanup().catch(() => {});
          return null;
        });
        setStructuredDoc(parsed);
        setActiveDoc(docRecord);
        setCurrentPage(startPage);
        setPageTextExcerpt(
          (parsed.sections[startPage - 1]?.plainText || '').slice(0, 320)
        );
        setZoomScale(1.0);
        setControlsVisible(true);
        setShowMoreMenu(false);
        setShowJumpModal(false);
        setZenReadMode(typeof window !== 'undefined' && window.innerWidth < 768);
        return;
      }

      const loaded = await pdfjsLib.getDocument({ data: blobBuffer.slice(0) }).promise;
      const startPage = Math.min(
        loaded.numPages,
        Math.max(1, savedProgress?.lastReadPage || 1)
      );
      lastSavedPageRef.current = `${docRecord.id}:${startPage}`;
      setStructuredDoc(null);
      setPdfProxy((prev) => {
        if (prev) void prev.cleanup().catch(() => {});
        return loaded;
      });
      setActiveDoc(docRecord);
      setCurrentPage(startPage);
      setZoomScale(1.0);
      setControlsVisible(true);
      setShowMoreMenu(false);
      setShowJumpModal(false);
      // Open straight into true immersive full-screen reader on phone viewports
      setZenReadMode(typeof window !== 'undefined' && window.innerWidth < 768);
    } catch (err) {
      setReaderError(
        err instanceof Error ? err.message : 'Unable to open local document.'
      );
    }
  };

  // Cancellable, debounced, double-buffered PDF page render with base-page cache & tile cleanup
  useEffect(() => {
    if (!pdfProxy || !activeDoc || readerMode !== 'pdf') return;
    const docId = activeDoc.id;
    const pageKey = `${docId}:${currentPage}`;
    const useMarginCrop = readerPrefs.autoCropMargins && !showEditToolbar;
    const prev = prevRenderDepsRef.current;

    const pageOrDocChanged = prev.docId !== docId || prev.page !== currentPage;
    const modeOrLayoutChanged =
      prev.readerMode !== readerMode ||
      Math.abs(prev.containerWidth - containerWidth) > 2 ||
      prev.autoCrop !== useMarginCrop ||
      prev.editToolbar !== showEditToolbar;
    const onlyZoomChanged =
      !pageOrDocChanged && !modeOrLayoutChanged && prev.zoom !== zoomScale;

    prevRenderDepsRef.current = {
      docId,
      page: currentPage,
      zoom: zoomScale,
      readerMode,
      containerWidth,
      autoCrop: useMarginCrop,
      editToolbar: showEditToolbar,
    };

    // Cancel any stale in-flight render task immediately so two tasks never fight over one canvas
    cancelActiveRenderTask();
    const myGen = ++renderGenRef.current;
    let cancelled = false;

    // Clean up out-of-viewport cached page/tiles when navigating to a different page or doc
    if (pageOrDocChanged) {
      if (
        activePdfPageRef.current &&
        (activePdfPageRef.current.docId !== docId ||
          activePdfPageRef.current.pageNum !== currentPage)
      ) {
        try {
          activePdfPageRef.current.page.cleanup();
        } catch {
          // Ignore cleanup errors on destroyed docs
        }
        activePdfPageRef.current = null;
      }
      clearBasePageCache();
    }

    // Re-attach cached base page instantly when returning to 100% or returning from reflow view
    if (
      Math.abs(zoomScale - 1.0) < 0.01 &&
      !pageOrDocChanged &&
      !modeOrLayoutChanged &&
      basePageCacheRef.current?.key === pageKey &&
      basePageCacheRef.current.autoCrop === useMarginCrop
    ) {
      const blitted = blitBasePageToVisible(pageKey, useMarginCrop);
      prevZoomRef.current = zoomScale;
      if (readerScrollRef.current) {
        readerScrollRef.current.scrollTo({ top: 0, left: 0 });
      }
      if (blitted) return;
    }

    // If canvas was remounted (e.g. reflow -> pdf) and base cache matches, attach it immediately while crisp render runs
    if (
      canvasRef.current &&
      (canvasRef.current.width <= 1 || canvasRef.current.height <= 1) &&
      basePageCacheRef.current?.key === pageKey &&
      basePageCacheRef.current.autoCrop === useMarginCrop
    ) {
      blitBasePageToVisible(pageKey, useMarginCrop);
    }

    const executeRender = async () => {
      let scratch: HTMLCanvasElement | null = null;
      try {
        const page = await pdfProxy.getPage(currentPage);
        if (cancelled || myGen !== renderGenRef.current) return;

        activePdfPageRef.current = { docId, pageNum: currentPage, page };

        const baseViewport = page.getViewport({ scale: 1 });
        const horizontalPad = containerWidth < 640 ? 12 : 36;
        const maxFitWidth = containerWidth >= 1024 ? 980 : containerWidth - horizontalPad;
        const targetFitWidth = Math.max(
          240,
          Math.min(containerWidth - horizontalPad, maxFitWidth)
        );
        const fitScale = targetFitWidth / Math.max(1, baseViewport.width);

        const cssScale = fitScale * zoomScale;
        const displayViewport = page.getViewport({ scale: cssScale });
        const rawCssW = Math.max(1, Math.round(displayViewport.width));
        const rawCssH = Math.max(1, Math.round(displayViewport.height));

        const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
        const safeRender = computeSafeCanvasSize(rawCssW, rawCssH, rawDpr);
        const renderViewport = page.getViewport({ scale: cssScale * safeRender.dpr });

        // Render offscreen first so the visible canvas is NEVER wiped blank/black mid-render
        scratch = document.createElement('canvas');
        scratch.width = Math.max(1, Math.min(PDF_MAX_CANVAS_SIDE, Math.floor(renderViewport.width)));
        scratch.height = Math.max(1, Math.min(PDF_MAX_CANVAS_SIDE, Math.floor(renderViewport.height)));
        const sCtx = scratch.getContext('2d', { alpha: false });
        if (!sCtx) return;

        sCtx.fillStyle = '#FFFFFF';
        sCtx.fillRect(0, 0, scratch.width, scratch.height);

        const task = page.render({
          canvasContext: sCtx,
          viewport: renderViewport,
          canvas: scratch,
          background: '#FFFFFF',
        });
        activeRenderTaskRef.current = task;
        await task.promise;
        if (activeRenderTaskRef.current === task) {
          activeRenderTaskRef.current = null;
        }
        if (cancelled || myGen !== renderGenRef.current) return;

        const visibleCanvas = canvasRef.current;
        if (!visibleCanvas) return;
        const vCtx = visibleCanvas.getContext('2d', { alpha: false });
        if (!vCtx) return;

        let finalCssW = rawCssW;
        let finalCssH = rawCssH;

        if (useMarginCrop) {
          const crop = detectSafeContentCropBox(scratch);
          if (crop) {
            finalCssW = rawCssW;
            finalCssH = Math.max(1, Math.round((crop.sh / crop.sw) * finalCssW));
            const outSize = computeSafeCanvasSize(finalCssW, finalCssH, rawDpr);
            visibleCanvas.width = outSize.width;
            visibleCanvas.height = outSize.height;
            vCtx.fillStyle = '#FFFFFF';
            vCtx.fillRect(0, 0, visibleCanvas.width, visibleCanvas.height);
            vCtx.imageSmoothingEnabled = true;
            vCtx.imageSmoothingQuality = 'high';
            vCtx.drawImage(
              scratch,
              crop.sx,
              crop.sy,
              crop.sw,
              crop.sh,
              0,
              0,
              visibleCanvas.width,
              visibleCanvas.height
            );
          } else {
            visibleCanvas.width = scratch.width;
            visibleCanvas.height = scratch.height;
            vCtx.fillStyle = '#FFFFFF';
            vCtx.fillRect(0, 0, visibleCanvas.width, visibleCanvas.height);
            vCtx.drawImage(scratch, 0, 0);
          }
        } else {
          visibleCanvas.width = scratch.width;
          visibleCanvas.height = scratch.height;
          vCtx.fillStyle = '#FFFFFF';
          vCtx.fillRect(0, 0, visibleCanvas.width, visibleCanvas.height);
          vCtx.drawImage(scratch, 0, 0);
        }

        // Snapshot lightweight base page (at 100% or first load of this page) for instant 100% return & recovery
        const shouldSnapshotBase =
          Math.abs(zoomScale - 1.0) < 0.01 ||
          !basePageCacheRef.current ||
          basePageCacheRef.current.key !== pageKey ||
          basePageCacheRef.current.autoCrop !== useMarginCrop;
        if (shouldSnapshotBase) {
          const baseScale = Math.min(
            1,
            Math.sqrt(
              PDF_BASE_CACHE_MAX_PIXELS /
                Math.max(1, visibleCanvas.width * visibleCanvas.height)
            )
          );
          const bw = Math.max(1, Math.floor(visibleCanvas.width * baseScale));
          const bh = Math.max(1, Math.floor(visibleCanvas.height * baseScale));
          const cacheCanvas = document.createElement('canvas');
          cacheCanvas.width = bw;
          cacheCanvas.height = bh;
          const cCtx = cacheCanvas.getContext('2d', { alpha: false });
          if (cCtx) {
            cCtx.fillStyle = '#FFFFFF';
            cCtx.fillRect(0, 0, bw, bh);
            cCtx.imageSmoothingEnabled = true;
            cCtx.imageSmoothingQuality = 'high';
            cCtx.drawImage(visibleCanvas, 0, 0, bw, bh);
            clearBasePageCache();
            basePageCacheRef.current = {
              key: pageKey,
              autoCrop: useMarginCrop,
              canvas: cacheCanvas,
              cssW: Math.round(finalCssW / Math.max(0.1, zoomScale)),
              cssH: Math.round(finalCssH / Math.max(0.1, zoomScale)),
            };
          } else {
            releaseCanvasBuffer(cacheCanvas);
          }
        }

        setDisplaySize((prevSize) =>
          prevSize.w === finalCssW && prevSize.h === finalCssH
            ? prevSize
            : { w: finalCssW, h: finalCssH }
        );

        // Clamp horizontal scroll cleanly when zooming out so viewport never sits over blank space
        const scroller = readerScrollRef.current;
        if (scroller && zoomScale < prevZoomRef.current) {
          if (zoomScale <= 1.02) {
            scroller.scrollTo({ top: scroller.scrollTop, left: 0 });
          } else {
            const maxLeft = Math.max(0, finalCssW - scroller.clientWidth + 48);
            if (scroller.scrollLeft > maxLeft) {
              scroller.scrollLeft = maxLeft;
            }
          }
        }
        prevZoomRef.current = zoomScale;

        setCanvasRenderTick((t) => t + 1);

        if (pageOrDocChanged || !pageTextExcerpt) {
          const textContent = await page.getTextContent();
          if (!cancelled && myGen === renderGenRef.current) {
            const snippet = textContent.items
              .map((item) => ('str' in item ? item.str : ''))
              .join(' ')
              .slice(0, 320);
            setPageTextExcerpt(snippet);
          }
        }
      } catch (err) {
        if (cancelled || myGen !== renderGenRef.current || isRenderCancelledError(err)) {
          return;
        }
        // Fallback: re-attach cached base page if visible canvas is blank after an unexpected error
        const vCanvas = canvasRef.current;
        if (!vCanvas || vCanvas.width <= 1 || vCanvas.height <= 1) {
          blitBasePageToVisible(pageKey, useMarginCrop);
        }
      } finally {
        releaseCanvasBuffer(scratch);
      }
    };

    const delayMs =
      onlyZoomChanged && Math.abs(zoomScale - 1.0) >= 0.01 ? PDF_ZOOM_DEBOUNCE_MS : 0;

    if (delayMs > 0) {
      renderDebounceTimerRef.current = window.setTimeout(() => {
        renderDebounceTimerRef.current = null;
        if (!cancelled && myGen === renderGenRef.current) {
          void executeRender();
        }
      }, delayMs);
    } else {
      void executeRender();
    }

    return () => {
      cancelled = true;
      cancelActiveRenderTask();
    };
  }, [
    pdfProxy,
    currentPage,
    zoomScale,
    containerWidth,
    activeDoc?.id,
    readerMode,
    readerPrefs.autoCropMargins,
    showEditToolbar,
    canvasRecoveryTick,
    cancelActiveRenderTask,
    clearBasePageCache,
    blitBasePageToVisible,
  ]);

  // Persist last-read page/slide/chapter cleanly ONLY when page/doc changes
  useEffect(() => {
    if (!activeDoc || (!pdfProxy && !structuredDoc)) return;
    if (structuredDoc) {
      setPageTextExcerpt(
        (structuredDoc.sections[currentPage - 1]?.plainText || '').slice(0, 320)
      );
    }
    const key = `${activeDoc.id}:${currentPage}`;
    if (lastSavedPageRef.current === key) return;
    lastSavedPageRef.current = key;

    const existing = latestProgressRef.current[activeDoc.id] || {
      documentId: activeDoc.id,
      lastReadPage: 1,
      bookmarks: [],
      highlights: [],
      annotations: {},
      pagesReadCount: 0,
      updatedAt: new Date().toISOString(),
    };
    const isNewPageAdvance = currentPage !== existing.lastReadPage;
    onUpdatePdfProgress(
      {
        ...existing,
        lastReadPage: currentPage,
        pagesReadCount: isNewPageAdvance
          ? existing.pagesReadCount + 1
          : existing.pagesReadCount,
        updatedAt: new Date().toISOString(),
      },
      isNewPageAdvance ? 1 : 0
    );
  }, [activeDoc, pdfProxy, structuredDoc, currentPage, onUpdatePdfProgress]);

  // Reset horizontal scroll neatly to top-left when flipping pages while zoomed near fit-width
  useEffect(() => {
    if (!activeDoc || !readerScrollRef.current) return;
    readerScrollRef.current.scrollTo({ top: 0, left: 0 });
  }, [currentPage, activeDoc?.id]);

  const handleToggleBookmark = () => {
    if (!activeDoc) return;
    const existing = db.pdfProgress[activeDoc.id] || {
      documentId: activeDoc.id,
      lastReadPage: currentPage,
      bookmarks: [],
      highlights: [],
      pagesReadCount: 1,
      updatedAt: new Date().toISOString(),
    };
    const hasBm = existing.bookmarks.includes(currentPage);
    const nextBookmarks = hasBm
      ? existing.bookmarks.filter((p) => p !== currentPage)
      : [...existing.bookmarks, currentPage].sort((a, b) => a - b);
    onUpdatePdfProgress(
      { ...existing, bookmarks: nextBookmarks, updatedAt: new Date().toISOString() },
      0
    );
  };

  const handleSaveHighlight = () => {
    if (!activeDoc || !highlightInput.trim()) return;
    const existing = db.pdfProgress[activeDoc.id] || {
      documentId: activeDoc.id,
      lastReadPage: currentPage,
      bookmarks: [],
      highlights: [],
      pagesReadCount: 1,
      updatedAt: new Date().toISOString(),
    };
    const nextHighlights = [
      {
        id: `hl_${Date.now()}`,
        page: currentPage,
        text: highlightInput.trim(),
        createdAt: new Date().toISOString(),
      },
      ...existing.highlights,
    ];
    onUpdatePdfProgress(
      { ...existing, highlights: nextHighlights, updatedAt: new Date().toISOString() },
      0
    );
    setHighlightInput('');
  };

  const handleSavePageNote = () => {
    if (!activeDoc || !noteInput.trim()) return;
    onAddStudyNote({
      subjectId: activeDoc.subjectId,
      documentId: activeDoc.id,
      pageNumber: currentPage,
      title: `${activeDoc.title} · Page ${currentPage}`,
      content: noteInput.trim(),
    });
    setNoteInput('');
  };

  const handleRemoveDocument = async (docId: string) => {
    setOpenCardMenuId(null);
    setConfirmDeleteDocId(null);
    await deletePdfBlob(docId).catch(() => {});
    onDeletePdfDocument(docId);
    if (activeDoc?.id === docId) {
      closeReader();
    }
  };

  const handleSearchInsidePdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!pdfProxy && !structuredDoc) || !docTextQuery.trim()) {
      setTextMatches([]);
      setHasSearchedDoc(false);
      return;
    }
    setSearchingDoc(true);
    setHasSearchedDoc(true);
    const q = docTextQuery.trim().toLowerCase();
    const hits: Array<{ page: number; excerpt: string }> = [];
    try {
      if (structuredDoc) {
        for (const section of structuredDoc.sections) {
          const fullText = section.plainText || '';
          const idx = fullText.toLowerCase().indexOf(q);
          if (idx >= 0) {
            const start = Math.max(0, idx - 35);
            const end = Math.min(fullText.length, idx + q.length + 55);
            hits.push({
              page: section.index,
              excerpt: fullText.slice(start, end).trim(),
            });
          }
        }
        setTextMatches(hits);
        return;
      }

      if (!pdfProxy) return;
      for (let p = 1; p <= pdfProxy.numPages; p++) {
        const page = await pdfProxy.getPage(p);
        const content = await page.getTextContent();
        const fullText = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ');
        const idx = fullText.toLowerCase().indexOf(q);
        if (idx >= 0) {
          const start = Math.max(0, idx - 35);
          const end = Math.min(fullText.length, idx + q.length + 55);
          hits.push({ page: p, excerpt: fullText.slice(start, end).trim() });
        }
      }
      setTextMatches(hits);
    } finally {
      setSearchingDoc(false);
    }
  };

  const handleShareOrPrintDoc = async (doc: PDFDocumentRecord, action: 'print' | 'share') => {
    setOpenCardMenuId(null);
    const buf = await getPdfBlob(doc.id);
    if (!buf) {
      setReaderError('Local document file missing.');
      return;
    }
    const fmt = detectDocumentFormat(doc.fileName, doc.docFormat);
    const mime = getDocumentMimeType(fmt);

    if (action === 'print' && fmt === 'pdf') {
      const annotationsMap = db.pdfProgress[doc.id]?.annotations || {};
      const hasMarks = Object.values(annotationsMap).some((arr) => arr && arr.length > 0);
      const printableBytes = hasMarks
        ? await exportAnnotatedPdfBytes(buf, annotationsMap)
        : buf;
      const ok = await printPdfBytesSafely(printableBytes, doc.title);
      if (!ok) {
        const safeBytes = new Uint8Array(
          printableBytes instanceof ArrayBuffer
            ? printableBytes
            : new Uint8Array(printableBytes)
        );
        const fallbackBlob = new Blob([safeBytes], { type: 'application/pdf' });
        await saveOrShareBlob(fallbackBlob, doc.fileName, {
          title: doc.title,
          share: true,
        });
      }
      return;
    }

    const blob = new Blob([buf], { type: mime });
    await saveOrShareBlob(blob, doc.fileName, {
      title: doc.title,
      share: true,
    });
  };

  const getActiveProgress = (): PDFProgress => {
    if (!activeDoc) {
      return {
        documentId: '',
        lastReadPage: 1,
        bookmarks: [],
        highlights: [],
        annotations: {},
        pagesReadCount: 0,
        updatedAt: new Date().toISOString(),
      };
    }
    return (
      db.pdfProgress[activeDoc.id] || {
        documentId: activeDoc.id,
        lastReadPage: currentPage,
        bookmarks: [],
        highlights: [],
        annotations: {},
        pagesReadCount: 1,
        updatedAt: new Date().toISOString(),
      }
    );
  };

  const commitPageAnnotations = (
    nextList: PdfPageAnnotation[],
    pushUndo = true
  ) => {
    if (!activeDoc) return;
    const existing = getActiveProgress();
    const currentMap = existing.annotations || {};
    const prevList = currentMap[currentPage] || [];
    const stackKey = `${activeDoc.id}_${currentPage}`;

    if (pushUndo) {
      setUndoStacks((prev) => ({
        ...prev,
        [stackKey]: [...(prev[stackKey] || []).slice(-24), prevList],
      }));
      setRedoStacks((prev) => ({
        ...prev,
        [stackKey]: [],
      }));
    }

    onUpdatePdfProgress(
      {
        ...existing,
        annotations: {
          ...currentMap,
          [currentPage]: nextList,
        },
        updatedAt: new Date().toISOString(),
      },
      0
    );
  };

  const handleUndoAnnotation = () => {
    if (!activeDoc) return;
    const stackKey = `${activeDoc.id}_${currentPage}`;
    const undoList = undoStacks[stackKey] || [];
    if (undoList.length === 0) return;

    const previousSnapshot = undoList[undoList.length - 1];
    const currentList = getActiveProgress().annotations?.[currentPage] || [];

    setUndoStacks((prev) => ({
      ...prev,
      [stackKey]: undoList.slice(0, -1),
    }));
    setRedoStacks((prev) => ({
      ...prev,
      [stackKey]: [...(prev[stackKey] || []), currentList],
    }));

    commitPageAnnotations(previousSnapshot, false);
  };

  const handleRedoAnnotation = () => {
    if (!activeDoc) return;
    const stackKey = `${activeDoc.id}_${currentPage}`;
    const redoList = redoStacks[stackKey] || [];
    if (redoList.length === 0) return;

    const nextSnapshot = redoList[redoList.length - 1];
    const currentList = getActiveProgress().annotations?.[currentPage] || [];

    setRedoStacks((prev) => ({
      ...prev,
      [stackKey]: redoList.slice(0, -1),
    }));
    setUndoStacks((prev) => ({
      ...prev,
      [stackKey]: [...(prev[stackKey] || []), currentList],
    }));

    commitPageAnnotations(nextSnapshot, false);
  };

  const handleDeleteHighlight = (highlightId: string) => {
    if (!activeDoc) return;
    const existing = getActiveProgress();
    onUpdatePdfProgress(
      {
        ...existing,
        highlights: existing.highlights.filter((h) => h.id !== highlightId),
        updatedAt: new Date().toISOString(),
      },
      0
    );
  };

  const handleExportEditedPdf = async () => {
    if (!activeDoc) return;
    setReaderError('');
    setIsExportingPdf(true);
    try {
      const originalBuf = await getPdfBlob(activeDoc.id);
      if (!originalBuf) {
        setReaderError('Original local PDF file not found in storage.');
        return;
      }
      const annotationsMap = db.pdfProgress[activeDoc.id]?.annotations || {};
      const editedBytes = await exportAnnotatedPdfBytes(
        originalBuf,
        annotationsMap
      );
      const safeBytes = new Uint8Array(editedBytes);
      const blob = new Blob([safeBytes], { type: 'application/pdf' });
      const baseName = activeDoc.fileName.replace(/\.pdf$/i, '');
      await saveOrShareBlob(blob, `${baseName}_edited.pdf`, {
        title: `${activeDoc.title} (Annotated)`,
        share: true,
      });
    } catch (err) {
      setReaderError(
        err instanceof Error
          ? err.message
          : 'Failed to export annotated PDF.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const availableFormats = useMemo(() => {
    const set = new Set<'pdf' | 'pptx' | 'epub'>();
    for (const d of db.pdfDocuments) {
      set.add(detectDocumentFormat(d.fileName, d.docFormat));
    }
    return set;
  }, [db.pdfDocuments]);

  const hasGeneralDocs = useMemo(
    () => db.pdfDocuments.some((d) => !d.subjectId || d.subjectId === 'general'),
    [db.pdfDocuments]
  );

  const filteredDocs = useMemo(() => {
    const list = db.pdfDocuments.filter((doc) => {
      const fmt = detectDocumentFormat(doc.fileName, doc.docFormat);
      const matchesFormat = formatFilter === 'all' || fmt === formatFilter;
      const docSubject = doc.subjectId || 'general';
      const matchesSubject =
        selectedSubjectFilter === 'all' || docSubject === selectedSubjectFilter;
      const matchesSearch =
        !searchQuery.trim() ||
        doc.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        doc.fileName.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesFormat && matchesSubject && matchesSearch;
    });

    const sorted = [...list];
    if (sortMode === 'title') {
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortMode === 'size') {
      sorted.sort((a, b) => b.fileSizeBytes - a.fileSizeBytes);
    } else if (sortMode === 'progress') {
      sorted.sort((a, b) => {
        const pa = getPdfCompletionPercent(a, db.pdfProgress[a.id]);
        const pb = getPdfCompletionPercent(b, db.pdfProgress[b.id]);
        return pb - pa;
      });
    } else {
      sorted.sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt));
    }
    return sorted;
  }, [db.pdfDocuments, db.pdfProgress, formatFilter, selectedSubjectFilter, searchQuery, sortMode]);

  const continueDoc = useMemo(() => {
    if (db.pdfDocuments.length === 0) return null;
    return [...db.pdfDocuments].sort((a, b) =>
      b.lastOpenedAt.localeCompare(a.lastOpenedAt)
    )[0];
  }, [db.pdfDocuments]);

  // =========================================================================
  // ACTIVE IMMERSIVE DOCUMENT READER VIEW (PDF + PPTX + EPUB)
  // =========================================================================
  if (activeDoc && (pdfProxy || structuredDoc)) {
    const isStructured = Boolean(structuredDoc);
    const activeFmt = detectDocumentFormat(activeDoc.fileName, activeDoc.docFormat);
    const activeUnits = getUnitLabels(activeFmt);
    const progress = db.pdfProgress[activeDoc.id];
    const isBookmarked = progress?.bookmarks.includes(currentPage) ?? false;
    const docNotes = db.studyNotes.filter((n) => n.documentId === activeDoc.id);
    const allAnnotations = progress?.annotations || {};
    const pageAnnotations = allAnnotations[currentPage] || [];
    const totalAnnotationCount = Object.values(allAnnotations).reduce(
      (sum, arr) => sum + (arr?.length || 0),
      0
    );
    const stackKey = `${activeDoc.id}_${currentPage}`;
    const canUndo = (undoStacks[stackKey]?.length || 0) > 0;
    const canRedo = (redoStacks[stackKey]?.length || 0) > 0;
    const effectiveControlsVisible =
      !zenReadMode || controlsVisible || showEditToolbar || showMoreMenu || showJumpModal;
    const displayPage = scrubPage ?? currentPage;
    const displayedZoomPercent = Math.round((liveZoomPreview ?? zoomScale) * 100);
    const pagePct = Math.round((displayPage / Math.max(1, activeDoc.totalPages)) * 100);

    const handlePrevPage = () => setCurrentPage((p) => Math.max(1, p - 1));
    const handleNextPage = () =>
      setCurrentPage((p) => Math.min(activeDoc.totalPages, p + 1));

    const handleToggleEditToolbar = () => {
      setShowMoreMenu(false);
      if (readerMode === 'reflow') {
        setReaderMode('pdf');
        setShowEditToolbar(true);
        setActiveTool('pen');
        setControlsVisible(true);
        return;
      }
      setShowEditToolbar((prev) => {
        const next = !prev;
        if (!next) {
          setActiveTool('hand');
        } else if (activeTool === 'hand') {
          setActiveTool('pen');
          setControlsVisible(true);
        }
        return next;
      });
    };

    const handleOpenJumpModal = () => {
      setShowMoreMenu(false);
      setJumpInput(String(currentPage));
      setShowJumpModal(true);
      setControlsVisible(true);
    };

    const handleSubmitJump = (e: React.FormEvent) => {
      e.preventDefault();
      const target = Math.floor(Number(jumpInput));
      if (target >= 1 && target <= activeDoc.totalPages) {
        setCurrentPage(target);
        setShowJumpModal(false);
      }
    };

    const readerCanvasBg =
      readingTheme === 'sepia'
        ? 'bg-[#211C15]'
        : readingTheme === 'night'
        ? 'bg-[#030405]'
        : 'bg-[#090C0E]';

    const bottomScrubBar = (
      <div className="w-full max-w-2xl rounded-2xl bg-[#121719]/95 backdrop-blur-md border border-white/[0.12] px-3 sm:px-3.5 py-2 shadow-2xl flex items-center gap-2.5">
        {/* Desktop/Tablet Prev Stepper (hidden on phone — swipe/edge-tap/slider used instead) */}
        <button
          type="button"
          onClick={handlePrevPage}
          disabled={currentPage <= 1}
          className="hidden md:flex min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] disabled:opacity-30 shrink-0 hover:border-[#00D68F]/40"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Smooth Page Scrub Slider (ideal for 200+ page books on phone & tablet) */}
        <div className="flex-1 flex items-center gap-2.5 min-w-0">
          <input
            type="range"
            min={1}
            max={Math.max(1, activeDoc.totalPages)}
            value={displayPage}
            disabled={activeDoc.totalPages <= 1}
            onChange={(e) => {
              const val = Number(e.target.value);
              setScrubPage(val);
            }}
            onPointerUp={(e) => {
              const val = Number((e.target as HTMLInputElement).value);
              setScrubPage(null);
              if (val >= 1 && val <= activeDoc.totalPages) setCurrentPage(val);
            }}
            onTouchEnd={(e) => {
              const val = Number((e.target as HTMLInputElement).value);
              setScrubPage(null);
              if (val >= 1 && val <= activeDoc.totalPages) setCurrentPage(val);
            }}
            onKeyUp={(e) => {
              const val = Number((e.target as HTMLInputElement).value);
              setScrubPage(null);
              if (val >= 1 && val <= activeDoc.totalPages) setCurrentPage(val);
            }}
            aria-label="Scrub PDF page"
            className="w-full h-1.5 accent-[#00D68F] cursor-pointer disabled:opacity-35"
          />
        </div>

        {/* Clickable Page Indicator -> opens Jump to Page dialog */}
        <button
          type="button"
          onClick={handleOpenJumpModal}
          aria-label={`Page ${displayPage} of ${activeDoc.totalPages}. Tap to jump to page.`}
          className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-xl bg-[#0D1012] border border-white/[0.1] hover:border-[#00D68F]/50 text-xs font-mono tabular-nums text-[#F5F7F7] whitespace-nowrap shrink-0"
        >
          {displayPage} <span className="text-[#929B9B]">/ {activeDoc.totalPages}</span>
        </button>

        {/* Desktop/Tablet Next Stepper */}
        <button
          type="button"
          onClick={handleNextPage}
          disabled={currentPage >= activeDoc.totalPages}
          className="hidden md:flex min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] disabled:opacity-30 shrink-0 hover:border-[#00D68F]/40"
          aria-label="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {/* Desktop/Tablet Compact Zoom Stepper (PDF only) */}
        {!isStructured && (
          <>
            <span className="hidden md:block h-5 w-px bg-white/[0.1] mx-0.5 shrink-0" />
            <div className="hidden md:flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => applyZoom(zoomScale - 0.15)}
                className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] hover:border-[#00D68F]/40"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyZoom(1.0)}
                title="Reset to Fit Width (0)"
                className="min-h-[40px] sm:min-h-[34px] min-w-[48px] px-1.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-[11px] font-mono tabular-nums text-[#929B9B] hover:text-[#F5F7F7]"
              >
                {displayedZoomPercent}%
              </button>
              <button
                type="button"
                onClick={() => applyZoom(zoomScale + 0.15)}
                className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] hover:border-[#00D68F]/40"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}
      </div>
    );

    const readerBody = (
      <div
        className={
          zenReadMode
            ? `fixed inset-0 h-[100dvh] ${focusLockEmbedded ? 'z-[98]' : 'z-[80]'} ${readerCanvasBg} text-[#F5F7F7] flex flex-col overflow-hidden`
            : 'space-y-3 pb-24'
        }
      >
        {/* Top Bar (auto-hides smoothly in immersive mode on single center-tap) */}
        <div
          className={
            zenReadMode
              ? `fixed top-0 inset-x-0 z-20 px-2.5 sm:px-5 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] bg-[#0D1012]/95 backdrop-blur-md border-b border-white/[0.08] transition-all duration-200 transform-gpu ${
                  effectiveControlsVisible
                    ? 'translate-y-0 opacity-100'
                    : '-translate-y-full opacity-0 pointer-events-none'
                }`
              : 'rounded-2xl bg-[#121719] border border-white/[0.08] px-3 py-2.5'
          }
        >
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={closeReader}
                aria-label="Back to Library"
                className="min-h-[38px] min-w-[38px] px-2 sm:px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center justify-center gap-1 shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Library</span>
              </button>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-semibold text-[#F5F7F7] truncate">
                  {activeDoc.title}
                </h2>
                <p className="text-[11px] font-mono tabular-nums text-[#929B9B] truncate">
                  {activeUnits.short}
                  {currentPage}/{activeDoc.totalPages} · {pagePct}%
                  {!isStructured && totalAnnotationCount > 0 ? ` · ${totalAnnotationCount} marks` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleBookmark}
                title={isBookmarked ? `Remove Bookmark` : `Bookmark ${activeUnits.singular}`}
                aria-label={isBookmarked ? `Remove Bookmark` : `Bookmark ${activeUnits.singular}`}
                className={`min-h-[38px] min-w-[38px] px-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                  isBookmarked
                    ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                    : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                <Bookmark className="w-4 h-4" />
                <span className="hidden md:inline">
                  {isBookmarked ? 'Saved' : 'Bookmark'}
                </span>
              </button>

              {!isStructured && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      setReaderMode((m) => {
                        const next = m === 'pdf' ? 'reflow' : 'pdf';
                        if (next === 'reflow') {
                          setShowEditToolbar(false);
                          setActiveTool('hand');
                        }
                        return next;
                      });
                    }}
                    title={readerMode === 'reflow' ? 'Switch to Original PDF View' : 'Switch to Mobile Text Reflow & Read-Aloud'}
                    aria-label={readerMode === 'reflow' ? 'Switch to PDF View' : 'Switch to Text Reflow'}
                    className={`hidden sm:inline-flex min-h-[38px] min-w-[38px] px-2.5 rounded-xl border text-xs font-semibold items-center justify-center gap-1.5 transition-colors ${
                      readerMode === 'reflow'
                        ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7] hover:border-[#00D68F]/50'
                    }`}
                  >
                    <AlignLeft className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">
                      {readerMode === 'reflow' ? 'PDF' : 'Text'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleEditToolbar}
                    title={showEditToolbar ? 'Done Editing' : 'Pen & Highlight Tools'}
                    aria-label={showEditToolbar ? 'Done Editing' : 'Edit PDF'}
                    className={`hidden sm:inline-flex min-h-[38px] min-w-[38px] px-3 rounded-xl border text-xs font-semibold items-center justify-center gap-1.5 transition-colors ${
                      showEditToolbar
                        ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7] hover:border-[#00D68F]/50'
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {showEditToolbar ? 'Done' : 'Edit'}
                    </span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowSidebarTools((v) => !v);
                }}
                title="Search, Bookmarks & Notes"
                aria-label="Study Tools and Notes"
                className={`min-h-[38px] min-w-[38px] px-2 sm:px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                  showSidebarTools
                    ? 'bg-[#438BFF] border-[#438BFF] text-white'
                    : 'bg-[#0D1012] border-white/[0.08] text-[#438BFF]'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Notes</span>
              </button>

              <button
                type="button"
                onClick={() => setShowMoreMenu((v) => !v)}
                title="Reading Options & Accessibility Zoom"
                aria-label="More reader options"
                className={`min-h-[38px] min-w-[38px] rounded-xl border inline-flex items-center justify-center ${
                  showMoreMenu
                    ? 'bg-white/10 border-white/25 text-[#F5F7F7]'
                    : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                }`}
              >
                <MoreVertical className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Collapsible Annotation Toolbar */}
          {showEditToolbar && (
            <div className="pt-2">
              <PdfAnnotationToolbar
                activeTool={activeTool}
                activeColor={activeColor}
                strokeSize={strokeSize}
                pageAnnotationCount={pageAnnotations.length}
                totalAnnotationCount={totalAnnotationCount}
                canUndo={canUndo}
                canRedo={canRedo}
                isExporting={isExportingPdf}
                onSelectTool={setActiveTool}
                onSelectColor={setActiveColor}
                onSelectStrokeSize={setStrokeSize}
                onUndo={handleUndoAnnotation}
                onRedo={handleRedoAnnotation}
                onClearPage={() => commitPageAnnotations([])}
                onExportEditedPdf={handleExportEditedPdf}
              />
            </div>
          )}
        </div>

        {/* Transient Live Zoom Indicator Pill (shows during pinch-to-zoom or zoom button tap) */}
        {(liveZoomPreview !== null || showZoomBadge) && (
          <div className="fixed top-[max(4.5rem,calc(env(safe-area-inset-top)+3.75rem))] left-1/2 -translate-x-1/2 z-[88] pointer-events-none px-3 py-1 rounded-full bg-[#121719]/95 border border-white/[0.15] text-xs font-mono tabular-nums text-[#00D68F] shadow-xl">
            {displayedZoomPercent}%
          </div>
        )}

        {/* Scrub Preview Bubble while dragging page/slide/chapter slider */}
        {scrubPage !== null && (
          <div className="fixed bottom-[calc(5.2rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[88] pointer-events-none px-3.5 py-1.5 rounded-full bg-[#00D68F] text-[#050607] text-xs font-mono font-semibold tabular-nums shadow-xl">
            {activeUnits.singular} {scrubPage} of {activeDoc.totalPages}
          </div>
        )}

        {readerError && (
          <div
            className={`${
              zenReadMode ? 'mx-3 mt-16 z-10 ' : ''
            }rounded-xl bg-red-500/10 border border-red-500/30 p-3 flex items-center justify-between text-xs text-red-400`}
          >
            <span>{readerError}</span>
            <button type="button" onClick={() => setReaderError('')}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Pure Full-Bleed Gesture-Enabled PDF Canvas OR Reflow OR PPTX/EPUB Structured Reader */}
        {structuredDoc ? (
          <StructuredDocReader
            doc={structuredDoc}
            docId={activeDoc.id}
            currentPage={currentPage}
            readingTheme={readingTheme}
            fontSize={readerPrefs.reflowFontSize}
            lineHeight={readerPrefs.reflowLineHeight}
            ttsSpeed={readerPrefs.ttsSpeed}
            ttsAutoAdvance={readerPrefs.ttsAutoAdvance}
            controlsVisible={effectiveControlsVisible}
            zenReadMode={zenReadMode}
            onFontSizeChange={(v) => updateReaderPrefs({ reflowFontSize: v })}
            onLineHeightChange={(v) => updateReaderPrefs({ reflowLineHeight: v })}
            onTtsSpeedChange={(v) => updateReaderPrefs({ ttsSpeed: v })}
            onTtsAutoAdvanceChange={(v) => updateReaderPrefs({ ttsAutoAdvance: v })}
            onPageChange={setCurrentPage}
            onToggleControls={() => setControlsVisible((v) => !v)}
          />
        ) : readerMode === 'reflow' && pdfProxy ? (
          <PdfReflowReader
            pdfProxy={pdfProxy}
            docId={activeDoc.id}
            currentPage={currentPage}
            totalPages={activeDoc.totalPages}
            readingTheme={readingTheme}
            fontSize={readerPrefs.reflowFontSize}
            lineHeight={readerPrefs.reflowLineHeight}
            ttsSpeed={readerPrefs.ttsSpeed}
            ttsAutoAdvance={readerPrefs.ttsAutoAdvance}
            controlsVisible={effectiveControlsVisible}
            zenReadMode={zenReadMode}
            onFontSizeChange={(v) => updateReaderPrefs({ reflowFontSize: v })}
            onLineHeightChange={(v) => updateReaderPrefs({ reflowLineHeight: v })}
            onTtsSpeedChange={(v) => updateReaderPrefs({ ttsSpeed: v })}
            onTtsAutoAdvanceChange={(v) => updateReaderPrefs({ ttsAutoAdvance: v })}
            onPrevPage={handlePrevPage}
            onNextPage={handleNextPage}
            onSwitchToPdfView={() => setReaderMode('pdf')}
            onToggleControls={() => setControlsVisible((v) => !v)}
          />
        ) : (
          <div
            ref={readerScrollRef}
            onClick={(e) => {
              if (e.target === readerScrollRef.current && activeTool === 'hand') {
                setControlsVisible((v) => !v);
              }
            }}
            className={
              zenReadMode
                ? `flex-1 min-h-0 w-full overflow-auto ${readerCanvasBg} px-1.5 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] flex items-start ${
                    displaySize.w > containerWidth - 16 ? 'justify-start' : 'justify-center'
                  }`
                : `rounded-2xl ${readerCanvasBg} border border-white/[0.08] p-2 sm:p-5 overflow-auto flex min-h-[70dvh] ${
                    displaySize.w > containerWidth - 32 ? 'justify-start' : 'justify-center'
                  }`
            }
          >
            <div
              className={`m-auto transition-[margin] ${
                zenReadMode ? 'py-12' : 'py-1'
              }`}
            >
              <PdfPageCanvasEditor
                pdfCanvasRef={canvasRef}
                renderTick={canvasRenderTick}
                activeTool={activeTool}
                activeColor={activeColor}
                strokeSize={strokeSize}
                annotations={pageAnnotations}
                onCommitPageAnnotations={(next) => commitPageAnnotations(next)}
                onPrevPage={handlePrevPage}
                onNextPage={handleNextPage}
                canPrev={currentPage > 1}
                canNext={currentPage < activeDoc.totalPages}
                focusLockEmbedded={focusLockEmbedded}
                zoomScale={zoomScale}
                displayWidth={displaySize.w}
                displayHeight={displaySize.h}
                readingTheme={readingTheme}
                onZoomChange={applyZoom}
                onLiveZoomPreview={setLiveZoomPreview}
                onDoubleTapZoom={handleDoubleTapZoom}
                onToggleControls={() => setControlsVisible((v) => !v)}
              />
            </div>
          </div>
        )}

        {/* Draggable Reading Ruler (Focus Line Guide) */}
        {readerPrefs.readingRuler && (
          <div
            style={{ top: `${readerPrefs.rulerYPercent}%` }}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!e.buttons) return;
              e.stopPropagation();
              const pct = (e.clientY / Math.max(1, window.innerHeight)) * 100;
              updateReaderPrefs({
                rulerYPercent: Math.min(85, Math.max(12, Math.round(pct * 10) / 10)),
              });
            }}
            className="fixed inset-x-0 z-[82] -translate-y-1/2 h-11 bg-[#00D68F]/[0.11] border-y-2 border-[#00D68F]/55 touch-none cursor-ns-resize flex items-center justify-end pr-3"
            aria-label="Draggable reading guide line"
            title="Drag up or down to follow the line you are reading"
          >
            <span className="px-2 py-0.5 rounded-full bg-[#0D1012]/80 border border-[#00D68F]/40 text-[10px] font-medium text-[#00D68F] select-none pointer-events-none">
              Drag Guide
            </span>
          </div>
        )}

        {/* Warm Eye-Care Tint + Software Brightness Dimmer Overlays (non-blocking) */}
        {readerPrefs.warmth > 0 && (
          <div
            className="fixed inset-0 z-[84] pointer-events-none"
            style={{ backgroundColor: `rgba(255, 152, 56, ${(readerPrefs.warmth / 100) * 0.45})` }}
          />
        )}
        {readerPrefs.brightness < 100 && (
          <div
            className="fixed inset-0 z-[85] pointer-events-none"
            style={{ backgroundColor: `rgba(0, 0, 0, ${((100 - readerPrefs.brightness) / 100) * 0.85})` }}
          />
        )}

        {/* Tiny subtle reading progress hairline at bottom when HUD is hidden */}
        {zenReadMode && !effectiveControlsVisible && (
          <div className="fixed bottom-0 inset-x-0 z-10 h-[3px] bg-white/[0.06] pointer-events-none">
            <div
              className="h-full bg-[#00D68F]/75 transition-all duration-200"
              style={{ width: `${pagePct}%` }}
            />
          </div>
        )}

        {/* Slim Auto-Hiding Bottom Page Scrub Bar */}
        <div
          className={`fixed left-1/2 -translate-x-1/2 ${
            focusLockEmbedded ? 'z-[99]' : zenReadMode ? 'z-20' : 'z-40'
          } ${
            zenReadMode || focusLockEmbedded
              ? 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
              : 'bottom-[calc(4.6rem+env(safe-area-inset-bottom))] md:bottom-4'
          } w-[calc(100vw-1.25rem)] max-w-2xl flex justify-center transition-all duration-200 transform-gpu ${
            effectiveControlsVisible
              ? 'translate-y-0 opacity-100'
              : 'translate-y-[140%] opacity-0 pointer-events-none'
          }`}
        >
          {bottomScrubBar}
        </div>

        {/* Reader Options & Accessibility Sheet / Menu (More ⋮) */}
        {showMoreMenu &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              className={`fixed inset-0 ${
                focusLockEmbedded ? 'z-[112]' : 'z-[96]'
              } bg-black/55 backdrop-blur-[1px] flex items-end sm:items-start sm:justify-end sm:p-4 sm:pt-16`}
              onClick={() => setShowMoreMenu(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="mobile-sheet-enter w-full sm:w-80 max-h-[85dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#121719] border border-white/[0.12] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-4 space-y-3.5 shadow-2xl"
              >
                <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" />

                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F5F7F7]">
                    Reader Options
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowMoreMenu(false)}
                    className="p-1 text-[#929B9B] hover:text-[#F5F7F7]"
                    aria-label="Close reader options"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Reading Tone (Original / Sepia / Night) */}
                <div className="space-y-1.5">
                  <p className="text-[11px] text-[#929B9B]">Reading Theme</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'original', label: 'Original', icon: Sun },
                        { id: 'sepia', label: 'Sepia', icon: BookOpen },
                        { id: 'night', label: 'Night', icon: Moon },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = readingTheme === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateReadingTheme(opt.id)}
                          className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-medium inline-flex items-center justify-center gap-1 ${
                            active
                              ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                              : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Accessibility / Fallback Zoom Controls (PDF Canvas view only) */}
                {!isStructured && readerMode === 'pdf' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#929B9B]">
                      <span>Zoom (Pinch or double-tap)</span>
                      <span className="font-mono text-[#00D68F]">
                        {Math.round(zoomScale * 100)}%
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyZoom(zoomScale - 0.2)}
                        className="min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] inline-flex items-center justify-center gap-1"
                        aria-label="Zoom out"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                        Out
                      </button>
                      <button
                        type="button"
                        onClick={() => applyZoom(1.0)}
                        className="min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] inline-flex items-center justify-center gap-1"
                        aria-label="Fit to width"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Fit
                      </button>
                      <button
                        type="button"
                        onClick={() => applyZoom(zoomScale + 0.2)}
                        className="min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] inline-flex items-center justify-center gap-1"
                        aria-label="Zoom in"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                        In
                      </button>
                    </div>
                  </div>
                )}

                {/* Mobile Quick Actions for PDF (kept inside More on narrow phones to keep top bar clean) */}
                {!isStructured && (
                  <div className="grid grid-cols-2 gap-1.5 sm:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        setReaderMode((m) => {
                          const next = m === 'pdf' ? 'reflow' : 'pdf';
                          if (next === 'reflow') {
                            setShowEditToolbar(false);
                            setActiveTool('hand');
                          }
                          return next;
                        });
                      }}
                      className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 ${
                        readerMode === 'reflow'
                          ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                      }`}
                    >
                      <AlignLeft className="w-3.5 h-3.5" />
                      {readerMode === 'reflow' ? 'PDF View' : 'Text Reflow'}
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleEditToolbar}
                      className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 ${
                        showEditToolbar
                          ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                      }`}
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      {showEditToolbar ? 'Done Editing' : 'Annotate'}
                    </button>
                  </div>
                )}

                {/* Mobile & Tablet Smart Reading Toggles */}
                <div className="pt-2 border-t border-white/[0.08] space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    {!isStructured && (
                      <button
                        type="button"
                        onClick={() =>
                          updateReaderPrefs({ autoCropMargins: !readerPrefs.autoCropMargins })
                        }
                        disabled={readerMode === 'reflow' || showEditToolbar}
                        className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 col-span-2 ${
                          readerPrefs.autoCropMargins && readerMode === 'pdf' && !showEditToolbar
                            ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                            : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                        }`}
                      >
                        <Crop className="w-3.5 h-3.5" />
                        {readerPrefs.autoCropMargins ? 'Auto Margin Crop: ON' : 'Auto Margin Crop'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        updateReaderPrefs({ readingRuler: !readerPrefs.readingRuler })
                      }
                      className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-medium inline-flex items-center justify-center gap-1.5 ${
                        readerPrefs.readingRuler
                          ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                      }`}
                    >
                      <Ruler className="w-3.5 h-3.5" />
                      {readerPrefs.readingRuler ? 'Guide: ON' : 'Reading Guide'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updateReaderPrefs({ keepAwake: !readerPrefs.keepAwake })
                      }
                      className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-medium inline-flex items-center justify-center gap-1.5 ${
                        readerPrefs.keepAwake
                          ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {readerPrefs.keepAwake ? 'Awake: ON' : 'Screen Sleep'}
                    </button>
                  </div>

                  {/* Brightness Dimmer & Warm Eye-Care Tint */}
                  <div className="space-y-2 rounded-xl bg-[#0D1012] border border-white/[0.08] p-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#929B9B]">
                        <span>Dimmer Brightness</span>
                        <span className="font-mono text-[#F5F7F7]">{readerPrefs.brightness}%</span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={100}
                        value={readerPrefs.brightness}
                        onChange={(e) =>
                          updateReaderPrefs({ brightness: Number(e.target.value) })
                        }
                        className="w-full h-1.5 accent-[#00D68F] cursor-pointer"
                        aria-label="Reader brightness dimmer"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#929B9B]">
                        <span>Warm Eye-Care Tint</span>
                        <span className="font-mono text-amber-400">{readerPrefs.warmth}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={60}
                        value={readerPrefs.warmth}
                        onChange={(e) =>
                          updateReaderPrefs({ warmth: Number(e.target.value) })
                        }
                        className="w-full h-1.5 accent-amber-400 cursor-pointer"
                        aria-label="Warm eye-care tint"
                      />
                    </div>
                  </div>

                  {/* Orientation Lock (Android Mobile & Tablet) */}
                  <div className="space-y-1">
                    <p className="text-[11px] text-[#929B9B] inline-flex items-center gap-1">
                      <Smartphone className="w-3 h-3" />
                      Screen Orientation
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'auto', label: 'Auto' },
                          { id: 'portrait', label: 'Portrait' },
                          { id: 'landscape', label: 'Landscape' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSetOrientation(opt.id)}
                          className={`min-h-[34px] px-2 rounded-xl border text-[11px] font-medium ${
                            orientationPref === opt.id
                              ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                              : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* View Mode + Print / Share */}
                <div className="pt-1 border-t border-white/[0.08] space-y-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setZenReadMode((z) => !z);
                      setControlsVisible(true);
                      setShowMoreMenu(false);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] flex items-center justify-between"
                  >
                    <span className="inline-flex items-center gap-2">
                      {zenReadMode ? (
                        <Minimize2 className="w-3.5 h-3.5 text-amber-400" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5 text-[#00D68F]" />
                      )}
                      {zenReadMode ? 'Exit Fullscreen Reader' : 'Fullscreen Clean Read'}
                    </span>
                  </button>

                  <div className={isStructured ? 'grid grid-cols-1 gap-1.5' : 'grid grid-cols-2 gap-1.5'}>
                    {!isStructured && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowMoreMenu(false);
                          void handleShareOrPrintDoc(activeDoc, 'print');
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] inline-flex items-center justify-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Print
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        void handleShareOrPrintDoc(activeDoc, 'share');
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] inline-flex items-center justify-center gap-1.5"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Share
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )}

        {/* Compact Jump-to-Page Modal */}
        {showJumpModal &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              className={`fixed inset-0 ${
                focusLockEmbedded ? 'z-[114]' : 'z-[97]'
              } bg-black/65 flex items-center justify-center p-4`}
              onClick={() => setShowJumpModal(false)}
            >
              <form
                onSubmit={handleSubmitJump}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-xs rounded-2xl bg-[#121719] border border-white/[0.12] p-4 space-y-3 shadow-2xl"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#F5F7F7]">
                    Jump to {activeUnits.singular}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowJumpModal(false)}
                    className="p-1 text-[#929B9B] hover:text-[#F5F7F7]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-[#929B9B]">
                  Enter a {activeUnits.singular.toLowerCase()} number between 1 and {activeDoc.totalPages}.
                </p>
                <input
                  type="number"
                  autoFocus
                  min={1}
                  max={activeDoc.totalPages}
                  value={jumpInput}
                  onChange={(e) => setJumpInput(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.12] px-3 text-sm font-mono tabular-nums text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowJumpModal(false)}
                    className="flex-1 min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#929B9B]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 min-h-[40px] rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
                  >
                    Go
                  </button>
                </div>
              </form>
            </div>,
            document.body
          )}

        {/* Non-blocking Slide-Over Study Tools Drawer (Search, Bookmarks, Highlights, Notes) */}
        {showSidebarTools &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              className={`fixed inset-0 ${
                focusLockEmbedded ? 'z-[110]' : 'z-[95]'
              } bg-black/70 backdrop-blur-xs flex items-end sm:items-stretch sm:justify-end`}
              onClick={() => setShowSidebarTools(false)}
            >
              <div
                className="mobile-sheet-enter w-full sm:max-w-md max-h-[85dvh] sm:max-h-none sm:h-full rounded-t-2xl sm:rounded-none sm:rounded-l-2xl bg-[#121719] border-t sm:border-t-0 sm:border-l border-white/[0.1] p-4 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 overflow-y-auto space-y-4 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" />
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
                  <div>
                    <h3 className="text-base font-semibold text-[#F5F7F7]">
                      Study Tools &amp; Notes
                    </h3>
                    <p className="text-[11px] text-[#929B9B]">
                      {activeUnits.singular} {currentPage} of {activeDoc.totalPages}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSidebarTools(false)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]"
                    aria-label="Close Study Tools"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Search Inside Document Text */}
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 space-y-3">
                  <h4 className="text-xs font-semibold text-[#F5F7F7]">
                    Search Document Text
                  </h4>
                  <form onSubmit={handleSearchInsidePdf} className="flex gap-2">
                    <input
                      type="text"
                      value={docTextQuery}
                      onChange={(e) => {
                        setDocTextQuery(e.target.value);
                        if (!e.target.value.trim()) {
                          setTextMatches([]);
                          setHasSearchedDoc(false);
                        }
                      }}
                      placeholder={`Find keyword in ${activeFmt.toUpperCase()}...`}
                      className="flex-1 min-h-[40px] rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                    />
                    <button
                      type="submit"
                      disabled={searchingDoc}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
                    >
                      {searchingDoc ? '...' : 'Find'}
                    </button>
                  </form>
                  {textMatches.length > 0 ? (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1">
                      {textMatches.map((hit, idx) => (
                        <button
                          key={`${hit.page}_${idx}`}
                          type="button"
                          onClick={() => {
                            setCurrentPage(hit.page);
                            setShowSidebarTools(false);
                          }}
                          className="w-full text-left p-2 rounded-lg bg-[#121719] hover:bg-[#171D20] text-xs"
                        >
                          <span className="font-mono text-[#00D68F]">
                            {activeUnits.short}{hit.page}:{' '}
                          </span>
                          <span className="text-[#929B9B]">{hit.excerpt}</span>
                        </button>
                      ))}
                    </div>
                  ) : hasSearchedDoc && !searchingDoc ? (
                    <p className="text-xs text-[#929B9B]">
                      No matches found for &ldquo;{docTextQuery.trim()}&rdquo;.
                    </p>
                  ) : null}
                </div>

                {/* Bookmarks */}
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 space-y-2.5">
                  <h4 className="text-xs font-semibold text-[#F5F7F7]">
                    Bookmarked {activeUnits.plural}
                  </h4>
                  {progress && progress.bookmarks.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {progress.bookmarks.map((pg) => (
                        <button
                          key={pg}
                          type="button"
                          onClick={() => {
                            setCurrentPage(pg);
                            setShowSidebarTools(false);
                          }}
                          className="min-h-[38px] sm:min-h-[34px] px-3 py-1 rounded-lg bg-[#121719] border border-white/[0.08] text-xs font-mono text-[#00D68F] hover:border-[#00D68F]"
                        >
                          {activeUnits.short}{pg}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#929B9B]">
                      No bookmarks on this document yet.
                    </p>
                  )}
                </div>

                {/* Text Highlight Capture */}
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-[#F5F7F7] inline-flex items-center gap-1.5">
                      <Highlighter className="w-4 h-4 text-[#00D68F]" />
                      Saved Excerpts
                    </h4>
                    {pageTextExcerpt && (
                      <button
                        type="button"
                        onClick={() => setHighlightInput(pageTextExcerpt)}
                        className="text-[11px] text-[#438BFF] hover:underline shrink-0"
                      >
                        Grab Text
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={highlightInput}
                    onChange={(e) => setHighlightInput(e.target.value)}
                    placeholder={`Save a key quote from this ${activeUnits.singular.toLowerCase()}...`}
                    className="w-full rounded-xl bg-[#121719] border border-white/[0.08] p-2.5 text-xs text-[#F5F7F7]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveHighlight}
                    disabled={!highlightInput.trim()}
                    className="w-full min-h-[40px] rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/40 text-xs font-medium text-[#00D68F] disabled:opacity-40"
                  >
                    Save Excerpt ({activeUnits.short}{currentPage})
                  </button>
                  {progress && progress.highlights.length > 0 && (
                    <div className="space-y-2 max-h-40 overflow-y-auto pt-2 border-t border-white/[0.06]">
                      {progress.highlights.map((hl) => (
                        <div
                          key={hl.id}
                          className="p-2 rounded-lg bg-[#121719] text-xs text-[#F5F7F7] flex items-start justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setCurrentPage(hl.page);
                              setShowSidebarTools(false);
                            }}
                            className="text-left flex-1 min-w-0 hover:opacity-85"
                          >
                            <span className="font-mono text-[#00D68F]">
                              {activeUnits.short}{hl.page}:{' '}
                            </span>
                            <span className="text-[#929B9B]">{hl.text}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteHighlight(hl.id)}
                            className="p-1 text-[#929B9B] hover:text-red-400 shrink-0"
                            aria-label="Delete excerpt"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Personal Notes */}
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 space-y-3">
                  <h4 className="text-xs font-semibold text-[#F5F7F7] inline-flex items-center gap-1.5">
                    <StickyNote className="w-4 h-4 text-[#438BFF]" />
                    Personal Notes
                  </h4>
                  <textarea
                    rows={3}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder={`Write notes for ${activeUnits.singular.toLowerCase()} ${currentPage}...`}
                    className="w-full rounded-xl bg-[#121719] border border-white/[0.08] p-2.5 text-xs text-[#F5F7F7]"
                  />
                  <button
                    type="button"
                    onClick={handleSavePageNote}
                    disabled={!noteInput.trim()}
                    className="w-full min-h-[40px] rounded-xl bg-[#438BFF] text-white text-xs font-semibold disabled:opacity-40"
                  >
                    Save Note ({activeUnits.short}{currentPage})
                  </button>
                  {docNotes.length > 0 && (
                    <div className="space-y-2 max-h-44 overflow-y-auto pt-2 border-t border-white/[0.06]">
                      {docNotes.map((note) => (
                        <div
                          key={note.id}
                          className="p-2.5 rounded-lg bg-[#121719] text-xs flex items-start justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (note.pageNumber && note.pageNumber >= 1 && note.pageNumber <= activeDoc.totalPages) {
                                setCurrentPage(note.pageNumber);
                                setShowSidebarTools(false);
                              }
                            }}
                            className="text-left flex-1 min-w-0 space-y-1"
                          >
                            <div className="font-medium text-[#F5F7F7] truncate">{note.title}</div>
                            <div className="text-[#929B9B] line-clamp-3">{note.content}</div>
                          </button>
                          {onDeleteStudyNote && (
                            <button
                              type="button"
                              onClick={() => onDeleteStudyNote(note.id)}
                              className="p-1 text-[#929B9B] hover:text-red-400 shrink-0"
                              aria-label="Delete note"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>,
            document.body
          )}
      </div>
    );

    if (zenReadMode && typeof document !== 'undefined') {
      return createPortal(readerBody, document.body);
    }

    return readerBody;
  }

  // =========================================================================
  // REAL PDF LIBRARY VIEW (Continue Reading + Cover Thumbnails + Grid/List)
  // =========================================================================
  return (
    <div className="space-y-4 sm:space-y-5 pb-8">
      {/* Clean Aligned Library Header */}
      <div className="space-y-3 border-b border-white/[0.08] pb-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-[#F5F7F7] flex items-center gap-2 min-w-0">
            <span>
              {libraryTab === 'flashcards'
                ? 'Flashcards'
                : libraryTab === 'notes'
                ? 'Notes'
                : 'Library'}
            </span>
            {(libraryTab === 'flashcards' || libraryTab === 'notes') && <ProBadge />}
          </h1>

          {libraryTab === 'pdfs' && (
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={importSubjectId}
                onChange={(e) => setImportSubjectId(e.target.value)}
                className="hidden sm:block h-10 rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7] max-w-[160px]"
                aria-label="Folder for imported file"
              >
                <option value="general">Folder: General</option>
                {db.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    Folder: {sub.name}
                  </option>
                ))}
              </select>

              <label className="h-10 px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold hover:bg-[#00C07F] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                <Upload className="w-4 h-4 shrink-0" />
                <span>{isImporting ? 'Importing...' : 'Import'}</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf,.pptx,.epub,application/epub+zip,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  multiple
                  onChange={handleImportFiles}
                  className="hidden"
                />
              </label>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="grid grid-cols-3 sm:inline-flex items-center p-1 rounded-xl bg-[#121719] border border-white/[0.08] h-10 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setLibraryTab('pdfs')}
              className={`h-full px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                libraryTab === 'pdfs'
                  ? 'bg-[#00D68F] text-[#050607] font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Files ({db.pdfDocuments.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setLibraryTab('notes')}
              className={`h-full px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                libraryTab === 'notes'
                  ? 'bg-[#00D68F] text-[#050607] font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              <PenTool className="w-3.5 h-3.5 shrink-0" />
              <span>Notes ({(db.studyNotes || []).length})</span>
            </button>
            <button
              type="button"
              onClick={() => setLibraryTab('flashcards')}
              className={`h-full px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                libraryTab === 'flashcards'
                  ? 'bg-[#438BFF] text-white font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Cards ({(db.flashcards || []).length})</span>
            </button>
          </div>

          {libraryTab === 'pdfs' && (
            <select
              value={importSubjectId}
              onChange={(e) => setImportSubjectId(e.target.value)}
              className="sm:hidden h-10 w-full rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
              aria-label="Folder for imported file"
            >
              <option value="general">Import to: General</option>
              {db.subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  Import to: {sub.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {libraryTab === 'notes' ? (
        <NoteStudioPanel
          studyNotes={db.studyNotes || []}
          subjects={db.subjects}
          defaultSubjectId={db.preferences.defaultSubjectId}
          onAddStudyNote={onAddStudyNote}
          onUpdateStudyNote={onUpdateStudyNote}
          onDeleteStudyNote={onDeleteStudyNote}
          onAddPdfDocument={onAddPdfDocument}
        />
      ) : libraryTab === 'flashcards' ? (
        <FlashcardsDeckPanel
          flashcards={db.flashcards || []}
          studyNotes={db.studyNotes || []}
          subjects={db.subjects}
          focusLockEmbedded={focusLockEmbedded}
          onSaveFlashcard={onSaveFlashcard}
          onDeleteFlashcard={onDeleteFlashcard}
        />
      ) : (
        <>
          {(importError || readerError) && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3.5 flex items-center justify-between text-xs text-red-400">
              <span>{importError || readerError}</span>
              <button
                type="button"
                onClick={() => {
                  setImportError('');
                  setReaderError('');
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Hero Continue Reading Card */}
          {continueDoc && !searchQuery && selectedSubjectFilter === 'all' && formatFilter === 'all' && (() => {
            const prog = db.pdfProgress[continueDoc.id];
            const pct = getPdfCompletionPercent(continueDoc, prog);
            const sub = db.subjects.find((s) => s.id === continueDoc.subjectId);
            const cFmt = detectDocumentFormat(continueDoc.fileName, continueDoc.docFormat);
            const cUnits = getUnitLabels(cFmt);
            return (
              <div
                role="button"
                tabIndex={0}
                onClick={() => void openReader(continueDoc)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void openReader(continueDoc);
                  }
                }}
                className="group cursor-pointer rounded-2xl bg-gradient-to-br from-white via-white to-emerald-50/80 dark:from-[#121719] dark:via-[#121719] dark:to-[#0D1A16] border border-slate-200/90 dark:border-white/[0.1] hover:border-[#00D68F]/50 shadow-sm dark:shadow-none p-4 sm:p-5 transition-colors flex items-center gap-4"
              >
                <PdfCoverThumbnail
                  docId={continueDoc.id}
                  title={continueDoc.title}
                  docFormat={cFmt}
                  className="w-16 h-22 sm:w-20 sm:h-28"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center gap-2 text-[11px] font-medium text-[#00D68F]">
                    <span>Continue Reading</span>
                    <span className="text-[#929B9B] truncate">
                      · {cFmt.toUpperCase()} · {sub?.name || 'General'}
                    </span>
                  </div>
                  <h2 className="text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                    {continueDoc.title}
                  </h2>
                  <div className="space-y-1.5 max-w-md">
                    <div className="h-1.5 w-full rounded-full bg-slate-200/90 dark:bg-[#0D1012] overflow-hidden">
                      <div
                        className="h-full bg-[#00D68F] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#929B9B]">
                      <span>
                        {cUnits.singular} {prog?.lastReadPage || 1} / {continueDoc.totalPages}
                      </span>
                      <span className="text-[#00D68F]">{pct}%</span>
                    </div>
                  </div>
                </div>
                <span className="hidden sm:inline-flex min-h-[40px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold items-center gap-1.5 shrink-0 group-hover:bg-[#00C07F] transition-colors">
                  Resume
                  <ChevronRight className="w-4 h-4" />
                </span>
              </div>
            );
          })()}

          {/* Subject Folder Filter + Format Filter + Search + Sort + Grid/List Toggle */}
          <div className="space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <div className="relative flex-1 md:max-w-sm">
                <Search className="w-4 h-4 text-[#929B9B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search PDF, PPTX, EPUB..."
                  className="w-full min-h-[40px] rounded-xl bg-[#121719] border border-white/[0.08] pl-10 pr-9 text-xs text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="p-1 text-[#929B9B] hover:text-[#F5F7F7] absolute right-2.5 top-1/2 -translate-y-1/2"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as LibrarySortMode)}
                  aria-label="Sort library files"
                  className="h-10 flex-1 sm:flex-none rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                >
                  <option value="recent">Sort: Recent</option>
                  <option value="title">Sort: Title (A–Z)</option>
                  <option value="progress">Sort: Progress</option>
                  <option value="size">Sort: Size</option>
                </select>

                <div className="inline-flex p-1 rounded-xl bg-[#121719] border border-white/[0.08] h-10 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateViewMode('grid')}
                    aria-label="Grid view"
                    className={`w-8 h-full rounded-lg flex items-center justify-center ${
                      viewMode === 'grid'
                        ? 'bg-[#00D68F]/15 text-[#00D68F]'
                        : 'text-[#929B9B] hover:text-[#F5F7F7]'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateViewMode('list')}
                    aria-label="List view"
                    className={`w-8 h-full rounded-lg flex items-center justify-center ${
                      viewMode === 'list'
                        ? 'bg-[#00D68F]/15 text-[#00D68F]'
                        : 'text-[#929B9B] hover:text-[#F5F7F7]'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedSubjectFilter('all')}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap border ${
                  selectedSubjectFilter === 'all'
                    ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                    : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                }`}
              >
                All ({db.pdfDocuments.length})
              </button>
              {hasGeneralDocs && (
                <button
                  type="button"
                  onClick={() => setSelectedSubjectFilter('general')}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap border ${
                    selectedSubjectFilter === 'general'
                      ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                      : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                  }`}
                >
                  General (
                  {db.pdfDocuments.filter((d) => !d.subjectId || d.subjectId === 'general').length})
                </button>
              )}
              {db.subjects.map((sub) => {
                const count = db.pdfDocuments.filter((d) => d.subjectId === sub.id).length;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSelectedSubjectFilter(sub.id)}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap border ${
                      selectedSubjectFilter === sub.id
                        ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                        : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    {sub.name} ({count})
                  </button>
                );
              })}

              {availableFormats.size > 1 && (
                <>
                  <span className="h-5 w-px bg-white/[0.1] shrink-0 mx-0.5" />
                  {(['all', 'pdf', 'pptx', 'epub'] as const)
                    .filter((f) => f === 'all' || availableFormats.has(f))
                    .map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setFormatFilter(fmt)}
                        className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-mono font-semibold uppercase whitespace-nowrap border ${
                          formatFilter === fmt
                            ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                            : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                        }`}
                      >
                        {fmt === 'all' ? 'All Types' : fmt}
                      </button>
                    ))}
                </>
              )}
            </div>
          </div>

          {/* Document Bookshelf (Grid or List with Real Cover Thumbnails & Safe 3-Dot Menu) */}
          {filteredDocs.length === 0 ? (
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-8 sm:p-10 text-center space-y-3">
              <FolderOpen className="w-10 h-10 text-[#929B9B] mx-auto" />
              <h3 className="text-base font-semibold text-[#F5F7F7]">
                {db.pdfDocuments.length === 0
                  ? 'Your library is empty'
                  : 'No matching files found'}
              </h3>
              <p className="text-xs text-[#929B9B] max-w-md mx-auto leading-relaxed">
                {db.pdfDocuments.length === 0
                  ? 'Import PDF, PowerPoint (.pptx), or eBook (.epub) files for offline reading, bookmarks, notes, and read-aloud.'
                  : 'Try clearing your search or switching folders.'}
              </p>
              {db.pdfDocuments.length === 0 ? (
                <label className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer mt-2">
                  <Plus className="w-4 h-4" />
                  Import PDF / PPTX / EPUB
                  <input
                    type="file"
                    accept="application/pdf,.pdf,.pptx,.epub,application/epub+zip,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                    multiple
                    onChange={handleImportFiles}
                    className="hidden"
                  />
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedSubjectFilter('all');
                    setFormatFilter('all');
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.12] text-xs font-medium text-[#F5F7F7] hover:border-[#00D68F]/50"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {filteredDocs.map((doc) => {
                const sub = db.subjects.find((s) => s.id === doc.subjectId);
                const prog = db.pdfProgress[doc.id];
                const pct = getPdfCompletionPercent(doc, prog);
                const fmt = detectDocumentFormat(doc.fileName, doc.docFormat);
                const units = getUnitLabels(fmt);
                const sizeLabel = formatFileSize(doc.fileSizeBytes);
                const menuOpen = openCardMenuId === doc.id;
                const confirmingDel = confirmDeleteDocId === doc.id;
                return (
                  <div
                    key={doc.id}
                    className="relative rounded-2xl bg-[#121719] border border-white/[0.08] hover:border-[#00D68F]/45 transition-colors p-2.5 sm:p-3 flex flex-col gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => void openReader(doc)}
                      className="block w-full text-left"
                    >
                      <PdfCoverThumbnail
                        docId={doc.id}
                        title={doc.title}
                        docFormat={fmt}
                        className="w-full aspect-[3/4]"
                      />
                    </button>

                    <div className="space-y-1.5 min-w-0 flex-1 flex flex-col justify-between">
                      <div className="flex items-start gap-1">
                        {renamingId === doc.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (renameValue.trim() && onRenamePdfDocument) {
                                onRenamePdfDocument(doc.id, renameValue.trim());
                              }
                              setRenamingId(null);
                            }}
                            className="flex flex-col gap-1 flex-1 min-w-0"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              className="w-full min-h-[32px] rounded-lg bg-[#0D1012] border border-[#00D68F] px-2 text-[11px] text-[#F5F7F7]"
                            />
                            <div className="flex gap-1">
                              <button
                                type="submit"
                                className="flex-1 min-h-[26px] rounded-lg bg-[#00D68F] text-[#050607] text-[10px] font-semibold"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamingId(null)}
                                className="flex-1 min-h-[26px] rounded-lg bg-[#0D1012] border border-white/[0.1] text-[#929B9B] text-[10px]"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => void openReader(doc)}
                              className="flex-1 min-w-0 text-left text-xs font-semibold text-[#F5F7F7] line-clamp-2 leading-snug"
                            >
                              {doc.title}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteDocId(null);
                                setOpenCardMenuId(menuOpen ? null : doc.id);
                              }}
                              aria-label="File options"
                              className="p-1 -mr-1 text-[#929B9B] hover:text-[#F5F7F7] shrink-0"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>

                      <div className="space-y-1">
                        <div className="h-1 w-full rounded-full bg-[#0D1012] overflow-hidden">
                          <div
                            className="h-full bg-[#00D68F]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums text-[#929B9B]">
                          <span className="truncate">{sub?.name || 'General'}</span>
                          <span className="shrink-0">
                            {units.short}{prog?.lastReadPage || 1}/{doc.totalPages} · {sizeLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    {menuOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-2 bottom-11 z-30 w-44 rounded-xl bg-[#0D1012] border border-white/[0.14] shadow-2xl p-1 space-y-0.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => void openReader(doc)}
                          className="w-full px-2.5 py-2 rounded-lg text-left text-[#F5F7F7] hover:bg-white/[0.06] flex items-center gap-2"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-[#00D68F]" />
                          Open
                        </button>
                        {onRenamePdfDocument && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(doc.id);
                              setRenameValue(doc.title);
                              setOpenCardMenuId(null);
                              setConfirmDeleteDocId(null);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg text-left text-[#F5F7F7] hover:bg-white/[0.06] flex items-center gap-2"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Rename
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleShareOrPrintDoc(doc, 'share')}
                          className="w-full px-2.5 py-2 rounded-lg text-left text-[#F5F7F7] hover:bg-white/[0.06] flex items-center gap-2"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          Share
                        </button>
                        {fmt === 'pdf' && (
                          <button
                            type="button"
                            onClick={() => void handleShareOrPrintDoc(doc, 'print')}
                            className="w-full px-2.5 py-2 rounded-lg text-left text-[#F5F7F7] hover:bg-white/[0.06] flex items-center gap-2"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Print
                          </button>
                        )}
                        {confirmingDel ? (
                          <div className="flex gap-1 p-1 pt-1.5 border-t border-white/[0.08]">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDocId(null)}
                              className="flex-1 min-h-[30px] rounded-lg bg-[#121719] text-[#929B9B] text-[11px]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRemoveDocument(doc.id)}
                              className="flex-1 min-h-[30px] rounded-lg bg-red-500 text-white text-[11px] font-semibold"
                            >
                              Delete
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDocId(doc.id)}
                            className="w-full px-2.5 py-2 rounded-lg text-left text-red-400 hover:bg-red-500/10 flex items-center gap-2"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredDocs.map((doc) => {
                const sub = db.subjects.find((s) => s.id === doc.subjectId);
                const prog = db.pdfProgress[doc.id];
                const pct = getPdfCompletionPercent(doc, prog);
                const fmt = detectDocumentFormat(doc.fileName, doc.docFormat);
                const units = getUnitLabels(fmt);
                const sizeLabel = formatFileSize(doc.fileSizeBytes);
                const menuOpen = openCardMenuId === doc.id;
                const confirmingDel = confirmDeleteDocId === doc.id;
                return (
                  <div
                    key={doc.id}
                    className="relative rounded-2xl bg-[#121719] border border-white/[0.08] hover:border-[#00D68F]/45 transition-colors p-3 flex items-center gap-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => void openReader(doc)}
                      className="shrink-0"
                    >
                      <PdfCoverThumbnail
                        docId={doc.id}
                        title={doc.title}
                        docFormat={fmt}
                        className="w-12 h-16"
                      />
                    </button>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      {renamingId === doc.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (renameValue.trim() && onRenamePdfDocument) {
                              onRenamePdfDocument(doc.id, renameValue.trim());
                            }
                            setRenamingId(null);
                          }}
                          className="flex flex-wrap gap-1.5"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="flex-1 min-w-[140px] min-h-[34px] rounded-lg bg-[#0D1012] border border-[#00D68F] px-2.5 text-xs text-[#F5F7F7]"
                          />
                          <button
                            type="submit"
                            className="px-3 min-h-[34px] rounded-lg bg-[#00D68F] text-[#050607] text-[11px] font-semibold"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="px-2.5 min-h-[34px] rounded-lg bg-[#0D1012] border border-white/[0.1] text-[#929B9B] text-[11px]"
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void openReader(doc)}
                          className="block w-full text-left text-sm font-semibold text-[#F5F7F7] truncate"
                        >
                          {doc.title}
                        </button>
                      )}
                      <p className="text-[11px] text-[#929B9B] truncate">
                        {fmt.toUpperCase()} · {sub?.name || 'General'} · {units.short}
                        {prog?.lastReadPage || 1}/{doc.totalPages} · {sizeLabel}
                      </p>
                      <div className="h-1 w-full max-w-xs rounded-full bg-[#0D1012] overflow-hidden">
                        <div
                          className="h-full bg-[#00D68F]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteDocId(null);
                        setOpenCardMenuId(menuOpen ? null : doc.id);
                      }}
                      aria-label="File options"
                      className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7] shrink-0"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {menuOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-3 top-14 z-30 w-44 rounded-xl bg-[#0D1012] border border-white/[0.14] shadow-2xl p-1 space-y-0.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => void openReader(doc)}
                          className="w-full px-2.5 py-2 rounded-lg text-left text-[#F5F7F7] hover:bg-white/[0.06] flex items-center gap-2"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-[#00D68F]" />
                          Open
                        </button>
                        {onRenamePdfDocument && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(doc.id);
                              setRenameValue(doc.title);
                              setOpenCardMenuId(null);
                              setConfirmDeleteDocId(null);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg text-left text-[#F5F7F7] hover:bg-white/[0.06] flex items-center gap-2"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Rename
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleShareOrPrintDoc(doc, 'share')}
                          className="w-full px-2.5 py-2 rounded-lg text-left text-[#F5F7F7] hover:bg-white/[0.06] flex items-center gap-2"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          Share
                        </button>
                        {fmt === 'pdf' && (
                          <button
                            type="button"
                            onClick={() => void handleShareOrPrintDoc(doc, 'print')}
                            className="w-full px-2.5 py-2 rounded-lg text-left text-[#F5F7F7] hover:bg-white/[0.06] flex items-center gap-2"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Print
                          </button>
                        )}
                        {confirmingDel ? (
                          <div className="flex gap-1 p-1 pt-1.5 border-t border-white/[0.08]">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDocId(null)}
                              className="flex-1 min-h-[30px] rounded-lg bg-[#121719] text-[#929B9B] text-[11px]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRemoveDocument(doc.id)}
                              className="flex-1 min-h-[30px] rounded-lg bg-red-500 text-white text-[11px] font-semibold"
                            >
                              Delete
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDocId(doc.id)}
                            className="w-full px-2.5 py-2 rounded-lg text-left text-red-400 hover:bg-red-500/10 flex items-center gap-2"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
