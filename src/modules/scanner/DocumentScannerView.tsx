import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Edit3,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  ImagePlus,
  Layers,
  Languages,
  Printer,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';
import { PDFDocumentRecord } from '../../core/types';
import { SetupModal } from '../../components/SetupModal';
import {
  FOLDER_COLORS,
  SCANNER_SORT_OPTIONS,
  ScannerDocumentRecord,
  ScannerFolderRecord,
  ScannerPageRecord,
  ScannerSortOption,
} from './scannerTypes';
import {
  computeDocumentSummary,
  deleteScannerDocument,
  deleteScannerFolder,
  duplicateScannerDocument,
  estimateStorageUsage,
  listDocumentPages,
  listScannerDocuments,
  listScannerFolders,
  saveDocumentWithPages,
  saveScannerDocument,
  saveScannerFolder,
} from './scannerStorage';
import {
  buildScannerPageFromImage,
  fileToNormalizedDataUrl,
  formatBytes,
} from './imageProcessing';
import {
  buildPdfFromPages,
  importPdfFileToPageImages,
  printScannerPdf,
  sanitizeFilename,
  shareBytesFile,
  triggerBytesDownload,
} from './pdfExportEngine';
import { CameraCaptureModal } from './CameraCaptureModal';
import { ScannerWorkspaceView } from './ScannerWorkspaceView';

interface DocumentScannerViewProps {
  onSendToPdfLibrary?: (pdfDoc: PDFDocumentRecord) => void;
}

export const DocumentScannerView: React.FC<DocumentScannerViewProps> = ({
  onSendToPdfLibrary,
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const mergePdfInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [folders, setFolders] = useState<ScannerFolderRecord[]>([]);
  const [documents, setDocuments] = useState<ScannerDocumentRecord[]>([]);
  const [storageInfo, setStorageInfo] = useState<{
    usedBytes: number;
    quotaBytes: number | null;
  }>({ usedBytes: 0, quotaBytes: null });

  const [selectedFolder, setSelectedFolder] = useState<string>('all'); // 'all' | 'unfiled' | folderId
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<ScannerSortOption['value']>('newest');

  // Active Workspace
  const [openDoc, setOpenDoc] = useState<{
    doc: ScannerDocumentRecord;
    pages: ScannerPageRecord[];
  } | null>(null);

  // Camera & Busy
  const [showCamera, setShowCamera] = useState(false);
  const [busyMsg, setBusyMsg] = useState('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Folder Modal
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState(FOLDER_COLORS[0]);
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);

  // Doc Card Actions
  const [renamingDocId, setRenamingDocId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);

  // Merge PDFs Modal
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeSelectedIds, setMergeSelectedIds] = useState<string[]>([]);
  const [mergeExternalFiles, setMergeExternalFiles] = useState<File[]>([]);
  const [mergeTitle, setMergeTitle] = useState('Merged Scan');
  const [merging, setMerging] = useState(false);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3600);
  }, []);

  const refreshLibrary = useCallback(async () => {
    try {
      const [fList, dList, usage] = await Promise.all([
        listScannerFolders(),
        listScannerDocuments(),
        estimateStorageUsage(),
      ]);
      setFolders(fList);
      setDocuments(dList);
      setStorageInfo(usage);
    } catch (err) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Could not load scanner library.'
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    refreshLibrary();
  }, [refreshLibrary]);

  const createDocumentFromImages = async (dataUrls: string[], defaultTitlePrefix = 'Scan') => {
    if (dataUrls.length === 0) return;
    setBusyMsg(`Detecting edges & creating ${dataUrls.length} page${dataUrls.length === 1 ? '' : 's'}…`);
    try {
      const now = new Date();
      const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const docId = `scan_doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const folderId =
        selectedFolder !== 'all' && selectedFolder !== 'unfiled' ? selectedFolder : null;

      const builtPages: ScannerPageRecord[] = [];
      for (let i = 0; i < dataUrls.length; i++) {
        setBusyMsg(`Processing page ${i + 1} of ${dataUrls.length}…`);
        const pg = await buildScannerPageFromImage(docId, i, dataUrls[i], {
          autoCrop: true,
        });
        builtPages.push(pg);
      }

      const baseDoc: ScannerDocumentRecord = {
        id: docId,
        title: `${defaultTitlePrefix} ${stamp}`,
        folderId,
        pageCount: builtPages.length,
        totalSizeBytes: 0,
        thumbnailDataUrl: '',
        ocrTextIndex: '',
        ocrLanguages: [],
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      const summary = computeDocumentSummary(baseDoc, builtPages);
      await saveDocumentWithPages(summary, builtPages);
      await refreshLibrary();
      setOpenDoc({ doc: summary, pages: builtPages });
    } catch (err) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Failed to create scanned document.'
      );
    } finally {
      setBusyMsg('');
    }
  };

  const handleGalleryImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    e.target.value = '';
    setBusyMsg('Importing files from device…');
    try {
      const urls: string[] = [];
      let titleHint = 'Scan';
      for (const file of files) {
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          setBusyMsg(`Rendering PDF pages from ${file.name}…`);
          const pdfPages = await importPdfFileToPageImages(file, 25);
          for (const pp of pdfPages) urls.push(pp.dataUrl);
          if (files.length === 1) {
            titleHint = file.name.replace(/\.pdf$/i, '').slice(0, 48) || 'Imported PDF';
          }
        } else if (file.type.startsWith('image/')) {
          const norm = await fileToNormalizedDataUrl(file, 2200, 0.92);
          urls.push(norm.dataUrl);
          if (files.length === 1) {
            titleHint = file.name.replace(/\.[^.]+$/, '').slice(0, 48) || 'Scan';
          }
        }
      }
      if (urls.length === 0) {
        showToast('err', 'No supported images (JPG/PNG/WebP) or PDF files selected.');
        return;
      }
      await createDocumentFromImages(urls, titleHint);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gallery import failed.');
    } finally {
      setBusyMsg('');
    }
  };

  const handleOpenDocument = async (doc: ScannerDocumentRecord) => {
    setBusyMsg(`Opening ${doc.title}…`);
    try {
      const pages = await listDocumentPages(doc.id);
      setOpenDoc({ doc, pages });
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not open document.');
    } finally {
      setBusyMsg('');
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    try {
      const folder: ScannerFolderRecord = {
        id: `scan_fld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed.slice(0, 40),
        color: newFolderColor,
        createdAt: new Date().toISOString(),
      };
      await saveScannerFolder(folder);
      setNewFolderName('');
      setShowFolderForm(false);
      await refreshLibrary();
      setSelectedFolder(folder.id);
      showToast('ok', `Folder "${folder.name}" created.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not create folder.');
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    setConfirmDeleteFolderId(null);
    try {
      await deleteScannerFolder(folderId);
      if (selectedFolder === folderId) setSelectedFolder('all');
      await refreshLibrary();
      showToast('ok', 'Folder deleted. Documents moved to Unfiled.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not delete folder.');
    }
  };

  const handleRenameCommit = async (doc: ScannerDocumentRecord) => {
    const trimmed = renameDraft.trim();
    setRenamingDocId(null);
    if (!trimmed || trimmed === doc.title) return;
    try {
      const updated = { ...doc, title: trimmed, updatedAt: new Date().toISOString() };
      await saveScannerDocument(updated);
      await refreshLibrary();
      showToast('ok', 'Document renamed.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Rename failed.');
    }
  };

  const handleDuplicate = async (doc: ScannerDocumentRecord) => {
    setBusyMsg('Duplicating document…');
    try {
      await duplicateScannerDocument(doc);
      await refreshLibrary();
      showToast('ok', 'Document duplicated.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Duplicate failed.');
    } finally {
      setBusyMsg('');
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    setConfirmDeleteDocId(null);
    try {
      await deleteScannerDocument(docId);
      await refreshLibrary();
      showToast('ok', 'Document deleted.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleQuickShare = async (doc: ScannerDocumentRecord) => {
    setBusyMsg(`Preparing PDF for ${doc.title}…`);
    try {
      const pages = await listDocumentPages(doc.id);
      if (pages.length === 0) {
        showToast('err', 'This document has no pages to share.');
        return;
      }
      const built = await buildPdfFromPages(pages, {
        title: doc.title,
        pageSize: doc.lastPageSize || 'a4',
        compression: doc.lastCompression || 'balanced',
      });
      const safeName = `${sanitizeFilename(doc.title)}.pdf`;
      const res = await shareBytesFile(built.pdfBytes, safeName, 'application/pdf', doc.title);
      if (res === 'shared') {
        showToast('ok', 'Shared successfully.');
      } else if (res === 'unsupported') {
        triggerBytesDownload(built.pdfBytes, safeName, 'application/pdf');
        showToast(
          'ok',
          'Browser share sheet unavailable — downloaded PDF instead.'
        );
      } else if (res === 'error') {
        showToast('err', 'Sharing failed. Open the document to download.');
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to prepare share.');
    } finally {
      setBusyMsg('');
    }
  };

  const handleQuickPrint = async (doc: ScannerDocumentRecord) => {
    setBusyMsg(`Preparing print view for ${doc.title}…`);
    try {
      const pages = await listDocumentPages(doc.id);
      if (pages.length === 0) {
        showToast('err', 'This document has no pages to print.');
        return;
      }
      const built = await buildPdfFromPages(pages, {
        title: doc.title,
        pageSize: doc.lastPageSize || 'a4',
        compression: 'high',
      });
      const ok = await printScannerPdf(built.pdfBytes, doc.title);
      if (!ok) {
        showToast('err', 'Print dialog could not open. Open Export to download PDF.');
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Print failed.');
    } finally {
      setBusyMsg('');
    }
  };

  const handleMergeConfirm = async () => {
    if (mergeSelectedIds.length + mergeExternalFiles.length < 1) {
      showToast('err', 'Select at least 2 documents or PDFs to merge.');
      return;
    }
    if (mergeSelectedIds.length + mergeExternalFiles.length < 2) {
      showToast('err', 'Select at least 2 items to merge into one document.');
      return;
    }
    setMerging(true);
    try {
      const newDocId = `scan_doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const now = new Date().toISOString();
      const mergedPages: ScannerPageRecord[] = [];

      // 1. Copy pages from selected saved documents in the order clicked
      for (const id of mergeSelectedIds) {
        const srcPages = await listDocumentPages(id);
        for (const p of srcPages) {
          mergedPages.push({
            ...p,
            id: `scan_pg_${Date.now()}_${mergedPages.length}_${Math.random().toString(36).slice(2, 6)}`,
            documentId: newDocId,
            orderIndex: mergedPages.length,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      // 2. Render pages from any added local PDF files
      for (const file of mergeExternalFiles) {
        const rendered = await importPdfFileToPageImages(file, 25);
        for (const r of rendered) {
          const built = await buildScannerPageFromImage(
            newDocId,
            mergedPages.length,
            r.dataUrl,
            { autoCrop: false, adjustments: { filter: 'original', brightness: 0, contrast: 0, sharpen: 0, rotation: 0 } }
          );
          mergedPages.push(built);
        }
      }

      if (mergedPages.length === 0) {
        throw new Error('No pages found to merge.');
      }

      const baseDoc: ScannerDocumentRecord = {
        id: newDocId,
        title: mergeTitle.trim() || 'Merged Document',
        folderId: selectedFolder !== 'all' && selectedFolder !== 'unfiled' ? selectedFolder : null,
        pageCount: mergedPages.length,
        totalSizeBytes: 0,
        thumbnailDataUrl: '',
        ocrTextIndex: '',
        ocrLanguages: [],
        createdAt: now,
        updatedAt: now,
      };
      const summary = computeDocumentSummary(baseDoc, mergedPages);
      await saveDocumentWithPages(summary, mergedPages);
      setShowMergeModal(false);
      setMergeSelectedIds([]);
      setMergeExternalFiles([]);
      await refreshLibrary();
      setOpenDoc({ doc: summary, pages: mergedPages });
      showToast('ok', `Merged ${mergedPages.length} pages into "${summary.title}".`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'PDF merge failed.');
    } finally {
      setMerging(false);
    }
  };

  // Filtered + Sorted documents (searches both Title and OCR Text!)
  const visibleDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = documents.filter((d) => {
      if (selectedFolder === 'unfiled' && d.folderId !== null) return false;
      if (
        selectedFolder !== 'all' &&
        selectedFolder !== 'unfiled' &&
        d.folderId !== selectedFolder
      )
        return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.ocrTextIndex || '').toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'oldest':
          return a.updatedAt.localeCompare(b.updatedAt);
        case 'name_asc':
          return a.title.localeCompare(b.title);
        case 'name_desc':
          return b.title.localeCompare(a.title);
        case 'pages_desc':
          return b.pageCount - a.pageCount;
        case 'size_desc':
          return b.totalSizeBytes - a.totalSizeBytes;
        case 'newest':
        default:
          return b.updatedAt.localeCompare(a.updatedAt);
      }
    });
    return sorted;
  }, [documents, selectedFolder, searchQuery, sortBy]);

  const getOcrSnippet = (doc: ScannerDocumentRecord): string | null => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !doc.ocrTextIndex) return null;
    const lower = doc.ocrTextIndex.toLowerCase();
    const idx = lower.indexOf(q);
    if (idx === -1) return null;
    const start = Math.max(0, idx - 24);
    const end = Math.min(doc.ocrTextIndex.length, idx + q.length + 42);
    const prefix = start > 0 ? '…' : '';
    const suffix = end < doc.ocrTextIndex.length ? '…' : '';
    return `${prefix}${doc.ocrTextIndex.slice(start, end).replace(/\s+/g, ' ')}${suffix}`;
  };

  // Workspace view if a document is open
  if (openDoc) {
    return (
      <ScannerWorkspaceView
        document={openDoc.doc}
        initialPages={openDoc.pages}
        folders={folders}
        onBack={() => {
          setOpenDoc(null);
          refreshLibrary();
        }}
        onDocumentUpdated={(updated) => {
          setDocuments((prev) =>
            prev.map((d) => (d.id === updated.id ? updated : d))
          );
          setOpenDoc((curr) => (curr ? { ...curr, doc: updated } : curr));
        }}
        onSendToPdfLibrary={onSendToPdfLibrary}
      />
    );
  }

  const folderNameById = (id: string | null) =>
    id ? folders.find((f) => f.id === id)?.name || null : null;

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-[#F5F7F7]">
          Scanner
        </h1>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowCamera(true)}
            className="h-10 px-4 rounded-xl bg-[#00D68F] hover:bg-[#00bf7f] text-xs font-semibold text-[#050607] inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Scan Camera</span>
          </button>
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="h-10 px-3.5 rounded-xl bg-[#121719] hover:bg-[#171D20] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] inline-flex items-center gap-2 whitespace-nowrap"
          >
            <ImagePlus className="w-4 h-4 text-[#438BFF] shrink-0" />
            <span>Import PDF / Image</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMergeTitle('Merged Scan');
              setMergeSelectedIds([]);
              setMergeExternalFiles([]);
              setShowMergeModal(true);
            }}
            className="h-10 px-3.5 rounded-xl bg-[#121719] hover:bg-[#171D20] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Layers className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>Merge PDFs</span>
          </button>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            toast.kind === 'ok'
              ? 'bg-[#00D68F]/10 border-[#00D68F]/40 text-[#00D68F]'
              : 'bg-red-500/10 border-red-500/40 text-red-400'
          }`}
        >
          {toast.kind === 'ok' ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Busy Banner */}
      {busyMsg && (
        <div className="px-4 py-3 rounded-xl bg-[#438BFF]/10 border border-[#438BFF]/35 flex items-center gap-2.5 text-xs text-[#F5F7F7]">
          <RefreshCw className="w-4 h-4 text-[#438BFF] animate-spin shrink-0" />
          <span>{busyMsg}</span>
        </div>
      )}

      {/* Folders Strip */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setSelectedFolder('all')}
          className={`shrink-0 min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
            selectedFolder === 'all'
              ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
              : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
          }`}
        >
          All Scans ({documents.length})
        </button>
        <button
          type="button"
          onClick={() => setSelectedFolder('unfiled')}
          className={`shrink-0 min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold ${
            selectedFolder === 'unfiled'
              ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
              : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
          }`}
        >
          Unfiled ({documents.filter((d) => !d.folderId).length})
        </button>
        {folders.map((folder) => {
          const count = documents.filter((d) => d.folderId === folder.id).length;
          const active = selectedFolder === folder.id;
          return (
            <div key={folder.id} className="shrink-0 flex items-center">
              <button
                type="button"
                onClick={() => setSelectedFolder(folder.id)}
                className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#171D20] border-white/25 text-[#F5F7F7]'
                    : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: folder.color }}
                />
                {folder.name} ({count})
              </button>
              {active && (
                confirmDeleteFolderId === folder.id ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteFolder(folder.id)}
                    className="ml-1 min-h-[40px] sm:min-h-[32px] px-2 rounded-lg bg-red-600 text-[10px] font-bold text-white"
                  >
                    Confirm
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteFolderId(folder.id)}
                    className="ml-1 p-1.5 rounded-lg text-[#929B9B] hover:text-red-400"
                    title="Delete folder"
                    aria-label={`Delete folder ${folder.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => setShowFolderForm((v) => !v)}
          className="shrink-0 min-h-[38px] px-3 rounded-xl bg-[#121719] border border-dashed border-white/20 text-xs font-semibold text-[#438BFF] flex items-center gap-1.5 hover:border-[#438BFF]"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          New Folder
        </button>
      </div>

      {/* Create Folder Popup */}
      <SetupModal
        open={showFolderForm}
        title="Create New Folder"
        subtitle="Organize your scanned documents by category"
        onClose={() => setShowFolderForm(false)}
        onSubmit={handleCreateFolder}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowFolderForm(false)}
              className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7] text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-[#00D68F] text-black text-xs font-bold hover:bg-[#00D68F]/90"
            >
              Create Folder
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#929B9B]">
              Folder Name
            </label>
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="e.g. Certificates, Notes, IDs"
              autoFocus
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-sm text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
            />
          </div>
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#929B9B]">
              Folder Color
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              {FOLDER_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewFolderColor(c)}
                  className={`w-8 h-8 rounded-full border-2 transition-transform ${
                    newFolderColor === c
                      ? 'border-white scale-110'
                      : 'border-transparent hover:scale-105'
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={`Pick color ${c}`}
                />
              ))}
            </div>
          </div>
        </div>
      </SetupModal>

      {/* Search & Sort Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#929B9B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title or extracted OCR text…"
            className="w-full min-h-[42px] pl-9 pr-9 rounded-xl bg-[#121719] border border-white/[0.08] text-xs text-[#F5F7F7] placeholder:text-[#929B9B]/70 focus:outline-none focus:border-[#00D68F]/60"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#929B9B] hover:text-[#F5F7F7]"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as ScannerSortOption['value'])}
          className="min-h-[42px] px-3 rounded-xl bg-[#121719] border border-white/[0.08] text-xs text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]/60"
          aria-label="Sort documents"
        >
          {SCANNER_SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Document Grid */}
      {loading ? (
        <div className="py-12 text-center text-xs text-[#929B9B] flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-[#00D68F]" />
          Loading scanner library…
        </div>
      ) : visibleDocuments.length === 0 ? (
        <div className="rounded-2xl bg-[#121719] border border-dashed border-white/15 p-8 sm:p-10 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#00D68F]/10 border border-[#00D68F]/25 mx-auto flex items-center justify-center">
            <FilePlus2 className="w-7 h-7 text-[#00D68F]" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-[#F5F7F7]">
              {searchQuery ? 'No matching scans' : 'No scans yet'}
            </h3>
          </div>
          {!searchQuery && (
            <div className="flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowCamera(true)}
                className="min-h-[44px] px-4 rounded-xl bg-[#00D68F] text-black text-xs font-bold flex items-center gap-2"
              >
                <Camera className="w-4 h-4" />
                Open Camera Scanner
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="min-h-[44px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-[#F5F7F7] text-xs font-semibold flex items-center gap-2"
              >
                <ImagePlus className="w-4 h-4 text-[#438BFF]" />
                Import from Gallery
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {visibleDocuments.map((doc) => {
            const folderLabel = folderNameById(doc.folderId);
            const snippet = getOcrSnippet(doc);
            const dateStr = new Date(doc.updatedAt).toLocaleDateString(undefined, {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            });
            return (
              <div
                key={doc.id}
                className="rounded-2xl bg-[#121719] border border-white/[0.08] hover:border-[#00D68F]/40 transition-colors p-3 flex flex-col gap-3"
              >
                <div
                  onClick={() => handleOpenDocument(doc)}
                  className="flex gap-3 cursor-pointer"
                >
                  <div className="w-[74px] h-[98px] rounded-xl overflow-hidden bg-black border border-white/[0.08] shrink-0 flex items-center justify-center">
                    {doc.thumbnailDataUrl ? (
                      <img
                        src={doc.thumbnailDataUrl}
                        alt={doc.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <FileText className="w-6 h-6 text-[#929B9B]/60" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    {renamingDocId === doc.id ? (
                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRenameCommit(doc);
                            if (e.key === 'Escape') setRenamingDocId(null);
                          }}
                          autoFocus
                          className="w-full min-h-[40px] sm:min-h-[34px] px-2 rounded-lg bg-[#0D1012] border border-[#00D68F] text-xs text-[#F5F7F7] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameCommit(doc)}
                          className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#00D68F] text-black text-xs font-bold"
                        >
                          OK
                        </button>
                      </div>
                    ) : (
                      <h3 className="text-sm font-semibold text-[#F5F7F7] truncate">
                        {doc.title}
                      </h3>
                    )}

                    <div className="text-[11px] text-[#929B9B] flex flex-wrap items-center gap-1.5 tabular-nums">
                      <span>
                        {doc.pageCount} page{doc.pageCount === 1 ? '' : 's'}
                      </span>
                      <span>·</span>
                      <span>{formatBytes(doc.totalSizeBytes)}</span>
                      <span>·</span>
                      <span>{dateStr}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {folderLabel && (
                        <span className="px-2 py-0.5 rounded-md bg-[#0D1012] border border-white/[0.08] text-[10px] text-[#929B9B] flex items-center gap-1">
                          <Folder className="w-3 h-3" />
                          {folderLabel}
                        </span>
                      )}
                      {doc.ocrTextIndex.trim() && (
                        <span className="px-2 py-0.5 rounded-md bg-[#00D68F]/15 text-[10px] font-semibold text-[#00D68F] flex items-center gap-1">
                          <Languages className="w-3 h-3" />
                          OCR
                        </span>
                      )}
                    </div>

                    {snippet && (
                      <p className="text-[11px] text-[#00D68F]/90 bg-[#00D68F]/5 border border-[#00D68F]/20 rounded-lg px-2 py-1 line-clamp-2">
                        {snippet}
                      </p>
                    )}
                  </div>
                </div>

                {/* Quick Actions Row */}
                <div className="flex items-center justify-between gap-1 pt-2 border-t border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => handleOpenDocument(doc)}
                    className="min-h-[36px] px-3 rounded-lg bg-[#0D1012] hover:bg-[#171D20] text-xs font-semibold text-[#F5F7F7]"
                  >
                    Open
                  </button>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingDocId(doc.id);
                        setRenameDraft(doc.title);
                      }}
                      className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7] hover:bg-[#0D1012]"
                      title="Rename"
                      aria-label={`Rename ${doc.title}`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(doc)}
                      className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7] hover:bg-[#0D1012]"
                      title="Duplicate"
                      aria-label={`Duplicate ${doc.title}`}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickShare(doc)}
                      className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#929B9B] hover:text-[#438BFF] hover:bg-[#0D1012]"
                      title="Share PDF"
                      aria-label={`Share ${doc.title}`}
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickPrint(doc)}
                      className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#929B9B] hover:text-cyan-400 hover:bg-[#0D1012]"
                      title="Print"
                      aria-label={`Print ${doc.title}`}
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteDocId === doc.id ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(doc.id)}
                        className="min-h-[40px] sm:min-h-[34px] px-2 rounded-lg bg-red-600 text-[10px] font-bold text-white"
                      >
                        Delete?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDocId(doc.id)}
                        className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#929B9B] hover:text-red-400 hover:bg-red-500/10"
                        title="Delete"
                        aria-label={`Delete ${doc.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {documents.length > 0 && (
        <div className="px-1 text-[11px] text-[#929B9B] text-right tabular-nums">
          {documents.length} {documents.length === 1 ? 'scan' : 'scans'} · {formatBytes(storageInfo.usedBytes)}
        </div>
      )}

      {/* Hidden File Inputs */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        onChange={handleGalleryImport}
        className="hidden"
      />
      <input
        ref={mergePdfInputRef}
        type="file"
        accept="application/pdf"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0) setMergeExternalFiles((prev) => [...prev, ...files]);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Camera Modal */}
      {showCamera && (
        <CameraCaptureModal
          onClose={() => setShowCamera(false)}
          onComplete={(urls) => {
            setShowCamera(false);
            createDocumentFromImages(urls, 'Scan');
          }}
        />
      )}

      {/* Merge PDFs Modal */}
      {showMergeModal && (
        <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[88vh] bg-[#121719] border border-white/[0.1] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden mobile-sheet-enter">
            <div className="flex items-center justify-between px-4 py-3 bg-[#0D1012] border-b border-white/[0.08]">
              <h3 className="text-sm font-bold text-[#F5F7F7] flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-400" />
                Merge Documents &amp; PDFs
              </h3>
              <button
                type="button"
                onClick={() => setShowMergeModal(false)}
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto flex-1">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#929B9B]">Merged Document Name</span>
                <input
                  type="text"
                  value={mergeTitle}
                  onChange={(e) => setMergeTitle(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-sm text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
                />
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#929B9B]">
                    Tap saved scans in desired order
                  </span>
                  <button
                    type="button"
                    onClick={() => mergePdfInputRef.current?.click()}
                    className="text-xs font-semibold text-[#438BFF] hover:underline"
                  >
                    + Add PDF File
                  </button>
                </div>

                {documents.length === 0 ? (
                  <p className="text-xs text-[#929B9B] py-3">
                    No saved scans yet. You can add 2+ local PDF files above to merge them.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-[240px] overflow-y-auto">
                    {documents.map((d) => {
                      const orderIdx = mergeSelectedIds.indexOf(d.id);
                      const picked = orderIdx !== -1;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() =>
                            setMergeSelectedIds((prev) =>
                              picked ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                            )
                          }
                          className={`w-full min-h-[46px] px-3 rounded-xl border text-left flex items-center justify-between gap-2 ${
                            picked
                              ? 'bg-[#00D68F]/12 border-[#00D68F] text-[#F5F7F7]'
                              : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate text-[#F5F7F7]">
                              {d.title}
                            </div>
                            <div className="text-[10px] text-[#929B9B]">
                              {d.pageCount} page{d.pageCount === 1 ? '' : 's'}
                            </div>
                          </div>
                          {picked && (
                            <span className="w-6 h-6 rounded-full bg-[#00D68F] text-black text-xs font-bold flex items-center justify-center shrink-0">
                              {orderIdx + 1}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {mergeExternalFiles.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                    <span className="text-[11px] font-medium text-[#929B9B]">
                      Added PDF Files ({mergeExternalFiles.length})
                    </span>
                    {mergeExternalFiles.map((f, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-2 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-between text-xs text-[#F5F7F7]"
                      >
                        <span className="truncate">{f.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setMergeExternalFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-red-400 p-1"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-[#0D1012] border-t border-white/[0.08] flex items-center justify-between gap-3">
              <span className="text-xs text-[#929B9B]">
                {mergeSelectedIds.length + mergeExternalFiles.length} selected
              </span>
              <button
                type="button"
                disabled={
                  merging || mergeSelectedIds.length + mergeExternalFiles.length < 2
                }
                onClick={handleMergeConfirm}
                className="min-h-[44px] px-5 rounded-xl bg-[#00D68F] hover:bg-[#00bf7f] text-xs font-bold text-black flex items-center gap-2 disabled:opacity-40"
              >
                {merging && <RefreshCw className="w-4 h-4 animate-spin" />}
                {merging ? 'Merging…' : 'Merge into New Scan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
