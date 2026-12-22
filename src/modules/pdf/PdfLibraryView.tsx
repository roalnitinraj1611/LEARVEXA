import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { PdfPageCanvasEditor } from './PdfPageCanvasEditor';
import { exportAnnotatedPdfBytes } from './pdfExportAnnotations';
import { printPdfBytesSafely } from '../../core/pdfPrintHelper';

// Configure local Vite-bundled PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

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
  const [importSubjectId, setImportSubjectId] = useState(
    db.subjects[0]?.id || 'general'
  );
  const [importError, setImportError] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  // Reader State
  const [activeDoc, setActiveDoc] = useState<PDFDocumentRecord | null>(null);
  const [pdfProxy, setPdfProxy] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.2);
  const [readerError, setReaderError] = useState('');
  const [pageTextExcerpt, setPageTextExcerpt] = useState('');
  const [highlightInput, setHighlightInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [showSidebarTools, setShowSidebarTools] = useState(false);
  const [showEditToolbar, setShowEditToolbar] = useState(false);
  const [zenReadMode, setZenReadMode] = useState(false);
  const [docTextQuery, setDocTextQuery] = useState('');
  const [textMatches, setTextMatches] = useState<Array<{ page: number; excerpt: string }>>([]);
  const [searchingDoc, setSearchingDoc] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasRenderTick, setCanvasRenderTick] = useState(0);

  // Interactive PDF Annotation Editor State
  const [activeTool, setActiveTool] = useState<PdfAnnotationTool>('hand');
  const [activeColor, setActiveColor] = useState<string>('#FACC15');
  const [strokeSize, setStrokeSize] = useState<'thin' | 'medium' | 'thick'>('medium');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [undoStacks, setUndoStacks] = useState<Record<string, PdfPageAnnotation[][]>>({});
  const [redoStacks, setRedoStacks] = useState<Record<string, PdfPageAnnotation[][]>>({});
  const latestProgressRef = useRef(db.pdfProgress);
  latestProgressRef.current = db.pdfProgress;

  // PC Keyboard Navigation (ArrowLeft / ArrowRight / PageUp / PageDown / Escape)
  useEffect(() => {
    if (!activeDoc || !pdfProxy) return;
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
        setCurrentPage((p) => Math.min(pdfProxy.numPages, p + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setCurrentPage((p) => Math.max(1, p - 1));
      } else if (e.key === 'Escape') {
        if (showSidebarTools) {
          setShowSidebarTools(false);
        } else if (zenReadMode) {
          setZenReadMode(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDoc, pdfProxy, showSidebarTools, zenReadMode]);

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setImportError('');
    setIsImporting(true);

    try {
      for (const file of Array.from(files)) {
        if (
          file.type !== 'application/pdf' &&
          !file.name.toLowerCase().endsWith('.pdf')
        ) {
          setImportError(`Skipped "${file.name}": only valid PDF files are accepted.`);
          continue;
        }
        const buffer = await file.arrayBuffer();
        // Validate PDF magic header %PDF-
        const headerBytes = new Uint8Array(buffer.slice(0, 5));
        const headerStr = String.fromCharCode(...headerBytes);
        if (!headerStr.startsWith('%PDF-')) {
          setImportError(`"${file.name}" failed local PDF header validation.`);
          continue;
        }

        const loadingTask = pdfjsLib.getDocument({ data: buffer.slice(0) });
        const doc = await loadingTask.promise;
        const totalPages = doc.numPages;
        const docId = `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        await savePdfBlob(docId, buffer);

        const nowIso = new Date().toISOString();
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
        });
      }
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Failed to import local PDF file.'
      );
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  const openReader = async (docRecord: PDFDocumentRecord) => {
    setReaderError('');
    try {
      const blobBuffer = await getPdfBlob(docRecord.id);
      if (!blobBuffer) {
        setReaderError(
          'This PDF file is not available on this device. Please re-import it.'
        );
        return;
      }
      const loaded = await pdfjsLib.getDocument({ data: blobBuffer.slice(0) }).promise;
      const savedProgress = db.pdfProgress[docRecord.id];
      const startPage = Math.min(
        loaded.numPages,
        Math.max(1, savedProgress?.lastReadPage || 1)
      );
      setPdfProxy(loaded);
      setActiveDoc(docRecord);
      setCurrentPage(startPage);
    } catch (err) {
      setReaderError(
        err instanceof Error ? err.message : 'Unable to open local PDF document.'
      );
    }
  };

  // Render active page onto canvas
  useEffect(() => {
    let cancelled = false;
    async function render() {
      if (!pdfProxy || !canvasRef.current || !activeDoc) return;
      try {
        const page = await pdfProxy.getPage(currentPage);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        if (!cancelled) {
          setCanvasRenderTick((t) => t + 1);
        }

        const textContent = await page.getTextContent();
        if (!cancelled) {
          const snippet = textContent.items
            .map((item) => ('str' in item ? item.str : ''))
            .join(' ')
            .slice(0, 320);
          setPageTextExcerpt(snippet);
        }

        // Persist last-read page using freshest progress ref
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
      } catch {
        // Ignore transient cancellation
      }
    }
    render();
    return () => {
      cancelled = true;
    };
  }, [pdfProxy, currentPage, scale, activeDoc?.id, zenReadMode]);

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
    await deletePdfBlob(docId).catch(() => {});
    onDeletePdfDocument(docId);
    if (activeDoc?.id === docId) {
      setActiveDoc(null);
      setPdfProxy(null);
    }
  };

  const handleSearchInsidePdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfProxy || !docTextQuery.trim()) {
      setTextMatches([]);
      return;
    }
    setSearchingDoc(true);
    const q = docTextQuery.trim().toLowerCase();
    const hits: Array<{ page: number; excerpt: string }> = [];
    try {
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

  const handleShareOrPrintActive = async (action: 'print' | 'share') => {
    if (!activeDoc) return;
    const buf = await getPdfBlob(activeDoc.id);
    if (!buf) {
      setReaderError('Local PDF binary missing.');
      return;
    }

    if (action === 'print') {
      const annotationsMap = db.pdfProgress[activeDoc.id]?.annotations || {};
      const hasMarks = Object.values(annotationsMap).some((arr) => arr && arr.length > 0);
      const printableBytes = hasMarks
        ? await exportAnnotatedPdfBytes(buf, annotationsMap)
        : buf;
      const ok = await printPdfBytesSafely(printableBytes, activeDoc.title);
      if (!ok) {
        const safeBytes = new Uint8Array(
          printableBytes instanceof ArrayBuffer
            ? printableBytes
            : new Uint8Array(printableBytes)
        );
        const fallbackBlob = new Blob([safeBytes], { type: 'application/pdf' });
        const fallbackUrl = URL.createObjectURL(fallbackBlob);
        const a = document.createElement('a');
        a.href = fallbackUrl;
        a.download = activeDoc.fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(fallbackUrl), 1500);
      }
      return;
    }

    const blob = new Blob([buf], { type: 'application/pdf' });
    if (typeof navigator !== 'undefined' && navigator.share) {
      const file = new File([blob], activeDoc.fileName, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: activeDoc.title, files: [file] });
        return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeDoc.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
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
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const baseName = activeDoc.fileName.replace(/\.pdf$/i, '');
      a.href = url;
      a.download = `${baseName}_edited.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2500);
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

  const filteredDocs = db.pdfDocuments.filter((doc) => {
    const matchesSubject =
      selectedSubjectFilter === 'all' || doc.subjectId === selectedSubjectFilter;
    const matchesSearch =
      !searchQuery.trim() ||
      doc.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.fileName.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSubject && matchesSearch;
  });

  const recentDocs = [...db.pdfDocuments]
    .sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt))
    .slice(0, 3);

  // Active Local PDF Reader View
  if (activeDoc && pdfProxy) {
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

    const handlePrevPage = () => setCurrentPage((p) => Math.max(1, p - 1));
    const handleNextPage = () =>
      setCurrentPage((p) => Math.min(activeDoc.totalPages, p + 1));

    const handleToggleEditToolbar = () => {
      setShowEditToolbar((prev) => {
        const next = !prev;
        if (!next) {
          setActiveTool('hand');
        } else if (activeTool === 'hand') {
          setActiveTool('pen');
        }
        return next;
      });
    };

    const readerBody = (
      <div
        className={
          zenReadMode
            ? `fixed inset-0 ${focusLockEmbedded ? 'z-[98]' : 'z-50'} bg-[#050607] text-[#F5F7F7] flex flex-col overflow-hidden`
            : 'space-y-3 pb-24'
        }
      >
        {/* Slim Uncluttered Top Bar */}
        <div
          className={`flex items-center justify-between gap-2 ${
            zenReadMode
              ? 'px-3 sm:px-5 py-2.5 bg-[#0D1012]/95 border-b border-white/[0.08] shrink-0'
              : 'rounded-2xl bg-[#121719] border border-white/[0.08] px-3 py-2.5'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                setActiveDoc(null);
                setPdfProxy(null);
                setActiveTool('hand');
                setShowEditToolbar(false);
                setShowSidebarTools(false);
                setZenReadMode(false);
              }}
              className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center gap-1 shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Library</span>
            </button>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-semibold text-[#F5F7F7] truncate">
                {activeDoc.title}
              </h2>
              <p className="text-[11px] font-mono tabular-nums text-[#929B9B]">
                p.{currentPage}/{activeDoc.totalPages} ·{' '}
                {Math.round((currentPage / activeDoc.totalPages) * 100)}%
                {totalAnnotationCount > 0 ? ` · ${totalAnnotationCount} marks` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleBookmark}
              title={isBookmarked ? 'Remove Bookmark' : 'Bookmark Page'}
              aria-label={isBookmarked ? 'Remove Bookmark' : 'Bookmark Page'}
              className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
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

            <button
              type="button"
              onClick={handleToggleEditToolbar}
              title={showEditToolbar ? 'Done Editing (Return to Read)' : 'Pen & Highlight Tools'}
              className={`min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                showEditToolbar
                  ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                  : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7] hover:border-[#00D68F]/50'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>{showEditToolbar ? 'Done' : 'Edit'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSidebarTools((v) => !v)}
              title="Search, Bookmarks & Notes"
              className={`min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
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
              onClick={() => setZenReadMode((z) => !z)}
              title={zenReadMode ? 'Exit Fullscreen Reader' : 'Fullscreen Clean Read'}
              aria-label={zenReadMode ? 'Exit Fullscreen Reader' : 'Fullscreen Clean Read'}
              className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                zenReadMode
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                  : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
              }`}
            >
              {zenReadMode ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
              <span className="hidden lg:inline">
                {zenReadMode ? 'Exit Full' : 'Full Read'}
              </span>
            </button>
          </div>
        </div>

        {/* Collapsible PDF Annotation & Edit Toolbar (Only visible when Edit is active) */}
        {showEditToolbar && (
          <div className={zenReadMode ? 'px-3 sm:px-5 shrink-0' : ''}>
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

        {readerError && (
          <div
            className={`${
              zenReadMode ? 'mx-3 sm:mx-5 shrink-0 ' : ''
            }rounded-xl bg-red-500/10 border border-red-500/30 p-3 flex items-center justify-between text-xs text-red-400`}
          >
            <span>{readerError}</span>
            <button type="button" onClick={() => setReaderError('')}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Spacious Pure PDF Reading Canvas */}
        <div
          className={
            zenReadMode
              ? 'flex-1 overflow-auto p-2 sm:p-5 pb-24 flex justify-center items-start'
              : 'rounded-2xl bg-[#0D1012] border border-white/[0.08] p-2 sm:p-5 overflow-x-auto flex justify-center min-h-[68dvh]'
          }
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
          />
        </div>

        {/* Sleek Floating Bottom Reading Navigation & Zoom Capsule */}
        <div
          className={`fixed left-1/2 -translate-x-1/2 ${
            focusLockEmbedded ? 'z-[99]' : 'z-40'
          } ${
            zenReadMode || focusLockEmbedded
              ? 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
              : 'bottom-[calc(4.6rem+env(safe-area-inset-bottom))] md:bottom-4'
          } max-w-[calc(100vw-1rem)]`}
        >
          <div className="rounded-2xl bg-[#121719]/95 backdrop-blur-md border border-white/[0.12] px-2.5 py-1.5 shadow-2xl flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={handlePrevPage}
              disabled={currentPage <= 1}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] disabled:opacity-35"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1 px-1">
              <input
                type="number"
                min={1}
                max={activeDoc.totalPages}
                value={currentPage}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (v >= 1 && v <= activeDoc.totalPages) setCurrentPage(v);
                }}
                aria-label="Current page number"
                className="w-12 min-h-[36px] rounded-lg bg-[#0D1012] border border-white/[0.08] text-center text-xs font-mono tabular-nums text-[#F5F7F7]"
              />
              <span className="text-xs font-mono tabular-nums text-[#929B9B] whitespace-nowrap">
                / {activeDoc.totalPages}
              </span>
            </div>

            <button
              type="button"
              onClick={handleNextPage}
              disabled={currentPage >= activeDoc.totalPages}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] disabled:opacity-35"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <span className="h-5 w-px bg-white/[0.1] mx-0.5 shrink-0" />

            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7]"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-mono tabular-nums text-[#929B9B] w-10 text-center shrink-0 hidden sm:inline">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(2.4, +(s + 0.15).toFixed(2)))}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7]"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <span className="h-5 w-px bg-white/[0.1] mx-0.5 shrink-0 hidden sm:inline-block" />

            <button
              type="button"
              onClick={() => handleShareOrPrintActive('print')}
              className="hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7]"
              title="Print PDF"
              aria-label="Print PDF"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleShareOrPrintActive('share')}
              className="hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7]"
              title="Share PDF"
              aria-label="Share PDF"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Non-blocking Slide-Over Study Tools Drawer (Search, Bookmarks, Saved Highlights, Notes) */}
        {showSidebarTools &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              className={`fixed inset-0 ${
                focusLockEmbedded ? 'z-[110]' : 'z-[70]'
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
                      Page {currentPage} of {activeDoc.totalPages}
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

                {/* Quick Print & Share on Mobile */}
                <div className="grid grid-cols-2 gap-2 sm:hidden">
                  <button
                    type="button"
                    onClick={() => handleShareOrPrintActive('print')}
                    className="min-h-[42px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] inline-flex items-center justify-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShareOrPrintActive('share')}
                    className="min-h-[42px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] inline-flex items-center justify-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share PDF
                  </button>
                </div>

                {/* Search Inside PDF Text */}
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 space-y-3">
                  <h4 className="text-xs font-semibold text-[#F5F7F7]">
                    Search Document Text
                  </h4>
                  <form onSubmit={handleSearchInsidePdf} className="flex gap-2">
                    <input
                      type="text"
                      value={docTextQuery}
                      onChange={(e) => setDocTextQuery(e.target.value)}
                      placeholder="Find keyword in PDF..."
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
                  {textMatches.length > 0 && (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1">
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
                          <span className="font-mono text-[#00D68F]">p.{hit.page}: </span>
                          <span className="text-[#929B9B]">{hit.excerpt}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Bookmarks */}
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 space-y-2.5">
                  <h4 className="text-xs font-semibold text-[#F5F7F7]">
                    Bookmarked Pages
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
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-[#121719] border border-white/[0.08] text-xs font-mono text-[#00D68F] hover:border-[#00D68F]"
                        >
                          p.{pg}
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
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-[#F5F7F7] inline-flex items-center gap-1.5">
                      <Highlighter className="w-4 h-4 text-[#00D68F]" />
                      Saved Text Excerpts
                    </h4>
                    {pageTextExcerpt && (
                      <button
                        type="button"
                        onClick={() => setHighlightInput(pageTextExcerpt)}
                        className="text-[11px] text-[#438BFF] hover:underline"
                      >
                        Grab Page Text
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={highlightInput}
                    onChange={(e) => setHighlightInput(e.target.value)}
                    placeholder="Save a key quote or definition from this page..."
                    className="w-full rounded-xl bg-[#121719] border border-white/[0.08] p-2.5 text-xs text-[#F5F7F7]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveHighlight}
                    className="w-full min-h-[40px] rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/40 text-xs font-medium text-[#00D68F]"
                  >
                    Save Excerpt (p.{currentPage})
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
                            <span className="font-mono text-[#00D68F]">p.{hl.page}: </span>
                            <span className="text-[#929B9B]">{hl.text}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteHighlight(hl.id)}
                            className="p-1 text-[#929B9B] hover:text-red-400 shrink-0"
                            aria-label="Delete highlight"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Personal Page Notes */}
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 space-y-3">
                  <h4 className="text-xs font-semibold text-[#F5F7F7] inline-flex items-center gap-1.5">
                    <StickyNote className="w-4 h-4 text-[#438BFF]" />
                    Personal Page Notes
                  </h4>
                  <textarea
                    rows={3}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder={`Write personal notes for page ${currentPage}...`}
                    className="w-full rounded-xl bg-[#121719] border border-white/[0.08] p-2.5 text-xs text-[#F5F7F7]"
                  />
                  <button
                    type="button"
                    onClick={handleSavePageNote}
                    className="w-full min-h-[40px] rounded-xl bg-[#438BFF] text-white text-xs font-semibold"
                  >
                    Save Note Locally
                  </button>
                  {docNotes.length > 0 && (
                    <div className="space-y-2 max-h-44 overflow-y-auto pt-2 border-t border-white/[0.06]">
                      {docNotes.map((note) => (
                        <div
                          key={note.id}
                          className="p-2.5 rounded-lg bg-[#121719] text-xs space-y-1"
                        >
                          <div className="font-medium text-[#F5F7F7]">{note.title}</div>
                          <div className="text-[#929B9B]">{note.content}</div>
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

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F7F7]">
            {libraryTab === 'flashcards'
              ? 'Flashcards & Quick Revision'
              : libraryTab === 'notes'
              ? 'Smart Note Studio'
              : 'PDF Library & Reader'}
          </h1>
          <p className="mt-1 text-sm text-[#929B9B]">
            {libraryTab === 'flashcards'
              ? 'Build Q&A cards from your notes and run 5-minute offline active recall sessions.'
              : libraryTab === 'notes'
              ? 'Type or dictate rich formatted notes, sketch 2D diagrams, and export clean PDFs offline.'
              : 'Read textbooks and notes completely offline.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-[#121719] border border-white/[0.08] h-10 overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setLibraryTab('pdfs')}
              className={`h-full px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                libraryTab === 'pdfs'
                  ? 'bg-[#00D68F] text-[#050607] font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>PDFs ({db.pdfDocuments.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setLibraryTab('notes')}
              className={`h-full px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                libraryTab === 'notes'
                  ? 'bg-[#00D68F] text-[#050607] font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              <PenTool className="w-3.5 h-3.5 shrink-0" />
              <span>Note Studio ({(db.studyNotes || []).length})</span>
            </button>
            <button
              type="button"
              onClick={() => setLibraryTab('flashcards')}
              className={`h-full px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                libraryTab === 'flashcards'
                  ? 'bg-[#438BFF] text-white font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Flashcards ({(db.flashcards || []).length})</span>
            </button>
          </div>

          {libraryTab === 'pdfs' && (
            <>
              <select
                value={importSubjectId}
                onChange={(e) => setImportSubjectId(e.target.value)}
                className="h-10 rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                aria-label="Folder subject for imported PDF"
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
                <span>{isImporting ? 'Importing...' : 'Import PDF'}</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  onChange={handleImportFiles}
                  className="hidden"
                />
              </label>
            </>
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

      {/* Search & Subject Folders */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedSubjectFilter('all')}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap border ${
              selectedSubjectFilter === 'all'
                ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
            }`}
          >
            All Subjects ({db.pdfDocuments.length})
          </button>
          {db.subjects.map((sub) => {
            const count = db.pdfDocuments.filter((d) => d.subjectId === sub.id).length;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSelectedSubjectFilter(sub.id)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap border ${
                  selectedSubjectFilter === sub.id
                    ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                    : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                }`}
              >
                {sub.name} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#929B9B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search PDFs..."
            className="w-full min-h-[42px] rounded-xl bg-[#121719] border border-white/[0.08] pl-10 pr-4 text-xs text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]"
          />
        </div>
      </div>

      {/* Recently Opened */}
      {recentDocs.length > 0 && !searchQuery && selectedSubjectFilter === 'all' && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-[#F5F7F7]">Recently Opened</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {recentDocs.map((doc) => {
              const prog = db.pdfProgress[doc.id];
              const pct = getPdfCompletionPercent(doc, prog);
              const sub = db.subjects.find((s) => s.id === doc.subjectId);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => openReader(doc)}
                  className="text-left rounded-2xl bg-[#121719] border border-white/[0.08] p-4 hover:border-[#00D68F]/50 transition-colors space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs text-[#929B9B]">
                    <span>{sub?.name || 'General'}</span>
                    <span className="font-mono tabular-nums text-[#00D68F]">{pct}%</span>
                  </div>
                  <p className="text-sm font-semibold text-[#F5F7F7] truncate">
                    {doc.title}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-[#929B9B]">
                    Page {prog?.lastReadPage || 1} / {doc.totalPages}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Document Grid */}
      {filteredDocs.length === 0 ? (
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-10 text-center space-y-3">
          <FolderOpen className="w-10 h-10 text-[#929B9B] mx-auto" />
          <h3 className="text-base font-semibold text-[#F5F7F7]">
            {db.pdfDocuments.length === 0
              ? 'Your local PDF library is empty'
              : 'No matching PDFs in this folder'}
          </h3>
          <p className="text-xs text-[#929B9B] max-w-md mx-auto leading-relaxed">
            Import PDFs from your device for offline reading, bookmarks, and notes.
          </p>
          <label className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer mt-2">
            <Plus className="w-4 h-4" />
            Select PDF from Device
            <input
              type="file"
              accept="application/pdf,.pdf"
              multiple
              onChange={handleImportFiles}
              className="hidden"
            />
          </label>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredDocs.map((doc) => {
            const sub = db.subjects.find((s) => s.id === doc.subjectId);
            const prog = db.pdfProgress[doc.id];
            const pct = getPdfCompletionPercent(doc, prog);
            const sizeMb = (doc.fileSizeBytes / (1024 * 1024)).toFixed(2);
            return (
              <div
                key={doc.id}
                className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <FileText className="w-5 h-5 text-[#438BFF] shrink-0" />
                      {renamingId === doc.id ? (
                        <div className="flex gap-1.5 flex-1">
                          <input
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="flex-1 min-h-[30px] rounded-lg bg-[#0D1012] border border-[#00D68F] px-2 text-xs text-[#F5F7F7]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (renameValue.trim() && onRenamePdfDocument) {
                                onRenamePdfDocument(doc.id, renameValue.trim());
                              }
                              setRenamingId(null);
                            }}
                            className="px-2 rounded-lg bg-[#00D68F] text-[#050607] text-[11px] font-semibold"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <h3 className="text-sm font-semibold text-[#F5F7F7] truncate">
                          {doc.title}
                        </h3>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onRenamePdfDocument && (
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(doc.id);
                            setRenameValue(doc.title);
                          }}
                          className="p-1.5 text-[#929B9B] hover:text-[#F5F7F7]"
                          aria-label="Rename local PDF"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveDocument(doc.id)}
                        className="p-1.5 text-[#929B9B] hover:text-red-400"
                        aria-label="Delete local PDF"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-[#929B9B]">
                    {sub?.name || 'General'} · {doc.totalPages} pages · {sizeMb} MB
                  </p>

                  <div className="pt-1">
                    <div className="h-1.5 w-full rounded-full bg-[#0D1012] overflow-hidden">
                      <div
                        className="h-full bg-[#00D68F]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#929B9B]">
                      <span>Last page: {prog?.lastReadPage || 1}</span>
                      <span>{prog?.bookmarks.length || 0} bookmarks</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openReader(doc)}
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-semibold text-[#F5F7F7] hover:border-[#00D68F] hover:text-[#00D68F] transition-colors"
                >
                  Open Offline Reader
                </button>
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
