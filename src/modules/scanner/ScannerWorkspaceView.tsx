import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crop,
  Download,
  Edit3,
  FileImage,
  FileText,
  Folder,
  ImagePlus,
  Languages,
  Printer,
  RefreshCw,
  RotateCw,
  Search,
  Share2,
  Sliders,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';
import { PDFDocumentRecord } from '../../core/types';
import { savePdfBlob } from '../../core/storage';
import {
  ExportFormat,
  OcrLanguage,
  PdfCompressionLevel,
  PdfPageSize,
  ScannerDocumentRecord,
  ScannerFolderRecord,
  ScannerPageAdjustments,
  ScannerPageRecord,
  ScannerQuad,
  ScannerRotation,
} from './scannerTypes';
import {
  computeDocumentSummary,
  replaceDocumentPages,
  saveScannerDocument,
} from './scannerStorage';
import {
  buildScannerPageFromImage,
  fileToNormalizedDataUrl,
  formatBytes,
  reprocessScannerPage,
} from './imageProcessing';
import {
  COMPRESSION_PRESETS,
  buildPdfFromPages,
  exportPageAsImage,
  importPdfFileToPageImages,
  printScannerPdf,
  sanitizeFilename,
  shareBytesFile,
  triggerBlobDownload,
  triggerBytesDownload,
} from './pdfExportEngine';
import { OCR_LANGUAGE_OPTIONS, runLocalOcr } from './ocrEngine';
import { CameraCaptureModal } from './CameraCaptureModal';
import { CropPerspectiveEditor } from './CropPerspectiveEditor';
import { FilterAdjustEditor } from './FilterAdjustEditor';

interface ScannerWorkspaceViewProps {
  document: ScannerDocumentRecord;
  initialPages: ScannerPageRecord[];
  folders: ScannerFolderRecord[];
  onBack: () => void;
  onDocumentUpdated: (doc: ScannerDocumentRecord) => void;
  onSendToPdfLibrary?: (pdfDoc: PDFDocumentRecord) => void;
}

export const ScannerWorkspaceView: React.FC<ScannerWorkspaceViewProps> = ({
  document: initialDoc,
  initialPages,
  folders,
  onBack,
  onDocumentUpdated,
  onSendToPdfLibrary,
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);

  const [doc, setDoc] = useState<ScannerDocumentRecord>(initialDoc);
  const [pages, setPages] = useState<ScannerPageRecord[]>(initialPages);
  const [selectedPageIdx, setSelectedPageIdx] = useState<number>(0);

  // Rename state
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(initialDoc.title);

  // Editors / Modals
  const [showCamera, setShowCamera] = useState(false);
  const [cropPageId, setCropPageId] = useState<string | null>(null);
  const [filterPageId, setFilterPageId] = useState<string | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showOcrPanel, setShowOcrPanel] = useState(false);

  // Feedback / Busy
  const [busyLabel, setBusyLabel] = useState('');
  const [toastMsg, setToastMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeletePageId, setConfirmDeletePageId] = useState<string | null>(null);

  // OCR state
  const [ocrLang, setOcrLang] = useState<OcrLanguage>('eng+hin');
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrSearch, setOcrSearch] = useState('');
  const [ocrCopied, setOcrCopied] = useState(false);

  // Export state
  const [exportFormat, setExportFormat] = useState<ExportFormat>('pdf');
  const [exportName, setExportName] = useState(initialDoc.title);
  const [pageSize, setPageSize] = useState<PdfPageSize>(initialDoc.lastPageSize || 'a4');
  const [compression, setCompression] = useState<PdfCompressionLevel>(
    initialDoc.lastCompression || 'balanced'
  );
  const [exportBuilding, setExportBuilding] = useState(false);
  const [exportBusyAction, setExportBusyAction] = useState('');
  const [exportPreviewPageIdx, setExportPreviewPageIdx] = useState<number>(0);
  const [previewPdfBytes, setPreviewPdfBytes] = useState<Uint8Array | null>(null);
  const [previewImgBlob, setPreviewImgBlob] = useState<Blob | null>(null);
  const [previewImgUrl, setPreviewImgUrl] = useState<string | null>(null);
  const [previewByteSize, setPreviewByteSize] = useState<number>(0);
  const [exportError, setExportError] = useState('');

  const showToast = (kind: 'ok' | 'err', text: string) => {
    setToastMsg({ kind, text });
    window.setTimeout(() => {
      setToastMsg((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  };

  const activePage = pages[selectedPageIdx] || pages[0] || null;

  useEffect(() => {
    if (selectedPageIdx >= pages.length && pages.length > 0) {
      setSelectedPageIdx(pages.length - 1);
    }
  }, [pages.length, selectedPageIdx]);

  // Clean up preview URLs & OCR worker on unmount
  useEffect(() => {
    return () => {
      ocrAbortRef.current?.abort();
      if (previewImgUrl) URL.revokeObjectURL(previewImgUrl);
    };
  }, [previewImgUrl]);

  const persistState = async (
    nextPages: ScannerPageRecord[],
    docPatch?: Partial<ScannerDocumentRecord>
  ) => {
    const normalizedPages = nextPages.map((p, idx) => ({ ...p, orderIndex: idx }));
    const summary = computeDocumentSummary({ ...doc, ...(docPatch || {}) }, normalizedPages);
    await replaceDocumentPages(summary.id, normalizedPages);
    await saveScannerDocument(summary);
    setPages(normalizedPages);
    setDoc(summary);
    onDocumentUpdated(summary);
  };

  const handleRenameCommit = async () => {
    const trimmed = titleDraft.trim();
    setEditingTitle(false);
    if (!trimmed || trimmed === doc.title) {
      setTitleDraft(doc.title);
      return;
    }
    try {
      const updated = { ...doc, title: trimmed, updatedAt: new Date().toISOString() };
      await saveScannerDocument(updated);
      setDoc(updated);
      setExportName(trimmed);
      onDocumentUpdated(updated);
      showToast('ok', 'Document renamed.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Rename failed.');
      setTitleDraft(doc.title);
    }
  };

  const handleFolderChange = async (nextFolderId: string) => {
    const folderId = nextFolderId === '__none__' ? null : nextFolderId;
    try {
      const updated = { ...doc, folderId, updatedAt: new Date().toISOString() };
      await saveScannerDocument(updated);
      setDoc(updated);
      onDocumentUpdated(updated);
      showToast('ok', 'Folder updated.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not move document.');
    }
  };

  const addImagesAsPages = async (dataUrls: string[]) => {
    if (dataUrls.length === 0) return;
    setBusyLabel(`Auto-detecting & processing ${dataUrls.length} page${dataUrls.length === 1 ? '' : 's'}…`);
    try {
      const newPages: ScannerPageRecord[] = [];
      for (let i = 0; i < dataUrls.length; i++) {
        setBusyLabel(`Processing page ${i + 1} of ${dataUrls.length}…`);
        const built = await buildScannerPageFromImage(
          doc.id,
          pages.length + i,
          dataUrls[i],
          { autoCrop: true }
        );
        newPages.push(built);
      }
      const nextPages = [...pages, ...newPages];
      await persistState(nextPages);
      setSelectedPageIdx(nextPages.length - 1);
      const autoCount = newPages.filter((p) => p.autoDetected).length;
      showToast(
        'ok',
        `Added ${newPages.length} page${newPages.length === 1 ? '' : 's'} (${autoCount} auto-cropped).`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to process scanned images.');
    } finally {
      setBusyLabel('');
    }
  };

  const handleGalleryImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    e.target.value = '';
    setBusyLabel('Reading selected files…');
    try {
      const urls: string[] = [];
      for (const file of files) {
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          setBusyLabel(`Rendering PDF pages from ${file.name}…`);
          const pdfPages = await importPdfFileToPageImages(file, 25);
          for (const pp of pdfPages) urls.push(pp.dataUrl);
        } else if (file.type.startsWith('image/')) {
          const norm = await fileToNormalizedDataUrl(file, 2200, 0.92);
          urls.push(norm.dataUrl);
        }
      }
      if (urls.length === 0) {
        showToast('err', 'Select valid images (JPG/PNG/WebP) or PDF files.');
        return;
      }
      await addImagesAsPages(urls);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to import selected files.');
    } finally {
      setBusyLabel('');
    }
  };

  const handleQuickRotate = async () => {
    if (!activePage) return;
    setBusyLabel('Rotating page…');
    try {
      const nextRot = ((activePage.adjustments.rotation + 90) % 360) as ScannerRotation;
      const updated = await reprocessScannerPage(activePage, {
        adjustments: { ...activePage.adjustments, rotation: nextRot },
      });
      const nextPages = pages.map((p) => (p.id === updated.id ? updated : p));
      await persistState(nextPages);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Rotation failed.');
    } finally {
      setBusyLabel('');
    }
  };

  const handleMovePage = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    const next = [...pages];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    try {
      await persistState(next);
      setSelectedPageIdx(target);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to reorder pages.');
    }
  };

  const handleDeletePage = async (pageId: string) => {
    setConfirmDeletePageId(null);
    const next = pages.filter((p) => p.id !== pageId);
    try {
      await persistState(next);
      showToast('ok', 'Page removed.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to remove page.');
    }
  };

  const handleApplyCrop = async (
    corners: ScannerQuad,
    autoDetected: boolean,
    confidence: number
  ) => {
    const target = pages.find((p) => p.id === cropPageId);
    if (!target) return;
    const updated = await reprocessScannerPage(target, {
      corners,
      autoDetected,
      detectionConfidence: confidence,
    });
    const nextPages = pages.map((p) => (p.id === updated.id ? updated : p));
    await persistState(nextPages);
    setCropPageId(null);
    showToast('ok', 'Perspective crop applied.');
  };

  const handleApplyFilters = async (
    adjustments: ScannerPageAdjustments,
    applyToAll: boolean
  ) => {
    const targets = applyToAll
      ? pages
      : pages.filter((p) => p.id === filterPageId);
    if (targets.length === 0) return;

    const updatedMap = new Map<string, ScannerPageRecord>();
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (applyToAll) {
        setBusyLabel(`Applying filter to page ${i + 1} of ${targets.length}…`);
      }
      const nextAdj: ScannerPageAdjustments = applyToAll
        ? { ...adjustments, rotation: t.adjustments.rotation }
        : adjustments;
      const reprocessed = await reprocessScannerPage(t, { adjustments: nextAdj });
      updatedMap.set(t.id, reprocessed);
    }
    setBusyLabel('');
    const nextPages = pages.map((p) => updatedMap.get(p.id) || p);
    await persistState(nextPages);
    setFilterPageId(null);
    showToast(
      'ok',
      applyToAll ? `Filter applied to all ${targets.length} pages.` : 'Adjustments saved.'
    );
  };

  // ---------- OCR ----------
  const handleRunOcr = async (scope: 'current' | 'all') => {
    const targetIndexes =
      scope === 'current'
        ? activePage
          ? [selectedPageIdx]
          : []
        : pages.map((_, idx) => idx);
    if (targetIndexes.length === 0) return;

    ocrAbortRef.current?.abort();
    const controller = new AbortController();
    ocrAbortRef.current = controller;

    setOcrRunning(true);
    setOcrProgress(0);
    setOcrStatus('Preparing local OCR…');

    try {
      let nextPages = [...pages];
      let extractedPages = 0;
      for (let i = 0; i < targetIndexes.length; i++) {
        const pIdx = targetIndexes[i];
        const pg = nextPages[pIdx];
        if (!pg) continue;
        const result = await runLocalOcr(
          pg.processedDataUrl,
          ocrLang,
          (upd) => {
            const overall = Math.round(
              ((i + upd.progress / 100) / targetIndexes.length) * 100
            );
            setOcrProgress(overall);
            setOcrStatus(
              targetIndexes.length > 1
                ? `Page ${pIdx + 1}/${pages.length}: ${upd.status}`
                : upd.status
            );
          },
          controller.signal
        );
        nextPages[pIdx] = {
          ...pg,
          ocrText: result.text,
          ocrLanguage: ocrLang,
          ocrUpdatedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        if (result.text.trim()) extractedPages++;
      }
      await persistState(nextPages);
      if (extractedPages === 0) {
        showToast(
          'err',
          'OCR completed, but no clear text was detected. Try B&W or higher contrast.'
        );
      } else {
        showToast(
          'ok',
          `Extracted text from ${extractedPages} page${extractedPages === 1 ? '' : 's'}.`
        );
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'OCR failed.');
    } finally {
      setOcrRunning(false);
      setOcrStatus('');
      ocrAbortRef.current = null;
    }
  };

  const handleOcrTextEdit = async (text: string) => {
    if (!activePage) return;
    const nextPages = pages.map((p) =>
      p.id === activePage.id
        ? { ...p, ocrText: text, updatedAt: new Date().toISOString() }
        : p
    );
    await persistState(nextPages);
  };

  const handleCopyOcr = async (allPages: boolean) => {
    const content = allPages
      ? pages
          .map((p, i) => (p.ocrText.trim() ? `--- Page ${i + 1} ---\n${p.ocrText.trim()}` : ''))
          .filter(Boolean)
          .join('\n\n')
      : activePage?.ocrText.trim() || '';
    if (!content) {
      showToast('err', 'No extracted text available to copy.');
      return;
    }
    try {
      await navigator.clipboard.writeText(content);
      setOcrCopied(true);
      setTimeout(() => setOcrCopied(false), 2000);
      showToast('ok', allPages ? 'All page text copied.' : 'Page text copied.');
    } catch {
      showToast('err', 'Clipboard access was blocked by the browser.');
    }
  };

  const ocrMatchCount = useMemo(() => {
    const q = ocrSearch.trim().toLowerCase();
    if (!q || !activePage?.ocrText) return 0;
    const hay = activePage.ocrText.toLowerCase();
    let count = 0;
    let pos = 0;
    while ((pos = hay.indexOf(q, pos)) !== -1) {
      count++;
      pos += q.length;
    }
    return count;
  }, [ocrSearch, activePage?.ocrText]);

  // ---------- Export & Live Preview ----------
  useEffect(() => {
    if (!showExportModal || pages.length === 0) return;
    let cancelled = false;

    const buildPreview = async () => {
      setExportBuilding(true);
      setExportError('');
      try {
        if (exportFormat === 'pdf') {
          const built = await buildPdfFromPages(pages, {
            title: exportName || doc.title,
            pageSize,
            compression,
          });
          if (cancelled) return;
          setPreviewPdfBytes(built.pdfBytes);
          setPreviewImgBlob(null);
          setPreviewImgUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return null;
          });
          setPreviewByteSize(built.byteLength);
        } else {
          if (!activePage) throw new Error('No page selected to export.');
          const out = await exportPageAsImage(activePage, exportFormat, compression);
          if (cancelled) return;
          const nextUrl = URL.createObjectURL(out.blob);
          setPreviewImgBlob(out.blob);
          setPreviewPdfBytes(null);
          setPreviewImgUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return nextUrl;
          });
          setPreviewByteSize(out.byteLength);
        }
      } catch (err) {
        if (!cancelled) {
          setExportError(err instanceof Error ? err.message : 'Preview generation failed.');
        }
      } finally {
        if (!cancelled) setExportBuilding(false);
      }
    };

    const t = window.setTimeout(buildPreview, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [showExportModal, exportFormat, exportName, pageSize, compression, pages, activePage, doc.title]);

  const handleDownloadExport = async () => {
    const safeName = sanitizeFilename(exportName || doc.title);
    setExportError('');
    try {
      if (exportFormat === 'pdf') {
        if (!previewPdfBytes) throw new Error('PDF preview is still generating.');
        triggerBytesDownload(previewPdfBytes, `${safeName}.pdf`, 'application/pdf');
        const updated = {
          ...doc,
          title: exportName.trim() || doc.title,
          lastPageSize: pageSize,
          lastCompression: compression,
          updatedAt: new Date().toISOString(),
        };
        await saveScannerDocument(updated);
        setDoc(updated);
        onDocumentUpdated(updated);
        showToast('ok', `Saved ${safeName}.pdf (${formatBytes(previewPdfBytes.byteLength)}).`);
      } else {
        if (!previewImgBlob) throw new Error('Image preview is still generating.');
        triggerBlobDownload(previewImgBlob, `${safeName}_p${selectedPageIdx + 1}.${exportFormat}`);
        showToast('ok', `Saved ${safeName}_p${selectedPageIdx + 1}.${exportFormat}.`);
      }
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const handleShareExport = async () => {
    const safeName = sanitizeFilename(exportName || doc.title);
    setExportBusyAction('share');
    setExportError('');
    try {
      if (exportFormat === 'pdf' && previewPdfBytes) {
        const res = await shareBytesFile(
          previewPdfBytes,
          `${safeName}.pdf`,
          'application/pdf',
          exportName || doc.title
        );
        if (res === 'shared') showToast('ok', 'Shared successfully.');
        else if (res === 'unsupported')
          setExportError(
            'Native file sharing is not supported on this browser/device. Use Download instead.'
          );
        else if (res === 'error') setExportError('Share sheet failed. Try downloading instead.');
      } else if (previewImgBlob) {
        const bytes = new Uint8Array(await previewImgBlob.arrayBuffer());
        const mime = exportFormat === 'png' ? 'image/png' : 'image/jpeg';
        const res = await shareBytesFile(
          bytes,
          `${safeName}_p${selectedPageIdx + 1}.${exportFormat}`,
          mime,
          exportName || doc.title
        );
        if (res === 'shared') showToast('ok', 'Shared successfully.');
        else if (res === 'unsupported')
          setExportError(
            'Native file sharing is not supported on this browser/device. Use Download instead.'
          );
        else if (res === 'error') setExportError('Share sheet failed. Try downloading instead.');
      }
    } finally {
      setExportBusyAction('');
    }
  };

  const handlePrintExport = async () => {
    if (!previewPdfBytes && pages.length > 0) return;
    setExportBusyAction('print');
    setExportError('');
    try {
      const pdfBytes =
        previewPdfBytes ||
        (
          await buildPdfFromPages(pages, {
            title: exportName || doc.title,
            pageSize,
            compression,
          })
        ).pdfBytes;
      const ok = await printScannerPdf(pdfBytes, exportName || doc.title);
      if (!ok) {
        setExportError('Print dialog could not be opened. Try downloading the PDF to print.');
      }
    } finally {
      setExportBusyAction('');
    }
  };

  const handleSaveToVyroniqLibrary = async () => {
    if (!onSendToPdfLibrary || !previewPdfBytes) return;
    setExportBusyAction('library');
    setExportError('');
    try {
      const docId = `pdf_scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const ab = previewPdfBytes.buffer.slice(
        previewPdfBytes.byteOffset,
        previewPdfBytes.byteOffset + previewPdfBytes.byteLength
      ) as ArrayBuffer;
      await savePdfBlob(docId, ab);
      const nowIso = new Date().toISOString();
      const pdfRecord: PDFDocumentRecord = {
        id: docId,
        title: (exportName.trim() || doc.title).slice(0, 100),
        subjectId: 'general',
        fileName: `${sanitizeFilename(exportName || doc.title)}.pdf`,
        fileSizeBytes: previewPdfBytes.byteLength,
        totalPages: pages.length,
        addedAt: nowIso,
        lastOpenedAt: nowIso,
        hasLocalBlob: true,
      };
      onSendToPdfLibrary(pdfRecord);
      showToast('ok', 'Added to LEARVEXA PDF Library.');
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Failed to store PDF in library.'
      );
    } finally {
      setExportBusyAction('');
    }
  };

  const cropTarget = pages.find((p) => p.id === cropPageId) || null;
  const filterTarget = pages.find((p) => p.id === filterPageId) || null;

  return (
    <div className="space-y-4 pb-8">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#121719] border border-white/[0.08] rounded-2xl p-3">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#F5F7F7] hover:border-[#00D68F]/50 shrink-0"
            aria-label="Back to scanner library"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {editingTitle ? (
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleRenameCommit();
                  if (e.key === 'Escape') {
                    setTitleDraft(doc.title);
                    setEditingTitle(false);
                  }
                }}
                autoFocus
                className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-[#00D68F]/60 text-sm text-[#F5F7F7] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleRenameCommit}
                className="min-h-[38px] px-3 rounded-xl bg-[#00D68F] text-black text-xs font-bold"
              >
                Save
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setTitleDraft(doc.title);
                setEditingTitle(true);
              }}
              className="flex items-center gap-2 min-w-0 text-left group"
              title="Rename document"
            >
              <h2 className="text-sm sm:text-base font-bold text-[#F5F7F7] truncate">
                {doc.title}
              </h2>
              <Edit3 className="w-3.5 h-3.5 text-[#929B9B] group-hover:text-[#00D68F] shrink-0" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Folder Select */}
          <div className="relative flex items-center">
            <Folder className="w-3.5 h-3.5 text-[#929B9B] absolute left-2.5 pointer-events-none" />
            <select
              value={doc.folderId || '__none__'}
              onChange={(e) => handleFolderChange(e.target.value)}
              className="min-h-[40px] pl-8 pr-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]/60"
              aria-label="Document folder"
            >
              <option value="__none__">Unfiled</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              setExportName(doc.title);
              setExportFormat('pdf');
              setExportPreviewPageIdx(selectedPageIdx);
              setShowExportModal(true);
            }}
            disabled={pages.length === 0}
            className="min-h-[40px] px-4 rounded-xl bg-[#00D68F] hover:bg-[#00bf7f] text-xs font-bold text-black flex items-center gap-1.5 disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            Export / Save
          </button>
        </div>
      </div>

      {/* Toast Feedback */}
      {toastMsg && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            toastMsg.kind === 'ok'
              ? 'bg-[#00D68F]/10 border-[#00D68F]/40 text-[#00D68F]'
              : 'bg-red-500/10 border-red-500/40 text-red-400'
          }`}
        >
          {toastMsg.kind === 'ok' ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Main Processing Banner */}
      {busyLabel && (
        <div className="px-4 py-3 rounded-xl bg-[#438BFF]/10 border border-[#438BFF]/35 flex items-center gap-3 text-xs text-[#F5F7F7]">
          <RefreshCw className="w-4 h-4 text-[#438BFF] animate-spin shrink-0" />
          <span>{busyLabel}</span>
        </div>
      )}

      {/* Empty Document State */}
      {pages.length === 0 ? (
        <div className="rounded-2xl bg-[#121719] border border-dashed border-white/15 p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#00D68F]/10 border border-[#00D68F]/25 mx-auto flex items-center justify-center">
            <FileText className="w-6 h-6 text-[#00D68F]" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-[#F5F7F7]">No pages in this scan yet</h3>
            <p className="text-xs text-[#929B9B]">
              Capture with camera or import images/PDF pages from your device.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowCamera(true)}
              className="min-h-[44px] px-4 rounded-xl bg-[#00D68F] text-black text-xs font-bold flex items-center gap-2"
            >
              <Camera className="w-4 h-4" />
              Scan Camera
            </button>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="min-h-[44px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.12] text-[#F5F7F7] text-xs font-semibold flex items-center gap-2"
            >
              <ImagePlus className="w-4 h-4 text-[#438BFF]" />
              Import Images / PDF
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Active Page Viewer & Tools */}
          <div className="lg:col-span-8 space-y-3">
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] overflow-hidden">
              {/* Viewer Top Status */}
              <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#0D1012]/80 border-b border-white/[0.06]">
                <div className="flex items-center gap-2 text-xs text-[#929B9B]">
                  <span className="font-semibold text-[#F5F7F7] tabular-nums">
                    Page {selectedPageIdx + 1} / {pages.length}
                  </span>
                  {activePage && (
                    <>
                      <span>·</span>
                      <span className="capitalize">{activePage.adjustments.filter}</span>
                      <span>·</span>
                      <span className="tabular-nums">{formatBytes(activePage.sizeBytes)}</span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={selectedPageIdx === 0}
                    onClick={() => setSelectedPageIdx((i) => Math.max(0, i - 1))}
                    className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] rounded-lg bg-[#121719] border border-white/[0.08] flex items-center justify-center text-[#F5F7F7] disabled:opacity-30"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={selectedPageIdx >= pages.length - 1}
                    onClick={() => setSelectedPageIdx((i) => Math.min(pages.length - 1, i + 1))}
                    className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] rounded-lg bg-[#121719] border border-white/[0.08] flex items-center justify-center text-[#F5F7F7] disabled:opacity-30"
                    aria-label="Next page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Page Image */}
              <div className="bg-black/95 flex items-center justify-center p-3 sm:p-5 min-h-[320px] max-h-[62vh]">
                {activePage && (
                  <img
                    src={activePage.processedDataUrl}
                    alt={`Scanned page ${selectedPageIdx + 1}`}
                    className="max-h-[56vh] w-auto max-w-full object-contain rounded-lg shadow-xl border border-white/10"
                  />
                )}
              </div>

              {/* Action Toolbar */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 p-3 bg-[#0D1012]/90 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => activePage && setCropPageId(activePage.id)}
                  className="min-h-[48px] rounded-xl bg-[#121719] hover:bg-[#171D20] border border-white/[0.08] flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#F5F7F7]"
                >
                  <Crop className="w-4 h-4 text-[#00D68F]" />
                  Crop
                </button>
                <button
                  type="button"
                  onClick={() => activePage && setFilterPageId(activePage.id)}
                  className="min-h-[48px] rounded-xl bg-[#121719] hover:bg-[#171D20] border border-white/[0.08] flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#F5F7F7]"
                >
                  <Sliders className="w-4 h-4 text-[#438BFF]" />
                  Filter
                </button>
                <button
                  type="button"
                  onClick={handleQuickRotate}
                  disabled={Boolean(busyLabel)}
                  className="min-h-[48px] rounded-xl bg-[#121719] hover:bg-[#171D20] border border-white/[0.08] flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#F5F7F7] disabled:opacity-40"
                >
                  <RotateCw className="w-4 h-4 text-cyan-400" />
                  Rotate
                </button>
                <button
                  type="button"
                  onClick={() => setShowOcrPanel((s) => !s)}
                  className={`min-h-[48px] rounded-xl border flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                    showOcrPanel
                      ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                      : 'bg-[#121719] hover:bg-[#171D20] border-white/[0.08] text-[#F5F7F7]'
                  }`}
                >
                  <Languages className="w-4 h-4" />
                  OCR Text
                </button>
                <button
                  type="button"
                  onClick={() => setShowCamera(true)}
                  className="min-h-[48px] rounded-xl bg-[#121719] hover:bg-[#171D20] border border-white/[0.08] flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#F5F7F7]"
                >
                  <Camera className="w-4 h-4 text-amber-400" />
                  Add Scan
                </button>
                {confirmDeletePageId === activePage?.id ? (
                  <button
                    type="button"
                    onClick={() => activePage && handleDeletePage(activePage.id)}
                    className="min-h-[48px] rounded-xl bg-red-600 text-white flex flex-col items-center justify-center gap-1 text-[11px] font-bold"
                  >
                    <Trash2 className="w-4 h-4" />
                    Confirm
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => activePage && setConfirmDeletePageId(activePage.id)}
                    className="min-h-[48px] rounded-xl bg-[#121719] hover:bg-red-500/15 border border-white/[0.08] hover:border-red-500/40 flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </button>
                )}
              </div>
            </div>

            {/* OCR Panel */}
            {showOcrPanel && activePage && (
              <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#F5F7F7] flex items-center gap-2">
                      <Languages className="w-4 h-4 text-[#00D68F]" />
                      OCR Text Extraction
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowOcrPanel(false)}
                    className="p-1.5 rounded-lg text-[#929B9B] hover:text-[#F5F7F7]"
                    aria-label="Close OCR panel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Language Selector & Run Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={ocrLang}
                    disabled={ocrRunning}
                    onChange={(e) => setOcrLang(e.target.value as OcrLanguage)}
                    className="min-h-[42px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
                    aria-label="OCR language"
                  >
                    {OCR_LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label} — {opt.note}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={ocrRunning}
                    onClick={() => handleRunOcr('current')}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#00D68F] hover:bg-[#00bf7f] text-xs font-bold text-black flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Languages className="w-4 h-4" />
                    Extract Page {selectedPageIdx + 1}
                  </button>

                  {pages.length > 1 && (
                    <button
                      type="button"
                      disabled={ocrRunning}
                      onClick={() => handleRunOcr('all')}
                      className="min-h-[42px] px-3.5 rounded-xl bg-[#438BFF]/15 hover:bg-[#438BFF]/25 border border-[#438BFF]/40 text-xs font-semibold text-[#438BFF] disabled:opacity-50"
                    >
                      Extract All ({pages.length})
                    </button>
                  )}

                  {ocrRunning && (
                    <button
                      type="button"
                      onClick={() => ocrAbortRef.current?.abort()}
                      className="min-h-[42px] px-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs font-semibold text-red-400"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                {/* Progress Bar */}
                {ocrRunning && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#929B9B]">
                      <span>{ocrStatus}</span>
                      <span className="tabular-nums font-mono text-[#00D68F]">{ocrProgress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0D1012] overflow-hidden">
                      <div
                        className="h-full bg-[#00D68F] transition-all duration-200"
                        style={{ width: `${ocrProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Search & Copy inside extracted text */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-[#929B9B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={ocrSearch}
                      onChange={(e) => setOcrSearch(e.target.value)}
                      placeholder="Search extracted text on this page…"
                      className="w-full min-h-[38px] pl-8 pr-16 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#F5F7F7] placeholder:text-[#929B9B]/70 focus:outline-none focus:border-[#00D68F]/60"
                    />
                    {ocrSearch.trim() && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-[#00D68F]">
                        {ocrMatchCount} hit{ocrMatchCount === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopyOcr(false)}
                    className="min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] flex items-center gap-1.5 hover:border-[#00D68F]/50"
                  >
                    {ocrCopied ? (
                      <Check className="w-3.5 h-3.5 text-[#00D68F]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#929B9B]" />
                    )}
                    Copy Page
                  </button>
                  {pages.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleCopyOcr(true)}
                      className="min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:border-[#00D68F]/50"
                    >
                      Copy All
                    </button>
                  )}
                </div>

                <textarea
                  value={activePage.ocrText}
                  onChange={(e) => handleOcrTextEdit(e.target.value)}
                  rows={6}
                  placeholder="No text extracted yet. Select language and click Extract Page."
                  className="w-full rounded-xl bg-[#0D1012] border border-white/[0.08] p-3 text-xs text-[#F5F7F7] leading-relaxed font-mono focus:outline-none focus:border-[#00D68F]/60"
                />
              </div>
            )}
          </div>

          {/* Right Column: Multi-Page Organizer & Quick Add */}
          <div className="lg:col-span-4 space-y-3">
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#929B9B]">
                  Pages ({pages.length}) · {formatBytes(doc.totalSizeBytes)}
                </h3>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="text-xs font-semibold text-[#438BFF] hover:underline flex items-center gap-1"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  Add File
                </button>
              </div>

              <div className="grid grid-cols-3 lg:grid-cols-2 gap-2.5 max-h-[58vh] overflow-y-auto pr-1">
                {pages.map((pg, idx) => {
                  const selected = idx === selectedPageIdx;
                  return (
                    <div
                      key={pg.id}
                      onClick={() => setSelectedPageIdx(idx)}
                      className={`group relative rounded-xl border p-1.5 cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#00D68F]/10 border-[#00D68F]'
                          : 'bg-[#0D1012] border-white/[0.08] hover:border-white/25'
                      }`}
                    >
                      <div className="relative aspect-[3/4] rounded-lg overflow-hidden bg-black">
                        <img
                          src={pg.thumbnailDataUrl || pg.processedDataUrl}
                          alt={`Page ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-bold text-white tabular-nums">
                          {idx + 1}
                        </span>
                        {pg.ocrText.trim() && (
                          <span
                            className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-[#00D68F] text-[9px] font-bold text-black"
                            title="OCR extracted"
                          >
                            OCR
                          </span>
                        )}
                      </div>

                      {/* Reorder Arrows */}
                      <div className="flex items-center justify-between gap-1 mt-1.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMovePage(idx, -1);
                          }}
                          className="flex-1 min-h-[40px] sm:min-h-[28px] rounded-lg bg-[#121719] border border-white/[0.08] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7] disabled:opacity-25"
                          aria-label={`Move page ${idx + 1} earlier`}
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pages.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMovePage(idx, 1);
                          }}
                          className="flex-1 min-h-[40px] sm:min-h-[28px] rounded-lg bg-[#121719] border border-white/[0.08] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7] disabled:opacity-25"
                          aria-label={`Move page ${idx + 1} later`}
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hidden Gallery/PDF Picker */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        onChange={handleGalleryImport}
        className="hidden"
      />

      {/* Camera Modal */}
      {showCamera && (
        <CameraCaptureModal
          initialCount={pages.length}
          onClose={() => setShowCamera(false)}
          onComplete={(urls) => {
            setShowCamera(false);
            addImagesAsPages(urls);
          }}
        />
      )}

      {/* Perspective Crop Editor */}
      {cropTarget && (
        <CropPerspectiveEditor
          originalDataUrl={cropTarget.originalDataUrl}
          initialCorners={cropTarget.corners}
          initialAutoDetected={cropTarget.autoDetected}
          initialConfidence={cropTarget.detectionConfidence}
          onCancel={() => setCropPageId(null)}
          onApply={handleApplyCrop}
        />
      )}

      {/* Filter & Adjustment Editor */}
      {filterTarget && (
        <FilterAdjustEditor
          croppedDataUrl={filterTarget.croppedDataUrl}
          initialAdjustments={filterTarget.adjustments}
          totalPages={pages.length}
          onCancel={() => setFilterPageId(null)}
          onApply={handleApplyFilters}
        />
      )}

      {/* Export & Preview Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-3xl max-h-[92vh] bg-[#121719] border border-white/[0.1] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden mobile-sheet-enter">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] bg-[#0D1012]">
              <div>
                <h3 className="text-sm font-bold text-[#F5F7F7]">Export &amp; Preview</h3>
                <p className="text-[11px] text-[#929B9B]">
                  {pages.length} page{pages.length === 1 ? '' : 's'} · Preview before saving or sharing
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
                aria-label="Close export dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Settings */}
              <div className="md:col-span-6 space-y-3.5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#929B9B]">File Name</span>
                  <input
                    type="text"
                    value={exportName}
                    onChange={(e) => setExportName(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-sm text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
                  />
                </label>

                <div className="space-y-1">
                  <span className="text-xs font-medium text-[#929B9B]">Format</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'pdf', label: 'PDF (All)', icon: FileText },
                        { id: 'jpg', label: `JPG (P${selectedPageIdx + 1})`, icon: FileImage },
                        { id: 'png', label: `PNG (P${selectedPageIdx + 1})`, icon: FileImage },
                      ] as const
                    ).map((f) => {
                      const Icon = f.icon;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setExportFormat(f.id)}
                          className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                            exportFormat === f.id
                              ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                              : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {f.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {exportFormat === 'pdf' && (
                  <div className="space-y-1">
                    <span className="text-xs font-medium text-[#929B9B]">Page Size</span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'a4', label: 'A4' },
                          { id: 'letter', label: 'Letter' },
                          { id: 'original', label: 'Original' },
                        ] as const
                      ).map((sz) => (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => setPageSize(sz.id)}
                          className={`min-h-[40px] rounded-xl border text-xs font-semibold ${
                            pageSize === sz.id
                              ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                              : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                          }`}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <span className="text-xs font-medium text-[#929B9B]">
                    Compression {exportFormat === 'png' ? '(Resolution)' : '& Quality'}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(['high', 'balanced', 'compact'] as PdfCompressionLevel[]).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setCompression(lvl)}
                        className={`min-h-[50px] px-2 rounded-xl border text-center ${
                          compression === lvl
                            ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                            : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                        }`}
                      >
                        <div className="text-[11px] font-semibold leading-tight">
                          {COMPRESSION_PRESETS[lvl].label.split(' ')[0]}
                        </div>
                        <div className="text-[9px] text-[#929B9B] leading-tight mt-0.5">
                          {COMPRESSION_PRESETS[lvl].maxDim}px
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live File Size Card */}
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-xs text-[#929B9B]">Estimated Output Size</span>
                  <span className="text-sm font-bold font-mono text-[#00D68F] tabular-nums">
                    {exportBuilding ? 'Calculating…' : formatBytes(previewByteSize)}
                  </span>
                </div>

                {exportError && (
                  <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2">
                    {exportError}
                  </p>
                )}
              </div>

              {/* Preview Box (mobile-safe paper preview with page switcher) */}
              <div className="md:col-span-6 rounded-xl bg-[#090C10] border border-white/[0.08] flex flex-col items-center justify-center min-h-[260px] p-3 gap-2.5 overflow-hidden">
                {exportBuilding ? (
                  <div className="flex flex-col items-center gap-2 text-xs text-[#929B9B]">
                    <RefreshCw className="w-6 h-6 text-[#00D68F] animate-spin" />
                    Building preview…
                  </div>
                ) : exportFormat === 'pdf' && previewPdfBytes && pages[exportPreviewPageIdx] ? (
                  <>
                    <div
                      style={{
                        aspectRatio:
                          pageSize === 'a4'
                            ? pages[exportPreviewPageIdx].width > pages[exportPreviewPageIdx].height * 1.05
                              ? '841.89 / 595.28'
                              : '595.28 / 841.89'
                            : pageSize === 'letter'
                            ? pages[exportPreviewPageIdx].width > pages[exportPreviewPageIdx].height * 1.05
                              ? '792 / 612'
                              : '612 / 792'
                            : `${pages[exportPreviewPageIdx].width} / ${Math.max(1, pages[exportPreviewPageIdx].height)}`,
                      }}
                      className={`max-h-[260px] h-full w-auto bg-white rounded shadow-xl flex items-center justify-center overflow-hidden ${
                        pageSize === 'original' ? 'p-0' : 'p-2'
                      }`}
                    >
                      <img
                        src={pages[exportPreviewPageIdx].processedDataUrl}
                        alt={`PDF Preview page ${exportPreviewPageIdx + 1}`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-[#929B9B]">
                      <button
                        type="button"
                        disabled={exportPreviewPageIdx === 0}
                        onClick={() => setExportPreviewPageIdx((i) => Math.max(0, i - 1))}
                        className="min-h-[40px] sm:min-h-[30px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.08] text-[#F5F7F7] disabled:opacity-30"
                      >
                        Prev
                      </button>
                      <span className="tabular-nums font-medium text-[#F5F7F7]">
                        Page {exportPreviewPageIdx + 1} of {pages.length} · {pageSize.toUpperCase()}
                      </span>
                      <button
                        type="button"
                        disabled={exportPreviewPageIdx >= pages.length - 1}
                        onClick={() =>
                          setExportPreviewPageIdx((i) => Math.min(pages.length - 1, i + 1))
                        }
                        className="min-h-[40px] sm:min-h-[30px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.08] text-[#F5F7F7] disabled:opacity-30"
                      >
                        Next
                      </button>
                    </div>
                  </>
                ) : previewImgUrl ? (
                  <img
                    src={previewImgUrl}
                    alt="Export preview"
                    className="max-h-[290px] w-auto object-contain rounded-lg bg-white"
                  />
                ) : (
                  <span className="text-xs text-[#929B9B]">No preview available</span>
                )}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-[#0D1012] border-t border-white/[0.08] flex flex-wrap gap-2 justify-end">
              {exportFormat === 'pdf' && onSendToPdfLibrary && (
                <button
                  type="button"
                  disabled={exportBuilding || !previewPdfBytes || Boolean(exportBusyAction)}
                  onClick={handleSaveToVyroniqLibrary}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#438BFF]/15 hover:bg-[#438BFF]/25 border border-[#438BFF]/40 text-xs font-semibold text-[#438BFF] flex items-center gap-1.5 disabled:opacity-40"
                >
                  <BookOpen className="w-4 h-4" />
                  {exportBusyAction === 'library' ? 'Saving…' : 'Add to PDF Library'}
                </button>
              )}

              {exportFormat === 'pdf' && (
                <button
                  type="button"
                  disabled={exportBuilding || !previewPdfBytes || Boolean(exportBusyAction)}
                  onClick={handlePrintExport}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#121719] hover:bg-[#171D20] border border-white/[0.1] text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Printer className="w-4 h-4" />
                  {exportBusyAction === 'print' ? 'Preparing…' : 'Print'}
                </button>
              )}

              <button
                type="button"
                disabled={exportBuilding || Boolean(exportBusyAction)}
                onClick={handleShareExport}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#121719] hover:bg-[#171D20] border border-white/[0.1] text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5 disabled:opacity-40"
              >
                <Share2 className="w-4 h-4" />
                {exportBusyAction === 'share' ? 'Sharing…' : 'Share'}
              </button>

              <button
                type="button"
                disabled={exportBuilding || (!previewPdfBytes && !previewImgBlob)}
                onClick={handleDownloadExport}
                className="min-h-[44px] px-5 rounded-xl bg-[#00D68F] hover:bg-[#00bf7f] text-xs font-bold text-black flex items-center gap-1.5 disabled:opacity-40"
              >
                <Download className="w-4 h-4" />
                Download {exportFormat.toUpperCase()}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
