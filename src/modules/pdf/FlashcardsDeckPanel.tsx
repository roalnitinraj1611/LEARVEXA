import React, { useEffect, useMemo, useState } from 'react';
import {
  Layers,
  Plus,
  Play,
  RotateCcw,
  Trash2,
  Edit3,
  CheckCircle2,
  Sparkles,
  Search,
  Clock,
  X,
  BookOpen,
} from 'lucide-react';
import {
  FlashcardItem,
  StudyNote,
  Subject,
} from '../../core/types';
import {
  buildRevisionQueue,
  FlashcardRating,
  getTodayIsoDate,
  scheduleFlashcardReview,
} from '../../core/studyToolsEngine';

interface FlashcardsDeckPanelProps {
  flashcards: FlashcardItem[];
  studyNotes: StudyNote[];
  subjects: Subject[];
  focusLockEmbedded?: boolean;
  onSaveFlashcard: (card: FlashcardItem) => void;
  onDeleteFlashcard: (cardId: string) => void;
}

export const FlashcardsDeckPanel: React.FC<FlashcardsDeckPanelProps> = ({
  flashcards,
  studyNotes,
  subjects,
  focusLockEmbedded = false,
  onSaveFlashcard,
  onDeleteFlashcard,
}) => {
  const today = getTodayIsoDate();
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'due' | 'learning' | 'mastered'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Composer Modal State
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<FlashcardItem | null>(null);
  const [formSubjectId, setFormSubjectId] = useState(subjects[0]?.id || 'general');
  const [formFront, setFormFront] = useState('');
  const [formBack, setFormBack] = useState('');
  const [formSourceNoteId, setFormSourceNoteId] = useState<string | undefined>(undefined);

  // Notes Importer Toggle
  const [showNotesImporter, setShowNotesImporter] = useState(false);

  // 5-Min Quick Revision Quiz State
  const [quizActive, setQuizActive] = useState(false);
  const [quizQueue, setQuizQueue] = useState<FlashcardItem[]>([]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [answerVisible, setAnswerVisible] = useState(false);
  const [quizSecondsLeft, setQuizSecondsLeft] = useState(5 * 60);
  const [quizReviewedCount, setQuizReviewedCount] = useState(0);
  const [quizComplete, setQuizComplete] = useState(false);

  useEffect(() => {
    if (!quizActive || quizComplete) return;
    const timer = window.setInterval(() => {
      setQuizSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [quizActive, quizComplete]);

  const filteredCards = useMemo(() => {
    return flashcards.filter((c) => {
      const subOk = subjectFilter === 'all' || c.subjectId === subjectFilter;
      const statusOk =
        statusFilter === 'all'
          ? true
          : statusFilter === 'due'
          ? c.nextReviewDate <= today
          : statusFilter === 'mastered'
          ? c.confidence === 'mastered'
          : c.confidence !== 'mastered';
      const q = searchQuery.trim().toLowerCase();
      const qOk =
        !q ||
        c.front.toLowerCase().includes(q) ||
        c.back.toLowerCase().includes(q);
      return subOk && statusOk && qOk;
    });
  }, [flashcards, subjectFilter, statusFilter, searchQuery, today]);

  const dueCount = useMemo(
    () =>
      flashcards.filter(
        (c) =>
          (subjectFilter === 'all' || c.subjectId === subjectFilter) &&
          c.nextReviewDate <= today
      ).length,
    [flashcards, subjectFilter, today]
  );

  const masteredCount = useMemo(
    () => flashcards.filter((c) => c.confidence === 'mastered').length,
    [flashcards]
  );

  const convertibleNotes = useMemo(() => {
    const convertedIds = new Set(
      flashcards.map((c) => c.sourceNoteId).filter(Boolean)
    );
    return studyNotes.filter((n) => !convertedIds.has(n.id));
  }, [studyNotes, flashcards]);

  const openCreateForm = () => {
    setEditingCard(null);
    setFormSubjectId(
      subjectFilter !== 'all' ? subjectFilter : subjects[0]?.id || 'general'
    );
    setFormFront('');
    setFormBack('');
    setFormSourceNoteId(undefined);
    setEditorOpen(true);
  };

  const openEditForm = (card: FlashcardItem) => {
    setEditingCard(card);
    setFormSubjectId(card.subjectId);
    setFormFront(card.front);
    setFormBack(card.back);
    setFormSourceNoteId(card.sourceNoteId);
    setEditorOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formFront.trim() || !formBack.trim()) return;
    const nowIso = new Date().toISOString();
    if (editingCard) {
      onSaveFlashcard({
        ...editingCard,
        subjectId: formSubjectId,
        front: formFront.trim(),
        back: formBack.trim(),
      });
    } else {
      onSaveFlashcard({
        id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        subjectId: formSubjectId,
        sourceNoteId: formSourceNoteId,
        front: formFront.trim(),
        back: formBack.trim(),
        confidence: 'new',
        reviewCount: 0,
        nextReviewDate: today,
        createdAt: nowIso,
      });
    }
    setEditorOpen(false);
    setEditingCard(null);
    setFormFront('');
    setFormBack('');
    setFormSourceNoteId(undefined);
  };

  const handleQuickConvertNote = (note: StudyNote) => {
    onSaveFlashcard({
      id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      subjectId: note.subjectId,
      sourceNoteId: note.id,
      front: note.title.trim() || 'Study Note Question',
      back: note.content.trim(),
      confidence: 'new',
      reviewCount: 0,
      nextReviewDate: today,
      createdAt: new Date().toISOString(),
    });
  };

  const startQuickRevision = () => {
    const queue = buildRevisionQueue(flashcards, subjectFilter, today, 15);
    if (queue.length === 0) return;
    setQuizQueue(queue);
    setQuizIndex(0);
    setAnswerVisible(false);
    setQuizSecondsLeft(5 * 60);
    setQuizReviewedCount(0);
    setQuizComplete(false);
    setQuizActive(true);
  };

  const handleRateCurrentCard = (rating: FlashcardRating) => {
    const current = quizQueue[quizIndex];
    if (!current) return;
    const updated = scheduleFlashcardReview(current, rating, today);
    onSaveFlashcard(updated);

    const nextCount = quizReviewedCount + 1;
    setQuizReviewedCount(nextCount);

    if (quizIndex + 1 >= quizQueue.length) {
      setQuizComplete(true);
    } else {
      setQuizIndex((idx) => idx + 1);
      setAnswerVisible(false);
    }
  };

  if (quizActive) {
    const activeCard = quizQueue[quizIndex];
    const mins = Math.floor(quizSecondsLeft / 60);
    const secs = quizSecondsLeft % 60;
    const activeSub = subjects.find((s) => s.id === activeCard?.subjectId);

    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/30 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-[#00D68F]" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                5-Min Quick Revision
              </h2>
              <p className="text-xs font-mono tabular-nums text-[#929B9B]">
                Card {Math.min(quizIndex + 1, quizQueue.length)} of {quizQueue.length} ·{' '}
                {quizReviewedCount} reviewed
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-mono tabular-nums inline-flex items-center gap-1.5 ${
                quizSecondsLeft === 0
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                  : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-[#438BFF]" />
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => setQuizActive(false)}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
            >
              Exit Deck
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full rounded-full bg-[#121719] overflow-hidden">
          <div
            className="h-full bg-[#00D68F] transition-all duration-300"
            style={{
              width: `${Math.round(
                (quizReviewedCount / Math.max(1, quizQueue.length)) * 100
              )}%`,
            }}
          />
        </div>

        {quizComplete || !activeCard ? (
          <div className="rounded-2xl bg-[#121719] border border-[#00D68F]/35 p-6 sm:p-8 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-[#00D68F] mx-auto" />
            <div>
              <h3 className="text-xl font-semibold text-[#F5F7F7]">
                Quick Revision Complete
              </h3>
              <p className="mt-1 text-sm text-[#929B9B]">
                You revised {quizReviewedCount} cards offline. Next review dates are updated automatically.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={startQuickRevision}
                className="min-h-[44px] px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Review Another Set
              </button>
              <button
                type="button"
                onClick={() => setQuizActive(false)}
                className="min-h-[44px] px-5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7]"
              >
                Back to Cards
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[#438BFF] font-medium">
                {activeSub?.name || 'General'}
              </span>
              <span className="font-mono text-[#929B9B] capitalize">
                {activeCard.confidence} · {activeCard.reviewCount} reviews
              </span>
            </div>

            <div
              onClick={() => setAnswerVisible((v) => !v)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setAnswerVisible((v) => !v);
                }
              }}
              className="min-h-[190px] sm:min-h-[220px] rounded-2xl bg-[#0D1012] border border-white/[0.08] p-5 sm:p-7 flex flex-col justify-between cursor-pointer hover:border-[#00D68F]/40 transition-colors"
            >
              <div className="space-y-3">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-[#00D68F]">
                  {answerVisible ? 'Answer' : 'Question'}
                </p>
                <p className="text-base sm:text-lg font-semibold text-[#F5F7F7] leading-relaxed whitespace-pre-wrap">
                  {answerVisible ? activeCard.back : activeCard.front}
                </p>
              </div>
              <p className="pt-4 text-[11px] text-[#929B9B]">
                {answerVisible
                  ? 'Tap card to view Question again'
                  : 'Tap card or button below to reveal Answer'}
              </p>
            </div>

            {!answerVisible ? (
              <button
                type="button"
                onClick={() => setAnswerVisible(true)}
                className="w-full min-h-[48px] rounded-xl bg-[#438BFF] text-white text-sm font-semibold hover:opacity-95"
              >
                Show Answer
              </button>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-[#929B9B] text-center">
                  How well did you recall this?
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleRateCurrentCard('again')}
                    className="min-h-[48px] px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/35 text-red-400 text-xs font-semibold"
                  >
                    Again
                    <span className="block text-[10px] font-normal opacity-85">
                      Today
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRateCurrentCard('hard')}
                    className="min-h-[48px] px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400 text-xs font-semibold"
                  >
                    Hard
                    <span className="block text-[10px] font-normal opacity-85">
                      1 day
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRateCurrentCard('good')}
                    className="min-h-[48px] px-3 py-2 rounded-xl bg-[#438BFF]/15 border border-[#438BFF]/40 text-[#438BFF] text-xs font-semibold"
                  >
                    Good
                    <span className="block text-[10px] font-normal opacity-85">
                      3–4 days
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRateCurrentCard('easy')}
                    className="min-h-[48px] px-3 py-2 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/45 text-[#00D68F] text-xs font-semibold"
                  >
                    Easy
                    <span className="block text-[10px] font-normal opacity-85">
                      7–10 days
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* KPI & Quick Launch Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B]">Total Cards</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
            {flashcards.length}
          </p>
        </div>
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B]">Due for Revision</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#438BFF]">
            {dueCount}
          </p>
        </div>
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B]">Mastered</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#00D68F]">
            {masteredCount}
          </p>
        </div>
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={filteredCards.length === 0 && flashcards.length === 0}
            onClick={startQuickRevision}
            className="w-full min-h-[46px] px-3 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold hover:bg-[#00C07F] disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
          >
            <Play className="w-4 h-4 fill-current" />
            5-Min Revision
          </button>
        </div>
      </div>

      {/* Revision Status Filter */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'all', label: `All (${flashcards.length})` },
            { id: 'due', label: `Due Today (${dueCount})` },
            {
              id: 'learning',
              label: `Learning (${flashcards.filter((c) => c.confidence !== 'mastered').length})`,
            },
            { id: 'mastered', label: `Mastered (${masteredCount})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setStatusFilter(item.id)}
            className={`min-h-[40px] sm:min-h-[34px] px-3 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
              statusFilter === item.id
                ? item.id === 'due'
                  ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF] font-semibold'
                  : 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F] font-semibold'
                : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Action & Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSubjectFilter('all')}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap border ${
              subjectFilter === 'all'
                ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
            }`}
          >
            All ({flashcards.length})
          </button>
          {subjects.map((sub) => {
            const cnt = flashcards.filter((c) => c.subjectId === sub.id).length;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSubjectFilter(sub.id)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap border ${
                  subjectFilter === sub.id
                    ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                    : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                }`}
              >
                {sub.name} ({cnt})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-[#929B9B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search flashcards..."
              className="w-full min-h-[44px] rounded-xl bg-[#121719] border border-white/[0.08] pl-9 pr-3 text-xs text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]"
            />
          </div>

          {convertibleNotes.length > 0 && (
            <button
              type="button"
              onClick={() => setShowNotesImporter((v) => !v)}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#438BFF]/15 border border-[#438BFF]/40 text-xs font-semibold text-[#438BFF] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              From Notes ({convertibleNotes.length})
            </button>
          )}

          <button
            type="button"
            onClick={openCreateForm}
            className="min-h-[44px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Card
          </button>
        </div>
      </div>

      {/* Convert Saved Study Notes to Flashcards */}
      {showNotesImporter && (
        <div className="rounded-2xl bg-[#121719] border border-[#438BFF]/35 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#F5F7F7] inline-flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#438BFF]" />
                Convert Study Notes into Flashcards
              </h3>
              <p className="text-xs text-[#929B9B]">
                1-tap conversion turns your note title into the question and note body into the answer.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNotesImporter(false)}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {convertibleNotes.length === 0 ? (
            <p className="text-xs text-[#929B9B] py-2">
              All existing Study Notes have already been converted to flashcards.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1">
              {convertibleNotes.map((note) => {
                const sub = subjects.find((s) => s.id === note.subjectId);
                return (
                  <div
                    key={note.id}
                    className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <span className="text-[11px] text-[#438BFF] font-medium">
                        {sub?.name || 'Study Note'}
                      </span>
                      <p className="text-xs font-semibold text-[#F5F7F7] line-clamp-1">
                        {note.title}
                      </p>
                      <p className="text-xs text-[#929B9B] line-clamp-2">
                        {note.content}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleQuickConvertNote(note)}
                      className="w-full min-h-[38px] rounded-lg bg-[#00D68F]/15 border border-[#00D68F]/40 text-xs font-semibold text-[#00D68F]"
                    >
                      + Create Flashcard
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Flashcards Grid */}
      {filteredCards.length === 0 ? (
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-8 sm:p-10 text-center space-y-3">
          <Layers className="w-10 h-10 text-[#929B9B] mx-auto" />
          <h3 className="text-base font-semibold text-[#F5F7F7]">
            {flashcards.length === 0
              ? 'No flashcards created yet'
              : 'No matching flashcards found'}
          </h3>
          <p className="text-xs text-[#929B9B] max-w-md mx-auto leading-relaxed">
            Create compact Q&amp;A cards from your study topics or import saved notes for daily 5-minute offline active recall.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={openCreateForm}
              className="min-h-[44px] px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Create First Card
            </button>
            {convertibleNotes.length > 0 && (
              <button
                type="button"
                onClick={() => setShowNotesImporter(true)}
                className="min-h-[44px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#438BFF]"
              >
                Import from Notes ({convertibleNotes.length})
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredCards.map((card) => {
            const sub = subjects.find((s) => s.id === card.subjectId);
            const isDue = card.nextReviewDate <= today;
            return (
              <div
                key={card.id}
                className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#438BFF] truncate">
                      {sub?.name || 'General'}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase ${
                          card.confidence === 'mastered'
                            ? 'bg-[#00D68F]/15 text-[#00D68F]'
                            : card.confidence === 'learning'
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'bg-[#438BFF]/15 text-[#438BFF]'
                        }`}
                      >
                        {isDue ? 'Due' : card.confidence}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditForm(card)}
                        className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
                        aria-label="Edit flashcard"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFlashcard(card.id)}
                        className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] flex items-center justify-center text-[#929B9B] hover:text-red-400"
                        aria-label="Delete flashcard"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#929B9B]">
                      Q:
                    </p>
                    <p className="text-sm font-semibold text-[#F5F7F7] line-clamp-2">
                      {card.front}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-white/[0.06]">
                    <p className="text-[10px] uppercase tracking-wider text-[#929B9B]">
                      A:
                    </p>
                    <p className="text-xs text-[#929B9B] line-clamp-3 whitespace-pre-wrap">
                      {card.back}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[11px] font-mono tabular-nums text-[#929B9B]">
                  <span>Reviews: {card.reviewCount}</span>
                  <span>Next: {card.nextReviewDate}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Flashcard Modal */}
      {editorOpen && (
        <div
          className={`fixed inset-0 ${
            focusLockEmbedded ? 'z-[115]' : 'z-50'
          } bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4`}
        >
          <form
            onSubmit={handleSaveForm}
            className="mobile-sheet-enter w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-[#121719] border border-white/[0.1] p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-4 max-h-[92dvh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#F5F7F7]">
                {editingCard ? 'Edit Flashcard' : 'New Flashcard'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Subject
              </label>
              <select
                value={formSubjectId}
                onChange={(e) => setFormSubjectId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7]"
              >
                <option value="general">General</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Question / Prompt (Front)
              </label>
              <textarea
                rows={2}
                required
                value={formFront}
                onChange={(e) => setFormFront(e.target.value)}
                placeholder="e.g., What is Article 21 of the Indian Constitution?"
                className="w-full rounded-xl bg-[#0D1012] border border-white/[0.08] p-3 text-sm text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Answer / Key Fact (Back)
              </label>
              <textarea
                rows={4}
                required
                value={formBack}
                onChange={(e) => setFormBack(e.target.value)}
                placeholder="Protection of Life and Personal Liberty..."
                className="w-full rounded-xl bg-[#0D1012] border border-white/[0.08] p-3 text-sm text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-[44px] px-4 rounded-xl bg-[#0D1012] text-xs font-medium text-[#929B9B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
              >
                {editingCard ? 'Update Card' : 'Save Flashcard'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
