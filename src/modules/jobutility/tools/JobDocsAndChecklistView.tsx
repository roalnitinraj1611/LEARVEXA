import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Upload,
  Search,
  Trash2,
  Download,
  Share2,
  Eye,
  Edit3,
  Plus,
  CheckSquare,
  Square,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  ApplicationChecklistItem,
  JobDocumentCategory,
  JobDocumentRecord,
} from '../../../core/types';
import {
  deleteJobDocBlob,
  getJobDocBlob,
  saveJobDocBlob,
} from '../../../core/storage';
import {
  formatBytesHuman,
  triggerDownloadBytes,
} from '../../../core/jobUtilityEngine';

const CATEGORIES: JobDocumentCategory[] = [
  'Resume',
  'Photograph',
  'Signature',
  'Educational Certificates',
  'Identity Documents',
  'Caste Certificate',
  'Residence Certificate',
  'Income Certificate',
  'Other Documents',
];

interface JobDocsManagerProps {
  documents: JobDocumentRecord[];
  onAddDoc: (doc: JobDocumentRecord) => void;
  onUpdateDoc: (doc: JobDocumentRecord) => void;
  onDeleteDoc: (id: string) => void;
}

export const JobDocsManagerTool: React.FC<JobDocsManagerProps> = ({
  documents,
  onAddDoc,
  onUpdateDoc,
  onDeleteDoc,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'All' | JobDocumentCategory>('All');
  const [importCategory, setImportCategory] = useState<JobDocumentCategory>('Educational Certificates');
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    record: JobDocumentRecord;
    url: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    setErrorMsg('');
    for (const file of files) {
      try {
        const buffer = await file.arrayBuffer();
        const id = `jdoc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await saveJobDocBlob(id, buffer);
        const nowIso = new Date().toISOString();
        onAddDoc({
          id,
          title: file.name.replace(/\.[^.]+$/, ''),
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          fileSizeBytes: file.size,
          category: importCategory,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      } catch {
        setErrorMsg(`Failed to store "${file.name}" locally.`);
      }
    }
  };

  const previewUrlRef = useRef<string | null>(null);
  previewUrlRef.current = previewDoc?.url || null;

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        try {
          URL.revokeObjectURL(previewUrlRef.current);
        } catch {
          // ignore
        }
        previewUrlRef.current = null;
      }
    };
  }, []);

  const handlePreview = async (doc: JobDocumentRecord) => {
    setErrorMsg('');
    const buf = await getJobDocBlob(doc.id);
    if (!buf) {
      setErrorMsg('Local binary file not found in device storage.');
      return;
    }
    if (previewDoc?.url) {
      try {
        URL.revokeObjectURL(previewDoc.url);
      } catch {
        // ignore
      }
    }
    const blob = new Blob([buf], { type: doc.mimeType });
    const url = URL.createObjectURL(blob);
    setPreviewDoc({ record: doc, url });
  };

  const handleExportOrShare = async (doc: JobDocumentRecord, share: boolean) => {
    const buf = await getJobDocBlob(doc.id);
    if (!buf) {
      setErrorMsg('Local binary file not found.');
      return;
    }
    if (share && typeof navigator !== 'undefined' && navigator.share) {
      const file = new File([buf], doc.fileName, { type: doc.mimeType });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ title: doc.title, files: [file] });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
        }
      }
    }
    triggerDownloadBytes(buf, doc.fileName, doc.mimeType);
  };

  const filtered = documents.filter((d) => {
    const matchesCat = selectedCategory === 'All' || d.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q || d.title.toLowerCase().includes(q) || d.fileName.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  return (
    <div className="space-y-5">
      {/* Privacy Banner */}
      <div className="rounded-xl bg-[#0D1012] border border-[#00D68F]/25 px-4 py-3 text-xs text-[#929B9B] flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-[#00D68F] shrink-0 mt-0.5" />
        <span>
          <strong className="text-[#F5F7F7]">Private Local Vault:</strong> All certificates, photos, and IDs stay strictly inside your device storage. Nothing is uploaded or logged externally.
        </span>
      </div>

      {/* Import & Filter Bar */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-[#929B9B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search local documents..."
                className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] pl-9 pr-3 text-xs text-[#F5F7F7]"
              />
            </div>
            <select
              value={importCategory}
              onChange={(e) => setImportCategory(e.target.value as JobDocumentCategory)}
              className="min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  Import to: {c}
                </option>
              ))}
            </select>
          </div>

          <label className="min-h-[40px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
            <Upload className="w-4 h-4" />
            Import Document
            <input
              type="file"
              multiple
              accept=".pdf,image/*,.docx"
              onChange={handleImport}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['All', ...CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[40px] sm:min-h-[32px] px-3 rounded-lg text-[11px] font-medium border whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                  : 'bg-[#0D1012] border-white/[0.06] text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-xs text-red-400">
          {errorMsg}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-8 text-center">
          <p className="text-sm text-[#929B9B]">
            No local documents in this category yet. Import certificates, ID scans, photos, or resumes to organize them here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {renamingId === doc.id ? (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        className="flex-1 min-h-[40px] sm:min-h-[32px] rounded-lg bg-[#0D1012] border border-[#00D68F] px-2.5 text-xs text-[#F5F7F7]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (renameText.trim()) {
                            onUpdateDoc({
                              ...doc,
                              title: renameText.trim(),
                              updatedAt: new Date().toISOString(),
                            });
                          }
                          setRenamingId(null);
                        }}
                        className="px-2.5 rounded-lg bg-[#00D68F] text-[#050607] text-[11px] font-semibold"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <p className="text-sm font-semibold text-[#F5F7F7] truncate">{doc.title}</p>
                  )}
                  <p className="text-[11px] text-[#929B9B] mt-0.5 truncate">
                    {doc.category} · {formatBytesHuman(doc.fileSizeBytes)} · {doc.fileName}
                  </p>
                </div>
                <select
                  value={doc.category}
                  onChange={(e) =>
                    onUpdateDoc({
                      ...doc,
                      category: e.target.value as JobDocumentCategory,
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  className="min-h-[40px] sm:min-h-[30px] rounded-lg bg-[#0D1012] border border-white/[0.08] px-2 text-[11px] text-[#929B9B]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePreview(doc)}
                    className="min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] text-[#F5F7F7] inline-flex items-center gap-1"
                  >
                    <Eye className="w-3 h-3 text-[#00D68F]" /> Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(doc.id);
                      setRenameText(doc.title);
                    }}
                    className="min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] text-[#F5F7F7] inline-flex items-center gap-1"
                  >
                    <Edit3 className="w-3 h-3" /> Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportOrShare(doc, false)}
                    className="min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] text-[#F5F7F7] inline-flex items-center gap-1"
                  >
                    <Download className="w-3 h-3 text-[#438BFF]" /> Export
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportOrShare(doc, true)}
                    className="min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] text-[#F5F7F7] inline-flex items-center gap-1"
                  >
                    <Share2 className="w-3 h-3" /> Share
                  </button>
                </div>

                {confirmDeleteId === doc.id ? (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteJobDocBlob(doc.id).catch(() => {});
                        onDeleteDoc(doc.id);
                        setConfirmDeleteId(null);
                      }}
                      className="min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-red-500 text-white text-[11px] font-semibold"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[40px] sm:min-h-[32px] px-2 rounded-lg bg-[#0D1012] text-[11px] text-[#929B9B]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(doc.id)}
                    className="min-h-[40px] sm:min-h-[32px] px-2 rounded-lg text-[#929B9B] hover:text-red-400"
                    aria-label="Delete document"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Local Document Preview Modal */}
      {previewDoc &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[85] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Preview ${previewDoc.record.title}`}
          >
            <div className="w-full sm:max-w-3xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#121719] border border-white/[0.1] p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 shadow-2xl">
              <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto -mt-1 shrink-0" />
              <div className="flex items-center justify-between gap-3 shrink-0">
                <p className="text-sm font-semibold text-[#F5F7F7] truncate">
                  {previewDoc.record.title}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(previewDoc.url);
                    setPreviewDoc(null);
                  }}
                  aria-label="Close document preview"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7] shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 rounded-xl bg-[#050607] p-3 max-h-[65dvh] overflow-auto flex justify-center">
                {previewDoc.record.mimeType.startsWith('image/') ? (
                  <img
                    src={previewDoc.url}
                    alt={previewDoc.record.title}
                    className="max-h-[60dvh] w-auto object-contain rounded"
                  />
                ) : previewDoc.record.mimeType === 'application/pdf' ? (
                  <iframe
                    src={previewDoc.url}
                    title={previewDoc.record.title}
                    className="w-full h-[60dvh] rounded bg-white"
                  />
                ) : (
                  <p className="text-xs text-[#929B9B] py-12">
                    Preview not available for {previewDoc.record.mimeType}; use Export to open locally.
                  </p>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

interface ApplicationChecklistToolProps {
  items: ApplicationChecklistItem[];
  onSaveAll: (items: ApplicationChecklistItem[]) => void;
}

export const ApplicationChecklistTool: React.FC<ApplicationChecklistToolProps> = ({
  items,
  onSaveAll,
}) => {
  const [newTitle, setNewTitle] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const completedCount = items.filter((i) => i.completed).length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onSaveAll([
      ...items,
      {
        id: `chk_${Date.now()}`,
        title: newTitle.trim(),
        notes: newNotes.trim(),
        completed: false,
      },
    ]);
    setNewTitle('');
    setNewNotes('');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] px-4 py-3 text-xs text-[#929B9B]">
        Manual pre-submission verification checklist. LEARVEXA prepares your files offline and never auto-submits or enters personal data on external recruitment websites.
      </div>

      {/* Add Item Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Add checklist step (e.g., EWS Certificate renewed)"
          className="flex-1 min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7]"
        />
        <input
          type="text"
          value={newNotes}
          onChange={(e) => setNewNotes(e.target.value)}
          placeholder="Optional verification note"
          className="flex-1 min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7]"
        />
        <button
          type="submit"
          className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> Add Item
        </button>
      </form>

      {/* Progress & List */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#F5F7F7]">Application Readiness</span>
          <span className="font-mono tabular-nums text-[#00D68F]">
            {completedCount} / {items.length} verified
          </span>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {items.map((item) => (
            <div key={item.id} className="py-3 flex items-start justify-between gap-3">
              {editingId === item.id ? (
                <div className="flex-1 space-y-2">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full min-h-[36px] rounded-lg bg-[#0D1012] border border-[#00D68F] px-3 text-xs text-[#F5F7F7]"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="flex-1 min-h-[40px] sm:min-h-[34px] rounded-lg bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#929B9B]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onSaveAll(
                          items.map((x) =>
                            x.id === item.id
                              ? { ...x, title: editTitle.trim() || x.title, notes: editNotes.trim() }
                              : x
                          )
                        );
                        setEditingId(null);
                      }}
                      className="px-3 rounded-lg bg-[#00D68F] text-[#050607] text-xs font-semibold"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onSaveAll(
                      items.map((x) =>
                        x.id === item.id ? { ...x, completed: !x.completed } : x
                      )
                    )
                  }
                  className="flex items-start gap-3 text-left flex-1"
                >
                  {item.completed ? (
                    <CheckSquare className="w-5 h-5 text-[#00D68F] shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-5 h-5 text-[#929B9B] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p
                      className={`text-sm font-medium ${
                        item.completed ? 'line-through text-[#929B9B]' : 'text-[#F5F7F7]'
                      }`}
                    >
                      {item.title}
                    </p>
                    {item.notes && (
                      <p className="text-xs text-[#929B9B] mt-0.5">{item.notes}</p>
                    )}
                  </div>
                </button>
              )}

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(item.id);
                    setEditTitle(item.title);
                    setEditNotes(item.notes);
                  }}
                  className="p-1.5 text-[#929B9B] hover:text-[#F5F7F7]"
                  aria-label="Edit checklist item"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSaveAll(items.filter((x) => x.id !== item.id))}
                  className="p-1.5 text-[#929B9B] hover:text-red-400"
                  aria-label="Remove checklist item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
