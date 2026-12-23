import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Mic,
  MicOff,
  FileDown,
  BookPlus,
  Bold,
  Italic,
  Underline,
  Highlighter,
  Heading2,
  List,
  CheckSquare,
  Square,
  Sigma,
  AlertTriangle,
  Lightbulb,
  AlignLeft,
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  PenTool,
  FileText,
  CheckCircle2,
  X,
  SlidersHorizontal,
} from 'lucide-react';
import { saveOrShareBlob } from '../../core/nativeAndroid';
import {
  NoteBlockType,
  NoteDiagramShape,
  NoteHighlightColor,
  NotePageTemplate,
  NoteRichBlock,
  PDFDocumentRecord,
  StudyNote,
  Subject,
} from '../../core/types';
import { savePdfBlob } from '../../core/storage';
import { NoteDiagramCanvas } from './NoteDiagramCanvas';
import { generateNoteStudioPdfWithMeta } from './noteStudioPdfExport';

interface NoteStudioPanelProps {
  studyNotes: StudyNote[];
  subjects: Subject[];
  defaultSubjectId?: string;
  onAddStudyNote: (note: Omit<StudyNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateStudyNote?: (note: StudyNote) => void;
  onDeleteStudyNote?: (noteId: string) => void;
  onAddPdfDocument: (doc: PDFDocumentRecord) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function makeBlockId(): string {
  return `blk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function parsePlainToBlocks(content: string): NoteRichBlock[] {
  const lines = (content || '').split(/\r?\n/);
  const blocks: NoteRichBlock[] = [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
      blocks.push({
        id: makeBlockId(),
        type: 'heading',
        text: trimmed.replace(/^#+\s*/, ''),
        bold: true,
      });
    } else if (trimmed.startsWith('- [x] ') || trimmed.startsWith('[x] ')) {
      blocks.push({
        id: makeBlockId(),
        type: 'checkbox',
        text: trimmed.replace(/^-?\s*\[x\]\s*/i, ''),
        checked: true,
      });
    } else if (trimmed.startsWith('- [ ] ') || trimmed.startsWith('[ ] ')) {
      blocks.push({
        id: makeBlockId(),
        type: 'checkbox',
        text: trimmed.replace(/^-?\s*\[\s\]\s*/, ''),
        checked: false,
      });
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
      blocks.push({
        id: makeBlockId(),
        type: 'bullet',
        text: trimmed.replace(/^[-•]\s*/, ''),
      });
    } else {
      blocks.push({
        id: makeBlockId(),
        type: 'paragraph',
        text: raw,
      });
    }
  }
  return blocks.length > 0
    ? blocks
    : [{ id: makeBlockId(), type: 'paragraph', text: '' }];
}

function blocksToPlainText(blocks: NoteRichBlock[]): string {
  return blocks
    .map((b) => {
      if (b.type === 'heading') return `# ${b.text}`;
      if (b.type === 'bullet') return `• ${b.text}`;
      if (b.type === 'checkbox') return `[${b.checked ? 'x' : ' '}] ${b.text}`;
      if (b.type === 'formula') return `Formula: ${b.text}`;
      if (b.type === 'important') return `Important: ${b.text}`;
      if (b.type === 'tip') return `Exam Tip: ${b.text}`;
      return b.text;
    })
    .filter((line) => line.trim().length > 0)
    .join('\n');
}

const TEMPLATE_OPTIONS: Array<{ id: NotePageTemplate; label: string }> = [
  { id: 'ruled', label: 'Ruled' },
  { id: 'grid', label: 'Grid' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'blank', label: 'Blank' },
];

const TEMPLATE_SURFACE_CLASS: Record<NotePageTemplate, string> = {
  blank: 'bg-[#0D1012]',
  ruled:
    'bg-[#0D1012] bg-[linear-gradient(to_bottom,transparent_31px,rgba(255,255,255,0.055)_32px)] bg-[length:100%_32px]',
  grid:
    'bg-[#0D1012] bg-[linear-gradient(to_right,rgba(255,255,255,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.045)_1px,transparent_1px)] bg-[length:28px_28px]',
  dotted:
    'bg-[#0D1012] bg-[radial-gradient(rgba(255,255,255,0.13)_1.2px,transparent_1.2px)] bg-[length:22px_22px]',
};

const HIGHLIGHT_OPTIONS: Array<{
  id: NoteHighlightColor;
  label: string;
  swatch: string;
  bgClass: string;
}> = [
  { id: 'yellow', label: 'Yellow', swatch: 'bg-amber-300', bgClass: 'bg-amber-300/20' },
  { id: 'green', label: 'Green', swatch: 'bg-emerald-400', bgClass: 'bg-emerald-400/20' },
  { id: 'cyan', label: 'Cyan', swatch: 'bg-sky-400', bgClass: 'bg-sky-400/20' },
  { id: 'pink', label: 'Pink', swatch: 'bg-rose-400', bgClass: 'bg-rose-400/20' },
];

const HIGHLIGHT_BG_MAP: Record<NoteHighlightColor, string> = {
  yellow: 'bg-amber-300/20',
  green: 'bg-emerald-400/20',
  cyan: 'bg-sky-400/20',
  pink: 'bg-rose-400/20',
};

const BLOCK_TYPE_ITEMS: Array<{
  id: NoteBlockType;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'paragraph', label: 'Text', icon: AlignLeft },
  { id: 'heading', label: 'Heading', icon: Heading2 },
  { id: 'bullet', label: 'Bullet', icon: List },
  { id: 'checkbox', label: 'Task', icon: CheckSquare },
  { id: 'formula', label: 'Formula', icon: Sigma },
  { id: 'important', label: 'Important', icon: AlertTriangle },
  { id: 'tip', label: 'Tip', icon: Lightbulb },
];

export const NoteStudioPanel: React.FC<NoteStudioPanelProps> = ({
  studyNotes,
  subjects,
  defaultSubjectId,
  onAddStudyNote,
  onUpdateStudyNote,
  onDeleteStudyNote,
  onAddPdfDocument,
}) => {
  const resolvedDefaultSubject =
    defaultSubjectId === 'general'
      ? 'general'
      : defaultSubjectId && subjects.some((s) => s.id === defaultSubjectId)
      ? defaultSubjectId
      : subjects[0]?.id || 'general';

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    studyNotes[0]?.id ?? null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [mobileListOpen, setMobileListOpen] = useState(studyNotes.length === 0);

  const [showStudioSettings, setShowStudioSettings] = useState(false);

  // Load saved Note Studio preferences (defaults for new notes & clean workspace)
  const loadStudioPrefs = () => {
    try {
      const raw = localStorage.getItem('learvexa_note_studio_prefs_v1');
      if (!raw) return null;
      return JSON.parse(raw) as {
        defaultTemplate?: NotePageTemplate;
        voiceLang?: 'en-IN' | 'hi-IN';
        textSize?: 'compact' | 'normal' | 'large';
      };
    } catch {
      return null;
    }
  };
  const initialPrefs = useMemo(() => loadStudioPrefs(), []);

  // Editor state
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState(resolvedDefaultSubject);
  const [pageTemplate, setPageTemplate] = useState<NotePageTemplate>(
    initialPrefs?.defaultTemplate || 'ruled'
  );
  const [editorTextSize, setEditorTextSize] = useState<'compact' | 'normal' | 'large'>(
    initialPrefs?.textSize || 'normal'
  );
  const [blocks, setBlocks] = useState<NoteRichBlock[]>([
    { id: makeBlockId(), type: 'paragraph', text: '' },
  ]);
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [diagramShapes, setDiagramShapes] = useState<NoteDiagramShape[]>([]);
  const [diagramDataUrl, setDiagramDataUrl] = useState<string | undefined>(undefined);
  const [studioMode, setStudioMode] = useState<'write' | 'diagram' | 'both'>('write');
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Voice-to-Text state
  const [speechLang, setSpeechLang] = useState<'en-IN' | 'hi-IN'>(
    initialPrefs?.voiceLang || 'en-IN'
  );
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [speechError, setSpeechError] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  const persistStudioPrefs = (patch: {
    defaultTemplate?: NotePageTemplate;
    voiceLang?: 'en-IN' | 'hi-IN';
    textSize?: 'compact' | 'normal' | 'large';
  }) => {
    const next = {
      defaultTemplate: patch.defaultTemplate ?? pageTemplate,
      voiceLang: patch.voiceLang ?? speechLang,
      textSize: patch.textSize ?? editorTextSize,
    };
    try {
      localStorage.setItem('learvexa_note_studio_prefs_v1', JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const loadedNoteIdRef = useRef<string | null>(null);
  const skipNextAutoSaveRef = useRef(true);

  const selectedNote = useMemo(
    () => studyNotes.find((n) => n.id === selectedNoteId) || null,
    [studyNotes, selectedNoteId]
  );

  // Stop voice recognition on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
    };
  }, []);

  // Load selected note into editor when switching notes
  useEffect(() => {
    if (!selectedNote) {
      if (loadedNoteIdRef.current !== null) {
        loadedNoteIdRef.current = null;
        skipNextAutoSaveRef.current = true;
      }
      return;
    }
    if (loadedNoteIdRef.current === selectedNote.id) return;

    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    setIsListening(false);
    setInterimText('');

    loadedNoteIdRef.current = selectedNote.id;
    skipNextAutoSaveRef.current = true;
    setTitle(selectedNote.title);
    setSubjectId(selectedNote.subjectId || resolvedDefaultSubject);
    setPageTemplate(selectedNote.pageTemplate || 'ruled');
    const initialBlocks =
      selectedNote.richBlocks && selectedNote.richBlocks.length > 0
        ? selectedNote.richBlocks
        : parsePlainToBlocks(selectedNote.content);
    setBlocks(initialBlocks);
    setActiveBlockId(initialBlocks[0]?.id ?? null);
    setDiagramShapes(selectedNote.diagramShapes || []);
    setDiagramDataUrl(selectedNote.diagramDataUrl);
  }, [selectedNote, resolvedDefaultSubject]);

  // Auto-save edits for existing note (debounced)
  useEffect(() => {
    if (!selectedNote || !onUpdateStudyNote) return;
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      const updated: StudyNote = {
        ...selectedNote,
        title: title.trim() || 'Untitled Note',
        subjectId,
        content: blocksToPlainText(blocks),
        pageTemplate,
        richBlocks: blocks,
        diagramShapes,
        diagramDataUrl,
        updatedAt: new Date().toISOString(),
      };
      onUpdateStudyNote(updated);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [title, subjectId, pageTemplate, blocks, diagramShapes, diagramDataUrl]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studyNotes.filter((n) => {
      if (subjectFilter !== 'all' && n.subjectId !== subjectFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q)
      );
    });
  }, [studyNotes, searchQuery, subjectFilter]);

  const showNotice = (text: string, tone: 'ok' | 'err' = 'ok') => {
    setStatusBanner({ text, tone });
    window.setTimeout(() => {
      setStatusBanner((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  };

  const handleCreateNewNote = () => {
    const firstBlock: NoteRichBlock = {
      id: makeBlockId(),
      type: 'heading',
      text: '',
      bold: true,
    };
    const bodyBlock: NoteRichBlock = {
      id: makeBlockId(),
      type: 'paragraph',
      text: '',
    };
    const newTitle = `Study Note ${studyNotes.length + 1}`;
    onAddStudyNote({
      subjectId: resolvedDefaultSubject,
      title: newTitle,
      content: '',
      pageTemplate: initialPrefs?.defaultTemplate || pageTemplate || 'ruled',
      richBlocks: [firstBlock, bodyBlock],
      diagramShapes: [],
    });
    // Switch to newest note next tick (app prepends new notes at index 0)
    setTitle(newTitle);
    setSubjectId(resolvedDefaultSubject);
    setPageTemplate(initialPrefs?.defaultTemplate || pageTemplate || 'ruled');
    setBlocks([firstBlock, bodyBlock]);
    setActiveBlockId(bodyBlock.id);
    setDiagramShapes([]);
    setDiagramDataUrl(undefined);
    loadedNoteIdRef.current = null;
    setSelectedNoteId('__pending_new__');
    setMobileListOpen(false);
    setStudioMode('write');
  };

  // Resolve pending new note selection once App adds it at top of studyNotes
  useEffect(() => {
    if (selectedNoteId === '__pending_new__' && studyNotes[0]) {
      loadedNoteIdRef.current = studyNotes[0].id;
      setSelectedNoteId(studyNotes[0].id);
    }
  }, [selectedNoteId, studyNotes]);

  const handleSaveDraftAsNote = () => {
    if (selectedNote && onUpdateStudyNote) {
      onUpdateStudyNote({
        ...selectedNote,
        title: title.trim() || 'Untitled Note',
        subjectId,
        content: blocksToPlainText(blocks),
        pageTemplate,
        richBlocks: blocks,
        diagramShapes,
        diagramDataUrl,
        updatedAt: new Date().toISOString(),
      });
      showNotice('Note saved offline.');
      return;
    }
    onAddStudyNote({
      subjectId,
      title: title.trim() || 'Untitled Note',
      content: blocksToPlainText(blocks),
      pageTemplate,
      richBlocks: blocks,
      diagramShapes,
      diagramDataUrl,
    });
    setSelectedNoteId('__pending_new__');
    showNotice('New note created & saved offline.');
  };

  const activeBlock = useMemo(
    () => blocks.find((b) => b.id === activeBlockId) || blocks[0] || null,
    [blocks, activeBlockId]
  );

  const updateBlock = (blockId: string, patch: Partial<NoteRichBlock>) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, ...patch } : b))
    );
  };

  const addBlock = (type: NoteBlockType = 'paragraph') => {
    const newBlk: NoteRichBlock = {
      id: makeBlockId(),
      type,
      text: '',
      bold: type === 'heading',
      checked: type === 'checkbox' ? false : undefined,
    };
    setBlocks((prev) => {
      if (!activeBlockId) return [...prev, newBlk];
      const idx = prev.findIndex((b) => b.id === activeBlockId);
      if (idx === -1) return [...prev, newBlk];
      const next = [...prev];
      next.splice(idx + 1, 0, newBlk);
      return next;
    });
    setActiveBlockId(newBlk.id);
  };

  const removeBlock = (blockId: string) => {
    setBlocks((prev) => {
      if (prev.length <= 1) {
        return [{ id: makeBlockId(), type: 'paragraph', text: '' }];
      }
      const next = prev.filter((b) => b.id !== blockId);
      if (activeBlockId === blockId) {
        setActiveBlockId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const moveBlock = (blockId: string, dir: -1 | 1) => {
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === blockId);
      if (idx === -1) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const appendSpokenText = (spoken: string) => {
    const clean = spoken.trim();
    if (!clean) return;
    setBlocks((prev) => {
      const targetId = activeBlockId || prev[prev.length - 1]?.id;
      if (!targetId) {
        const blk: NoteRichBlock = { id: makeBlockId(), type: 'paragraph', text: clean };
        setActiveBlockId(blk.id);
        return [blk];
      }
      return prev.map((b) => {
        if (b.id !== targetId) return b;
        const spacer = b.text && !/\s$/.test(b.text) ? ' ' : '';
        return { ...b, text: `${b.text}${spacer}${clean}` };
      });
    });
  };

  const handleToggleVoice = () => {
    setSpeechError('');
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsListening(false);
      setInterimText('');
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError(
        'Voice typing is not supported in this browser. Use Chrome, Edge, or Safari — keyboard typing always works.'
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = speechLang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (ev) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const item = ev.results[i];
          const text = item?.[0]?.transcript || '';
          if (item.isFinal) {
            finalChunk += `${text} `;
          } else {
            interimChunk += text;
          }
        }
        if (finalChunk.trim()) {
          appendSpokenText(finalChunk);
        }
        setInterimText(interimChunk);
      };
      rec.onerror = (ev) => {
        setIsListening(false);
        setInterimText('');
        if (ev?.error === 'not-allowed') {
          setSpeechError('Microphone permission denied. Allow mic access in browser settings.');
        } else if (ev?.error && ev.error !== 'aborted' && ev.error !== 'no-speech') {
          setSpeechError(`Voice input stopped (${ev.error}). Tap Mic to retry.`);
        }
      };
      rec.onend = () => {
        setIsListening(false);
        setInterimText('');
      };
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
      if (studioMode === 'diagram') setStudioMode('write');
    } catch {
      setIsListening(false);
      setSpeechError('Could not start microphone. Please retry.');
    }
  };

  const getSubjectName = (id: string) => {
    if (id === 'general') return 'General Study';
    return subjects.find((s) => s.id === id)?.name || 'General Study';
  };

  const buildPdf = async () => {
    return generateNoteStudioPdfWithMeta({
      title: title.trim() || 'Untitled Note',
      subjectName: getSubjectName(subjectId),
      updatedAtIso: new Date().toISOString(),
      pageTemplate,
      blocks,
      diagramShapes,
      diagramDataUrl,
    });
  };

  const handleDownloadPdf = async () => {
    setIsExporting(true);
    try {
      const { bytes: pdfBytes } = await buildPdf();
      const blob = new Blob([pdfBytes.buffer as ArrayBuffer], {
        type: 'application/pdf',
      });
      const safeName = (title.trim() || 'study-note')
        .replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, '_')
        .slice(0, 60);
      const res = await saveOrShareBlob(blob, `${safeName}.pdf`, {
        title: title.trim() || 'Study Note PDF',
        share: true,
      });
      showNotice(
        res.nativePath
          ? `PDF saved to ${res.nativePath}`
          : 'PDF exported & downloaded successfully.'
      );
    } catch {
      showNotice('Could not export PDF. Please try again.', 'err');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveToPdfLibrary = async () => {
    setIsExporting(true);
    try {
      const { bytes: pdfBytes, pageCount } = await buildPdf();
      const docId = `pdf_note_${Date.now()}`;
      const cleanTitle = title.trim() || 'Untitled Study Note';
      const safeFile = `${cleanTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48)}.pdf`;
      await savePdfBlob(docId, pdfBytes.buffer.slice(0) as ArrayBuffer);
      const nowIso = new Date().toISOString();
      onAddPdfDocument({
        id: docId,
        title: cleanTitle,
        fileName: safeFile,
        fileSizeBytes: pdfBytes.byteLength,
        subjectId,
        totalPages: pageCount,
        addedAt: nowIso,
        lastOpenedAt: nowIso,
        hasLocalBlob: true,
      });
      showNotice('Saved to your PDF Library — open it in PDFs tab to read or annotate.');
    } catch {
      showNotice('Could not save PDF to library.', 'err');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteNote = (noteId: string) => {
    if (!onDeleteStudyNote) return;
    onDeleteStudyNote(noteId);
    if (selectedNoteId === noteId) {
      const remaining = studyNotes.filter((n) => n.id !== noteId);
      const next = remaining[0] || null;
      loadedNoteIdRef.current = null;
      setSelectedNoteId(next?.id ?? null);
      if (!next) {
        setTitle('');
        setBlocks([{ id: makeBlockId(), type: 'paragraph', text: '' }]);
        setDiagramShapes([]);
        setDiagramDataUrl(undefined);
      }
    }
  };

  const notesSidebar = (
    <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#F5F7F7]">
          My Notes ({filteredNotes.length})
        </span>
        <button
          type="button"
          onClick={handleCreateNewNote}
          className="min-h-[34px] px-3 rounded-lg bg-[#00D68F] text-[#050607] text-xs font-semibold hover:bg-[#00C07F] inline-flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          New Note
        </button>
      </div>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[#929B9B] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search notes..."
          className="w-full min-h-[38px] pl-8 pr-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#F5F7F7]"
        />
      </div>

      <select
        value={subjectFilter}
        onChange={(e) => setSubjectFilter(e.target.value)}
        className="w-full min-h-[36px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
        aria-label="Filter notes by subject"
      >
        <option value="all">All Subjects</option>
        <option value="general">General Study</option>
        {subjects.map((sub) => (
          <option key={sub.id} value={sub.id}>
            {sub.name}
          </option>
        ))}
      </select>

      <div className="space-y-2 max-h-[360px] lg:max-h-[540px] overflow-y-auto pr-0.5">
        {filteredNotes.length === 0 ? (
          <p className="text-xs text-[#929B9B] py-4 text-center">
            No notes yet. Tap <span className="text-[#00D68F] font-medium">New Note</span> to start writing or dictating.
          </p>
        ) : (
          filteredNotes.map((n) => {
            const active = n.id === selectedNoteId;
            return (
              <div
                key={n.id}
                onClick={() => {
                  loadedNoteIdRef.current = null;
                  setSelectedNoteId(n.id);
                  setMobileListOpen(false);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    loadedNoteIdRef.current = null;
                    setSelectedNoteId(n.id);
                    setMobileListOpen(false);
                  }
                }}
                className={`group rounded-xl p-3 border cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#00D68F]/12 border-[#00D68F]/45'
                    : 'bg-[#0D1012] border-white/[0.06] hover:border-white/[0.16]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F5F7F7] truncate">
                      {n.title || 'Untitled Note'}
                    </p>
                    <p className="text-[11px] text-[#929B9B] truncate mt-0.5">
                      {getSubjectName(n.subjectId)}
                      {n.diagramShapes && n.diagramShapes.length > 0 ? ' · Diagram' : ''}
                    </p>
                  </div>
                  {onDeleteStudyNote && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteNote(n.id);
                      }}
                      className="p-1 rounded-lg text-[#929B9B] hover:text-red-400 shrink-0"
                      title="Delete note"
                      aria-label="Delete note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {n.content && (
                  <p className="text-[11px] text-[#929B9B]/85 line-clamp-2 mt-1.5">
                    {n.content}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {statusBanner && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs flex items-center justify-between gap-2 border ${
            statusBanner.tone === 'ok'
              ? 'bg-[#00D68F]/10 border-[#00D68F]/35 text-[#00D68F]'
              : 'bg-red-500/10 border-red-500/35 text-red-300'
          }`}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {statusBanner.text}
          </span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="opacity-75 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mobile Collapsible Notes List Toggle */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setMobileListOpen((v) => !v)}
          className="w-full min-h-[42px] px-4 rounded-xl bg-[#121719] border border-white/[0.08] flex items-center justify-between text-xs font-semibold text-[#F5F7F7]"
        >
          <span>
            My Notes ({studyNotes.length}){selectedNote ? ` · ${title || 'Untitled'}` : ''}
          </span>
          {mobileListOpen ? (
            <ChevronUp className="w-4 h-4 text-[#00D68F]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#929B9B]" />
          )}
        </button>
        {mobileListOpen && <div className="mt-2">{notesSidebar}</div>}
      </div>

      {/* Main Responsive Split Grid (Tablet & Desktop side-by-side) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="hidden lg:block lg:col-span-4">{notesSidebar}</div>

        <div className="lg:col-span-8 rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 space-y-3">
          {/* Row 1: Clean Title Input + Settings Toggle */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note Title (e.g. Newton's Laws Short Notes)"
              className="flex-1 min-w-0 h-11 rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm font-semibold text-[#F5F7F7] placeholder:text-[#929B9B]/70 outline-none focus:border-[#00D68F]/55 transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowStudioSettings((v) => !v)}
              className={`h-11 px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                showStudioSettings
                  ? 'bg-[#00D68F]/15 border-[#00D68F]/50 text-[#00D68F]'
                  : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7] hover:border-white/[0.2]'
              }`}
              aria-expanded={showStudioSettings}
              aria-label="Note Studio Settings"
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>

          {/* Collapsible Note Studio Settings (secondary controls kept out of workspace) */}
          {showStudioSettings && (
            <div className="rounded-xl bg-[#0D1012] border border-[#00D68F]/25 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
                <span className="text-xs font-semibold text-[#F5F7F7]">
                  Note Studio Settings
                </span>
                <button
                  type="button"
                  onClick={() => setShowStudioSettings(false)}
                  className="text-[#929B9B] hover:text-[#F5F7F7]"
                  aria-label="Close Note Studio Settings"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Subject */}
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#929B9B] block">
                    Subject
                  </span>
                  <select
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="w-full h-9 rounded-lg bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7] outline-none focus:border-[#00D68F]/55"
                    aria-label="Note subject"
                  >
                    <option value="general">General Study</option>
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Voice Language */}
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#929B9B] block">
                    Voice Dictation Language
                  </span>
                  <select
                    value={speechLang}
                    onChange={(e) => {
                      const next = e.target.value as 'en-IN' | 'hi-IN';
                      setSpeechLang(next);
                      persistStudioPrefs({ voiceLang: next });
                    }}
                    className="w-full h-9 rounded-lg bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7] outline-none focus:border-[#00D68F]/55"
                    aria-label="Voice dictation language"
                  >
                    <option value="en-IN">English (India)</option>
                    <option value="hi-IN">Hindi (हिन्दी)</option>
                  </select>
                </label>

                {/* Page Style */}
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-[#929B9B] block">
                    Page Template
                  </span>
                  <div className="grid grid-cols-4 p-0.5 rounded-lg bg-[#121719] border border-white/[0.08] h-9">
                    {TEMPLATE_OPTIONS.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setPageTemplate(tpl.id);
                          persistStudioPrefs({ defaultTemplate: tpl.id });
                        }}
                        className={`h-full rounded-md text-[11px] font-medium transition-colors ${
                          pageTemplate === tpl.id
                            ? 'bg-[#00D68F]/20 text-[#00D68F] font-semibold'
                            : 'text-[#929B9B] hover:text-[#F5F7F7]'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Writing Text Size */}
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-[#929B9B] block">
                    Writing Text Size
                  </span>
                  <div className="grid grid-cols-3 p-0.5 rounded-lg bg-[#121719] border border-white/[0.08] h-9">
                    {(['compact', 'normal', 'large'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => {
                          setEditorTextSize(sz);
                          persistStudioPrefs({ textSize: sz });
                        }}
                        className={`h-full rounded-md text-[11px] font-medium capitalize transition-colors ${
                          editorTextSize === sz
                            ? 'bg-[#00D68F]/20 text-[#00D68F] font-semibold'
                            : 'text-[#929B9B] hover:text-[#F5F7F7]'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {!speechSupported && (
                <p className="text-[11px] text-[#929B9B] pt-1">
                  Voice dictation uses built-in browser speech support (Chrome, Edge, Safari). Keyboard typing works everywhere.
                </p>
              )}
            </div>
          )}

          {/* Row 2: Single Clean Mode & Quick Actions Bar */}
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.06]">
            <div className="inline-flex items-center p-0.5 rounded-xl bg-[#0D1012] border border-white/[0.08] h-9">
              <button
                type="button"
                onClick={() => setStudioMode('write')}
                className={`h-full px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  studioMode === 'write'
                    ? 'bg-[#00D68F] text-[#050607] font-semibold'
                    : 'text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>Write</span>
              </button>
              <button
                type="button"
                onClick={() => setStudioMode('diagram')}
                className={`h-full px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  studioMode === 'diagram'
                    ? 'bg-[#00D68F] text-[#050607] font-semibold'
                    : 'text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                <PenTool className="w-3.5 h-3.5 shrink-0" />
                <span>Diagram{diagramShapes.length > 0 ? ` (${diagramShapes.length})` : ''}</span>
              </button>
              <button
                type="button"
                onClick={() => setStudioMode('both')}
                className={`hidden sm:inline-flex h-full px-3 rounded-lg text-xs font-medium items-center gap-1.5 whitespace-nowrap transition-colors ${
                  studioMode === 'both'
                    ? 'bg-[#438BFF] text-white font-semibold'
                    : 'text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                <span>Both</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleVoice}
                title={`Voice typing (${speechLang === 'hi-IN' ? 'Hindi' : 'English'}) — change in Settings`}
                className={`h-9 px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  isListening
                    ? 'bg-red-500 border-red-400 text-white animate-pulse'
                    : 'bg-[#0D1012] border-white/[0.08] text-[#00D68F] hover:border-[#00D68F]/45'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="w-3.5 h-3.5 shrink-0" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 shrink-0" />
                    <span>Voice</span>
                  </>
                )}
              </button>

              {(studioMode === 'write' || studioMode === 'both') && (
                <button
                  type="button"
                  onClick={() => addBlock('paragraph')}
                  className="h-9 px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:border-[#00D68F]/45 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
                  <span className="hidden sm:inline">Add Block</span>
                </button>
              )}
            </div>
          </div>

          {/* Voice Listening Feedback (only when active or error) */}
          {(isListening || interimText || speechError) && (
            <div
              className={`rounded-xl px-3.5 py-2 text-xs border ${
                speechError
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  : 'bg-[#00D68F]/10 border-[#00D68F]/30 text-[#00D68F]'
              }`}
            >
              {speechError ? (
                speechError
              ) : (
                <span>
                  Listening ({speechLang === 'hi-IN' ? 'Hindi' : 'English'})...{' '}
                  {interimText && (
                    <span className="text-[#F5F7F7] italic">{interimText}</span>
                  )}
                </span>
              )}
            </div>
          )}

          {/* WRITE MODE */}
          {(studioMode === 'write' || studioMode === 'both') && (
            <div className="space-y-3">
              {/* Single Clean Horizontal Formatting Toolbar (uniform h-8 controls) */}
              <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] px-2 py-1.5 overflow-x-auto">
                <div className="flex items-center gap-1.5 w-max min-w-full">
                  {/* Block Type Controls */}
                  {BLOCK_TYPE_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isCurrent = activeBlock?.type === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (activeBlock) {
                            updateBlock(activeBlock.id, {
                              type: item.id,
                              bold: item.id === 'heading' ? true : activeBlock.bold,
                            });
                          } else {
                            addBlock(item.id);
                          }
                        }}
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 border transition-colors ${
                          isCurrent
                            ? 'bg-[#00D68F]/15 border-[#00D68F]/45 text-[#00D68F]'
                            : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}

                  {/* Inline Text Styles */}
                  {activeBlock && (
                    <>
                      <span className="h-5 w-px bg-white/[0.1] mx-0.5 shrink-0" />
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(activeBlock.id, { bold: !activeBlock.bold })
                        }
                        className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors ${
                          activeBlock.bold
                            ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                            : 'bg-[#121719] border-white/[0.08] text-[#F5F7F7]'
                        }`}
                        title="Bold"
                        aria-label="Bold"
                      >
                        <Bold className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(activeBlock.id, { italic: !activeBlock.italic })
                        }
                        className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors ${
                          activeBlock.italic
                            ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                            : 'bg-[#121719] border-white/[0.08] text-[#F5F7F7]'
                        }`}
                        title="Italic"
                        aria-label="Italic"
                      >
                        <Italic className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(activeBlock.id, {
                            underline: !activeBlock.underline,
                          })
                        }
                        className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors ${
                          activeBlock.underline
                            ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                            : 'bg-[#121719] border-white/[0.08] text-[#F5F7F7]'
                        }`}
                        title="Underline"
                        aria-label="Underline"
                      >
                        <Underline className="w-3.5 h-3.5" />
                      </button>

                      {/* Highlight Swatches */}
                      <span className="h-5 w-px bg-white/[0.1] mx-0.5 shrink-0" />
                      <div className="inline-flex items-center gap-1.5 pr-1 shrink-0">
                        <Highlighter className="w-3.5 h-3.5 text-[#929B9B] shrink-0" />
                        {HIGHLIGHT_OPTIONS.map((hl) => (
                          <button
                            key={hl.id}
                            type="button"
                            title={`Highlight ${hl.label}`}
                            onClick={() =>
                              updateBlock(activeBlock.id, {
                                highlight:
                                  activeBlock.highlight === hl.id ? undefined : hl.id,
                              })
                            }
                            className={`w-5 h-5 rounded-full ${hl.swatch} border-2 shrink-0 transition-transform ${
                              activeBlock.highlight === hl.id
                                ? 'border-white scale-110'
                                : 'border-transparent opacity-75 hover:opacity-100'
                            }`}
                            aria-label={`Highlight ${hl.label}`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Spacious Notebook Page Canvas (Uniform left/right alignment for every block) */}
              <div
                className={`rounded-2xl border border-white/[0.1] p-4 sm:p-5 space-y-2 min-h-[340px] sm:min-h-[400px] ${TEMPLATE_SURFACE_CLASS[pageTemplate]}`}
              >
                {blocks.map((blk, idx) => {
                  const isActive = blk.id === activeBlock?.id;
                  const isCallout =
                    blk.type === 'formula' ||
                    blk.type === 'important' ||
                    blk.type === 'tip';
                  const calloutClass =
                    blk.type === 'formula'
                      ? 'bg-[#438BFF]/12 border-l-4 border-[#438BFF] rounded-r-xl'
                      : blk.type === 'important'
                      ? 'bg-red-500/12 border-l-4 border-red-400 rounded-r-xl'
                      : blk.type === 'tip'
                      ? 'bg-[#00D68F]/12 border-l-4 border-[#00D68F] rounded-r-xl'
                      : 'border-l-4 border-transparent';
                  const calloutLabel =
                    blk.type === 'formula'
                      ? 'FORMULA'
                      : blk.type === 'important'
                      ? 'IMPORTANT'
                      : blk.type === 'tip'
                      ? 'EXAM TIP'
                      : '';

                  const bodySizeClass =
                    editorTextSize === 'compact'
                      ? 'text-[13px] leading-relaxed'
                      : editorTextSize === 'large'
                      ? 'text-base leading-relaxed'
                      : 'text-sm leading-relaxed';

                  const textStyleClass = [
                    blk.type === 'heading' ? 'text-lg leading-snug' : bodySizeClass,
                    blk.bold || blk.type === 'heading' ? 'font-bold' : 'font-normal',
                    blk.italic ? 'italic' : '',
                    blk.underline ? 'underline decoration-[#00D68F] decoration-2 underline-offset-4' : '',
                    blk.highlight ? `${HIGHLIGHT_BG_MAP[blk.highlight]} rounded px-1.5 py-0.5` : '',
                    blk.type === 'checkbox' && blk.checked ? 'line-through opacity-60' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  const placeholder =
                    blk.type === 'heading'
                      ? 'Chapter / Topic Heading...'
                      : blk.type === 'formula'
                      ? 'Write formula (e.g. F = m × a, E = mc²)...'
                      : blk.type === 'important'
                      ? 'Key exam point to remember...'
                      : blk.type === 'tip'
                      ? 'Memory trick or quick shortcut...'
                      : 'Type here or tap Voice to dictate...';

                  return (
                    <div
                      key={blk.id}
                      onClick={() => setActiveBlockId(blk.id)}
                      className={`group rounded-xl px-3 py-1.5 transition-colors ${calloutClass} ${
                        isActive ? 'ring-1 ring-[#00D68F]/35 bg-white/[0.02]' : 'hover:bg-white/[0.01]'
                      }`}
                    >
                      {isCallout && (
                        <div className="text-[10px] font-bold tracking-wider text-[#929B9B] mb-0.5">
                          {calloutLabel}
                        </div>
                      )}
                      <div className="flex items-start gap-2.5">
                        {blk.type === 'bullet' && (
                          <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#00D68F] shrink-0" />
                        )}
                        {blk.type === 'checkbox' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateBlock(blk.id, { checked: !blk.checked });
                            }}
                            className="mt-1.5 text-[#00D68F] shrink-0"
                            aria-label="Toggle task complete"
                          >
                            {blk.checked ? (
                              <CheckSquare className="w-4 h-4" />
                            ) : (
                              <Square className="w-4 h-4 text-[#929B9B]" />
                            )}
                          </button>
                        )}
                        <textarea
                          value={blk.text}
                          onFocus={() => setActiveBlockId(blk.id)}
                          onChange={(e) =>
                            updateBlock(blk.id, { text: e.target.value })
                          }
                          rows={Math.max(1, blk.text.split('\n').length)}
                          placeholder={placeholder}
                          className={`flex-1 w-full bg-transparent text-[#F5F7F7] placeholder:text-[#929B9B]/50 resize-none outline-none py-1 ${textStyleClass}`}
                        />
                        {isActive && (
                          <div className="flex items-center gap-0.5 shrink-0 pt-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveBlock(blk.id, -1);
                              }}
                              disabled={idx === 0}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7] hover:bg-white/[0.05] disabled:opacity-25"
                              aria-label="Move block up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveBlock(blk.id, 1);
                              }}
                              disabled={idx === blocks.length - 1}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7] hover:bg-white/[0.05] disabled:opacity-25"
                              aria-label="Move block down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeBlock(blk.id);
                              }}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#929B9B] hover:text-red-400 hover:bg-red-500/10"
                              aria-label="Delete block"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* DIAGRAM MODE */}
          {(studioMode === 'diagram' || studioMode === 'both') && (
            <NoteDiagramCanvas
              shapes={diagramShapes}
              template={pageTemplate}
              onChangeShapes={(next, snapshot) => {
                setDiagramShapes(next);
                setDiagramDataUrl(snapshot);
              }}
            />
          )}

          {/* Clean Bottom Status & Export Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-white/[0.06]">
            <span className="text-[11px] text-[#929B9B] truncate">
              {getSubjectName(subjectId)} · {pageTemplate.charAt(0).toUpperCase() + pageTemplate.slice(1)} ·{' '}
              {selectedNote && onUpdateStudyNote
                ? 'Auto-saved offline'
                : 'Unsaved draft'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {(!selectedNote || !onUpdateStudyNote) && (
                <button
                  type="button"
                  onClick={handleSaveDraftAsNote}
                  className="h-9 px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold hover:bg-[#00C07F] shrink-0"
                >
                  Save Note
                </button>
              )}
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleSaveToPdfLibrary()}
                className="h-9 px-3.5 rounded-xl bg-[#438BFF]/15 border border-[#438BFF]/40 text-xs font-semibold text-[#438BFF] hover:bg-[#438BFF]/25 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
              >
                <BookPlus className="w-3.5 h-3.5" />
                <span>Save to PDFs</span>
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleDownloadPdf()}
                className="h-9 px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold hover:bg-[#00C07F] disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{isExporting ? 'Exporting...' : 'Export PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
