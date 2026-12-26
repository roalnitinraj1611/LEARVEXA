import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Play,
  Flag,
  Clock,
  Trash2,
  CheckCircle2,
  RotateCcw,
  Pause,
  X,
  Target,
  Plus,
  Layers,
  Lock,
  Download,
  TrendingUp,
} from 'lucide-react';
import {
  ExamRecord,
  MockTestAttempt,
  OmrChoice,
  OmrSectionConfig,
  Subject,
} from '../../core/types';
import {
  buildMockAttemptRecord,
  buildOmrSectionRanges,
  computeMockTestScore,
} from '../../core/studyToolsEngine';
import { saveOrShareBlob } from '../../core/nativeAndroid';

interface MockTestOmrPanelProps {
  mockTests: MockTestAttempt[];
  exams: ExamRecord[];
  subjects: Subject[];
  onSaveMockTest: (attempt: MockTestAttempt) => void;
  onDeleteMockTest: (attemptId: string) => void;
}

type OmrPhase = 'setup' | 'running' | 'review';
type OmrFilter = 'all' | 'unattempted' | 'flagged';
type EvaluationMode = 'manual' | 'key';

interface ExamOmrPreset {
  id: string;
  label: string;
  subtitle: string;
  examLabel: string;
  totalQuestions: number;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarksPerWrong: number;
  sections: Array<{ name: string; questionCount: number }>;
}

const EXAM_OMR_PRESETS: ExamOmrPreset[] = [
  {
    id: '50_mini',
    label: '50Q Mini / Practice',
    subtitle: '50Q · 30m · +2 / -0.5',
    examLabel: '50Q Practice Test',
    totalQuestions: 50,
    durationMinutes: 30,
    marksPerCorrect: 2,
    negativeMarksPerWrong: 0.5,
    sections: [
      { name: 'Part A', questionCount: 25 },
      { name: 'Part B', questionCount: 25 },
    ],
  },
  {
    id: '100_ssc',
    label: '100Q Prelims (4×25)',
    subtitle: '100Q · 60m · +2 / -0.5',
    examLabel: '100Q Tier-1 / Prelims',
    totalQuestions: 100,
    durationMinutes: 60,
    marksPerCorrect: 2,
    negativeMarksPerWrong: 0.5,
    sections: [
      { name: 'Section 1', questionCount: 25 },
      { name: 'Section 2', questionCount: 25 },
      { name: 'Section 3', questionCount: 25 },
      { name: 'Section 4', questionCount: 25 },
    ],
  },
  {
    id: '100_upsc',
    label: '100Q GS Paper (1/3rd)',
    subtitle: '100Q · 120m · +2 / -0.66',
    examLabel: '100Q General Studies',
    totalQuestions: 100,
    durationMinutes: 120,
    marksPerCorrect: 2,
    negativeMarksPerWrong: 0.66,
    sections: [],
  },
  {
    id: '150_psc',
    label: '150Q State / TET',
    subtitle: '150Q · 150m · +1 / 0 neg',
    examLabel: '150Q Full Paper',
    totalQuestions: 150,
    durationMinutes: 150,
    marksPerCorrect: 1,
    negativeMarksPerWrong: 0,
    sections: [
      { name: 'Part I', questionCount: 30 },
      { name: 'Part II', questionCount: 30 },
      { name: 'Part III', questionCount: 30 },
      { name: 'Part IV', questionCount: 30 },
      { name: 'Part V', questionCount: 30 },
    ],
  },
  {
    id: '200_marathon',
    label: '200Q Marathon / NEET',
    subtitle: '200Q · 200m · +4 / -1',
    examLabel: '200Q Full Exam',
    totalQuestions: 200,
    durationMinutes: 200,
    marksPerCorrect: 4,
    negativeMarksPerWrong: 1,
    sections: [
      { name: 'Section A', questionCount: 50 },
      { name: 'Section B', questionCount: 50 },
      { name: 'Section C', questionCount: 50 },
      { name: 'Section D', questionCount: 50 },
    ],
  },
];

const QUESTION_PRESETS = [50, 100, 150, 200] as const;
const TIME_PRESETS = [30, 60, 90, 120, 150, 180, 200] as const;
const CHOICES: OmrChoice[] = ['A', 'B', 'C', 'D'];

function createEvenSections(
  totalQ: number,
  parts: number
): OmrSectionConfig[] {
  const safeParts = Math.max(2, Math.min(8, parts));
  const safeTotal = Math.max(safeParts, Math.floor(totalQ));
  const base = Math.floor(safeTotal / safeParts);
  let rem = safeTotal % safeParts;
  return Array.from({ length: safeParts }, (_, idx) => {
    const count = base + (rem > 0 ? 1 : 0);
    if (rem > 0) rem--;
    return {
      id: `sec_${Date.now()}_${idx}`,
      name: `Section ${idx + 1}`,
      questionCount: count,
    };
  });
}

export const MockTestOmrPanel: React.FC<MockTestOmrPanelProps> = ({
  mockTests,
  exams,
  subjects,
  onSaveMockTest,
  onDeleteMockTest,
}) => {
  const [phase, setPhase] = useState<OmrPhase>('setup');

  // Setup Form State
  const [activePresetId, setActivePresetId] = useState<string>('50_mini');
  const [title, setTitle] = useState('Full Mock Practice #1');
  const [examName, setExamName] = useState(
    exams[0]?.examName || subjects[0]?.name || 'General Exam'
  );
  const [totalQuestions, setTotalQuestions] = useState(50);
  const [isCustomQuestionMode, setIsCustomQuestionMode] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [marksPerCorrect, setMarksPerCorrect] = useState(2);
  const [negativeMarksPerWrong, setNegativeMarksPerWrong] = useState(0.5);
  const [useSections, setUseSections] = useState(false);
  const [strictBubbleLock, setStrictBubbleLock] = useState(false);
  const [sections, setSections] = useState<OmrSectionConfig[]>([
    { id: 'sec_a', name: 'Part A', questionCount: 25 },
    { id: 'sec_b', name: 'Part B', questionCount: 25 },
  ]);

  // Active OMR Sheet State
  const [answers, setAnswers] = useState<Record<number, OmrChoice>>({});
  const [flagged, setFlagged] = useState<number[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(30 * 60);
  const [timerPaused, setTimerPaused] = useState(false);
  const [omrFilter, setOmrFilter] = useState<OmrFilter>('all');
  const [activeSectionId, setActiveSectionId] = useState<string>('all');
  const [activeRangePage, setActiveRangePage] = useState<number>(0);

  // Review / Scoring State
  const [evalMode, setEvalMode] = useState<EvaluationMode>('manual');
  const [manualCorrectCount, setManualCorrectCount] = useState(0);
  const [answerKey, setAnswerKey] = useState<Record<number, OmrChoice>>({});
  const [quickKeyPaste, setQuickKeyPaste] = useState('');

  useEffect(() => {
    if (phase !== 'running' || timerPaused) return;
    const t = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setPhase('review');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [phase, timerPaused]);

  const effectiveSections = useMemo(
    () => (useSections && sections.length > 0 ? sections : undefined),
    [useSections, sections]
  );

  const sectionRanges = useMemo(
    () => buildOmrSectionRanges(totalQuestions, effectiveSections),
    [totalQuestions, effectiveSections]
  );

  const sectionsAssignedSum = useMemo(
    () => sections.reduce((sum, s) => sum + Math.max(0, s.questionCount || 0), 0),
    [sections]
  );

  const attemptedCount = useMemo(
    () => Object.keys(answers).filter((k) => Boolean(answers[Number(k)])).length,
    [answers]
  );

  const timeUsedSeconds = useMemo(() => {
    const plannedSecs = Math.max(60, durationMinutes * 60);
    return Math.max(1, plannedSecs - secondsLeft);
  }, [durationMinutes, secondsLeft]);

  const liveSummary = useMemo(
    () =>
      computeMockTestScore({
        totalQuestions,
        answers,
        marksPerCorrect,
        negativeMarksPerWrong,
        answerKey: evalMode === 'key' ? answerKey : undefined,
        manualCorrectCount,
        sections: effectiveSections,
      }),
    [
      totalQuestions,
      answers,
      marksPerCorrect,
      negativeMarksPerWrong,
      evalMode,
      answerKey,
      manualCorrectCount,
      effectiveSections,
    ]
  );

  const statsSummary = useMemo(() => {
    if (mockTests.length === 0) {
      return {
        totalAttempts: 0,
        avgAccuracy: 0,
        bestNetScore: 0,
        totalQuestionsSolved: 0,
      };
    }
    const avgAccuracy = Math.round(
      mockTests.reduce((acc, m) => acc + m.accuracyPercent, 0) / mockTests.length
    );
    const bestNetScore = Math.max(...mockTests.map((m) => m.netScore));
    const totalQuestionsSolved = mockTests.reduce(
      (acc, m) => acc + m.correctCount + m.wrongCount,
      0
    );
    return {
      totalAttempts: mockTests.length,
      avgAccuracy,
      bestNetScore,
      totalQuestionsSolved,
    };
  }, [mockTests]);

  const applyPreset = (preset: ExamOmrPreset) => {
    setActivePresetId(preset.id);
    setIsCustomQuestionMode(false);
    setTotalQuestions(preset.totalQuestions);
    setDurationMinutes(preset.durationMinutes);
    setMarksPerCorrect(preset.marksPerCorrect);
    setNegativeMarksPerWrong(preset.negativeMarksPerWrong);
    if (!examName.trim() || examName === 'General Exam' || EXAM_OMR_PRESETS.some((p) => p.examLabel === examName)) {
      setExamName(preset.examLabel);
    }
    if (preset.sections.length > 0) {
      setUseSections(true);
      setSections(
        preset.sections.map((s, idx) => ({
          id: `sec_${preset.id}_${idx}`,
          name: s.name,
          questionCount: s.questionCount,
        }))
      );
    } else {
      setUseSections(false);
    }
  };

  const applyRetakeFromHistory = (attempt: MockTestAttempt) => {
    setActivePresetId('custom');
    setTitle(`${attempt.title} (Retake)`);
    setExamName(attempt.examName);
    setTotalQuestions(attempt.totalQuestions);
    setIsCustomQuestionMode(
      !QUESTION_PRESETS.includes(attempt.totalQuestions as (typeof QUESTION_PRESETS)[number])
    );
    setDurationMinutes(attempt.durationMinutes);
    setMarksPerCorrect(attempt.marksPerCorrect);
    setNegativeMarksPerWrong(attempt.negativeMarksPerWrong);
    setStrictBubbleLock(Boolean(attempt.strictBubbleLock));
    if (attempt.sections && attempt.sections.length > 0) {
      setUseSections(true);
      setSections(attempt.sections.map((s) => ({ ...s })));
    } else {
      setUseSections(false);
    }
  };

  const handleSelectQuestionCount = (count: number) => {
    setActivePresetId('custom');
    setIsCustomQuestionMode(false);
    setTotalQuestions(count);
    if (useSections && sections.length > 0) {
      setSections(createEvenSections(count, sections.length));
    }
  };

  const handleStartTest = (e: React.FormEvent) => {
    e.preventDefault();
    const safeQ = Math.max(1, Math.min(300, Math.floor(totalQuestions) || 50));
    const safeMins = Math.max(1, Math.min(360, Math.floor(durationMinutes) || 30));
    setTotalQuestions(safeQ);
    setDurationMinutes(safeMins);
    setAnswers({});
    setFlagged([]);
    setSecondsLeft(safeMins * 60);
    setTimerPaused(false);
    setOmrFilter('all');
    setActiveSectionId('all');
    setActiveRangePage(0);
    setManualCorrectCount(0);
    setAnswerKey({});
    setQuickKeyPaste('');
    setPhase('running');
  };

  const handleFinishOmr = () => {
    setManualCorrectCount(Math.min(attemptedCount, manualCorrectCount));
    setPhase('review');
  };

  const handleSelectBubble = (qNum: number, choice: OmrChoice) => {
    setAnswers((prev) => {
      if (strictBubbleLock && prev[qNum]) {
        return prev;
      }
      if (prev[qNum] === choice) {
        const next = { ...prev };
        delete next[qNum];
        return next;
      }
      return { ...prev, [qNum]: choice };
    });
  };

  const handleToggleFlag = (qNum: number) => {
    setFlagged((prev) =>
      prev.includes(qNum) ? prev.filter((q) => q !== qNum) : [...prev, qNum]
    );
  };

  const handleApplyQuickKeyPaste = (raw: string) => {
    setQuickKeyPaste(raw);
    const letters = raw.toUpperCase().replace(/[^ABCD]/g, '');
    const parsed: Record<number, OmrChoice> = {};
    for (let i = 0; i < Math.min(letters.length, totalQuestions); i++) {
      parsed[i + 1] = letters[i] as OmrChoice;
    }
    setAnswerKey(parsed);
  };

  const handleSaveScore = () => {
    const record = buildMockAttemptRecord({
      title,
      examName,
      durationMinutes,
      timeUsedSeconds,
      marksPerCorrect,
      negativeMarksPerWrong,
      answers,
      flagged,
      sections: effectiveSections,
      strictBubbleLock,
      summary: liveSummary,
    });
    onSaveMockTest(record);
    setPhase('setup');
  };

  const totalRangePages = Math.ceil(totalQuestions / 50);

  const visibleQuestionNumbers = useMemo(() => {
    let start = 1;
    let end = totalQuestions;

    if (sectionRanges.length > 0 && activeSectionId !== 'all') {
      const targetSec = sectionRanges.find((s) => s.id === activeSectionId);
      if (targetSec) {
        start = targetSec.startQuestion;
        end = targetSec.endQuestion;
      }
    } else if (sectionRanges.length === 0 && totalQuestions > 50 && activeRangePage > 0) {
      start = (activeRangePage - 1) * 50 + 1;
      end = Math.min(totalQuestions, activeRangePage * 50);
    }

    const list: number[] = [];
    for (let q = start; q <= end; q++) {
      if (omrFilter === 'unattempted' && answers[q]) continue;
      if (omrFilter === 'flagged' && !flagged.includes(q)) continue;
      list.push(q);
    }
    return list;
  }, [
    totalQuestions,
    sectionRanges,
    activeSectionId,
    activeRangePage,
    omrFilter,
    answers,
    flagged,
  ]);

  const renderOmrCard = (qNum: number) => {
    const selected = answers[qNum];
    const isFlagged = flagged.includes(qNum);
    const isLocked = Boolean(strictBubbleLock && selected);
    return (
      <div
        key={qNum}
        className={`rounded-xl border p-3 flex items-center justify-between gap-2 transition-colors ${
          selected
            ? 'bg-[#121719] border-[#00D68F]/35'
            : isFlagged
            ? 'bg-[#121719] border-amber-500/40'
            : 'bg-[#121719] border-white/[0.08]'
        }`}
      >
        <span className="w-11 text-xs font-bold font-mono tabular-nums text-[#F5F7F7] shrink-0">
          Q{String(qNum).padStart(totalQuestions >= 100 ? 3 : 2, '0')}
        </span>

        <div className="flex items-center gap-1.5">
          {CHOICES.map((opt) => {
            const active = selected === opt;
            const blockedByLock = isLocked && !active;
            return (
              <button
                key={opt}
                type="button"
                disabled={isLocked}
                onClick={() => handleSelectBubble(qNum, opt)}
                className={`w-10 h-10 rounded-full text-xs font-bold border transition-all ${
                  active
                    ? 'bg-[#00D68F] border-[#00D68F] text-[#050607] scale-105'
                    : blockedByLock
                    ? 'bg-[#0D1012] border-white/[0.06] text-[#929B9B] opacity-35 cursor-not-allowed'
                    : 'bg-[#0D1012] border-white/[0.12] text-[#929B9B] hover:text-[#F5F7F7] hover:border-white/30'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => handleToggleFlag(qNum)}
            className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center ${
              isFlagged
                ? 'bg-amber-500/15 text-amber-400'
                : 'text-[#929B9B] hover:text-[#F5F7F7]'
            }`}
            aria-label={`Flag question ${qNum}`}
          >
            <Flag className="w-3.5 h-3.5" />
          </button>
          {selected &&
            (strictBubbleLock ? (
              <span
                className="min-h-[36px] min-w-[40px] sm:min-w-[32px] rounded-lg flex items-center justify-center text-[#00D68F]"
                title="Locked (Strict OMR mode)"
                aria-label={`Q${qNum} locked`}
              >
                <Lock className="w-3.5 h-3.5" />
              </span>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setAnswers((prev) => {
                    const next = { ...prev };
                    delete next[qNum];
                    return next;
                  })
                }
                className="min-h-[36px] min-w-[40px] sm:min-w-[32px] rounded-lg flex items-center justify-center text-[#929B9B] hover:text-red-400"
                aria-label={`Clear Q${qNum}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ))}
        </div>
      </div>
    );
  };

  if (phase === 'running') {
    const mins = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    const isCritical = secondsLeft <= 60;
    const isWarning = secondsLeft > 60 && secondsLeft <= 300;
    const visibleSet = new Set(visibleQuestionNumbers);

    return (
      <div className="space-y-4">
        {/* Sticky Timed OMR Header */}
        <div className="sticky top-[calc(58px+env(safe-area-inset-top))] md:top-2 z-20 rounded-2xl bg-[#121719]/95 backdrop-blur-md border border-white/[0.1] p-3.5 sm:p-4 space-y-3 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#438BFF] truncate">
                {examName} · {totalQuestions}Q · +{marksPerCorrect} / -{negativeMarksPerWrong}
                {strictBubbleLock ? ' · Strict 1-Click Lock' : ''}
              </p>
              <h2 className="text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                {title}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div
                className={`min-h-[40px] px-3 rounded-xl border text-sm font-bold font-mono tabular-nums inline-flex items-center gap-1.5 ${
                  isCritical
                    ? 'bg-red-500/15 border-red-500/45 text-red-400'
                    : isWarning
                    ? 'bg-amber-500/15 border-amber-500/45 text-amber-400'
                    : 'bg-[#0D1012] border-white/[0.08] text-[#00D68F]'
                }`}
              >
                <Clock className="w-4 h-4" />
                {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </div>

              <button
                type="button"
                onClick={() => setTimerPaused((p) => !p)}
                className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#F5F7F7] inline-flex items-center justify-center"
                aria-label={timerPaused ? 'Resume timer' : 'Pause timer'}
              >
                {timerPaused ? (
                  <Play className="w-4 h-4 text-[#00D68F]" />
                ) : (
                  <Pause className="w-4 h-4 text-amber-400" />
                )}
              </button>

              <button
                type="button"
                onClick={handleFinishOmr}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold hover:bg-[#00C07F]"
              >
                Submit Test
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-xs">
            <div className="flex items-center gap-3 font-mono tabular-nums">
              <span className="text-[#00D68F]">
                Marked: {attemptedCount}/{totalQuestions}
              </span>
              <span className="text-amber-400">Flagged: {flagged.length}</span>
              <span className="text-[#929B9B]">
                Left: {Math.max(0, totalQuestions - attemptedCount)}
              </span>
            </div>

            <div className="inline-flex gap-1">
              {(['all', 'unattempted', 'flagged'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setOmrFilter(f)}
                  className={`min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg text-[11px] capitalize border ${
                    omrFilter === f
                      ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF] font-semibold'
                      : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* Section Switcher OR 50-Question Block Jump Strip */}
          {sectionRanges.length > 0 ? (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
              <button
                type="button"
                onClick={() => setActiveSectionId('all')}
                className={`min-h-[40px] sm:min-h-[32px] px-3.5 rounded-lg text-xs sm:text-[11px] font-medium border whitespace-nowrap shrink-0 active:scale-95 transition-transform ${
                  activeSectionId === 'all'
                    ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F] font-semibold'
                    : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                }`}
              >
                All ({totalQuestions}Q)
              </button>
              {sectionRanges.map((sec) => {
                let secMarked = 0;
                for (let q = sec.startQuestion; q <= sec.endQuestion; q++) {
                  if (answers[q]) secMarked++;
                }
                const isSelected = activeSectionId === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSectionId(sec.id)}
                    className={`min-h-[40px] sm:min-h-[32px] px-3.5 rounded-lg text-xs sm:text-[11px] font-medium border whitespace-nowrap shrink-0 active:scale-95 transition-transform ${
                      isSelected
                        ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F] font-semibold'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    {sec.name} ({sec.startQuestion}–{sec.endQuestion}) · {secMarked}/{sec.questionCount}
                  </button>
                );
              })}
            </div>
          ) : (
            totalQuestions > 50 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
                <button
                  type="button"
                  onClick={() => setActiveRangePage(0)}
                  className={`min-h-[40px] sm:min-h-[32px] px-3.5 rounded-lg text-xs sm:text-[11px] font-mono border whitespace-nowrap shrink-0 active:scale-95 transition-transform ${
                    activeRangePage === 0
                      ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F] font-semibold'
                      : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                  }`}
                >
                  All 1–{totalQuestions}
                </button>
                {Array.from({ length: totalRangePages }, (_, idx) => {
                  const pageNum = idx + 1;
                  const s = idx * 50 + 1;
                  const e = Math.min(totalQuestions, pageNum * 50);
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setActiveRangePage(pageNum)}
                      className={`min-h-[40px] sm:min-h-[32px] px-3.5 rounded-lg text-xs sm:text-[11px] font-mono border whitespace-nowrap shrink-0 active:scale-95 transition-transform ${
                        activeRangePage === pageNum
                          ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF] font-semibold'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                      }`}
                    >
                      Q{s}–{e}
                    </button>
                  );
                })}
              </div>
            )
          )}
        </div>

        {/* Interactive OMR Sheet Grid */}
        {visibleQuestionNumbers.length === 0 ? (
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-8 text-center text-xs text-[#929B9B]">
            No questions match the &ldquo;{omrFilter}&rdquo; filter. Switch to &ldquo;All&rdquo; to see the full OMR sheet.
          </div>
        ) : sectionRanges.length > 0 && activeSectionId === 'all' ? (
          <div className="space-y-5">
            {sectionRanges.map((sec) => {
              const secQuestions: number[] = [];
              let secMarked = 0;
              for (let q = sec.startQuestion; q <= sec.endQuestion; q++) {
                if (answers[q]) secMarked++;
                if (visibleSet.has(q)) secQuestions.push(q);
              }
              if (secQuestions.length === 0) return null;
              return (
                <div key={sec.id} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-[#F5F7F7]">
                        {sec.name}
                      </span>
                      <span aria-hidden="true" className="text-[#929B9B]">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-[#929B9B]">
                        Q{sec.startQuestion}–{sec.endQuestion}
                      </span>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#00D68F]">
                      {secMarked}/{sec.questionCount} marked
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {secQuestions.map(renderOmrCard)}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {visibleQuestionNumbers.map(renderOmrCard)}
          </div>
        )}
      </div>
    );
  }

  if (phase === 'review') {
    const minsUsed = Math.floor(timeUsedSeconds / 60);
    const secsUsed = timeUsedSeconds % 60;

    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-[#121719] border border-[#00D68F]/35 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#00D68F]">
                OMR Test Finished · Evaluate Score
              </p>
              <h2 className="text-lg font-semibold text-[#F5F7F7] mt-0.5">
                {title} ({examName})
              </h2>
              <p className="text-xs text-[#929B9B] font-mono tabular-nums mt-0.5">
                Time Used: {minsUsed}m {secsUsed}s · Attempted {attemptedCount} of{' '}
                {totalQuestions}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPhase('running')}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#929B9B]"
              >
                Back to OMR
              </button>
              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-red-400"
              >
                Discard
              </button>
            </div>
          </div>

          {/* Evaluation Mode Switcher */}
          <div className="inline-flex p-1 rounded-xl bg-[#0D1012] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setEvalMode('manual')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium ${
                evalMode === 'manual'
                  ? 'bg-[#00D68F] text-[#050607] font-semibold'
                  : 'text-[#929B9B]'
              }`}
            >
              Quick Right/Wrong Count
            </button>
            <button
              type="button"
              onClick={() => setEvalMode('key')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium ${
                evalMode === 'key'
                  ? 'bg-[#438BFF] text-white font-semibold'
                  : 'text-[#929B9B]'
              }`}
            >
              Grade via Answer Key
            </button>
          </div>

          {evalMode === 'manual' ? (
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#F5F7F7]">
                    How many of your {attemptedCount} attempted answers were CORRECT?
                  </label>
                  <p className="text-[11px] text-[#929B9B] mt-0.5">
                    Wrong count ({Math.max(0, attemptedCount - manualCorrectCount)}) &amp; negative marking (-{negativeMarksPerWrong}/wrong) update automatically.
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={attemptedCount}
                  value={manualCorrectCount}
                  onChange={(e) =>
                    setManualCorrectCount(
                      Math.max(0, Math.min(attemptedCount, Number(e.target.value) || 0))
                    )
                  }
                  className="w-28 min-h-[44px] rounded-xl bg-[#121719] border border-[#00D68F]/50 px-3 text-base font-bold font-mono tabular-nums text-center text-[#00D68F]"
                />
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(1, attemptedCount)}
                disabled={attemptedCount === 0}
                value={manualCorrectCount}
                onChange={(e) => setManualCorrectCount(Number(e.target.value))}
                className="w-full accent-[#00D68F]"
              />
            </div>
          ) : (
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#F5F7F7] mb-1">
                  Paste Answer Key Sequence (e.g. ABCDAB...) or tap below
                </label>
                <input
                  type="text"
                  value={quickKeyPaste}
                  onChange={(e) => handleApplyQuickKeyPaste(e.target.value)}
                  placeholder={`Type or paste up to ${totalQuestions} letters (A/B/C/D)...`}
                  className="w-full min-h-[44px] rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs font-mono tracking-widest uppercase text-[#F5F7F7]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
                {Object.keys(answers)
                  .map(Number)
                  .sort((a, b) => a - b)
                  .map((qNum) => {
                    const userChoice = answers[qNum];
                    const keyChoice = answerKey[qNum];
                    const isRight = keyChoice && keyChoice === userChoice;
                    const isWrong = keyChoice && keyChoice !== userChoice;
                    return (
                      <div
                        key={qNum}
                        className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                          isRight
                            ? 'bg-[#00D68F]/10 border-[#00D68F]/40'
                            : isWrong
                            ? 'bg-red-500/10 border-red-500/40'
                            : 'bg-[#121719] border-white/[0.08]'
                        }`}
                      >
                        <span className="font-mono tabular-nums text-[#F5F7F7]">
                          Q{qNum} ({userChoice})
                        </span>
                        <div className="flex items-center gap-1">
                          {CHOICES.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setAnswerKey((prev) => ({ ...prev, [qNum]: opt }))
                              }
                              className={`w-7 h-7 rounded-md text-[11px] font-bold border ${
                                keyChoice === opt
                                  ? 'bg-[#438BFF] border-[#438BFF] text-white'
                                  : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Computed Net Score Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-xl bg-[#0D1012] border border-[#00D68F]/40 p-3.5 col-span-2 sm:col-span-1">
              <p className="text-[11px] text-[#929B9B]">Net Score</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#00D68F]">
                {liveSummary.netScore}/{liveSummary.maxScore}
              </p>
            </div>
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3.5">
              <p className="text-[11px] text-[#929B9B]">Correct (+)</p>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#00D68F]">
                {liveSummary.correctCount} (+{liveSummary.positiveMarks})
              </p>
            </div>
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3.5">
              <p className="text-[11px] text-[#929B9B]">Wrong (-)</p>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-red-400">
                {liveSummary.wrongCount} (-{liveSummary.negativePenalty})
              </p>
            </div>
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3.5">
              <p className="text-[11px] text-[#929B9B]">Skipped</p>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#929B9B]">
                {liveSummary.unattemptedCount}
              </p>
            </div>
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3.5">
              <p className="text-[11px] text-[#929B9B]">Accuracy</p>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#438BFF]">
                {liveSummary.accuracyPercent}%
              </p>
            </div>
          </div>

          {/* Section-wise Breakdown (when OMR Sections configured) */}
          {liveSummary.sectionSummaries && liveSummary.sectionSummaries.length > 0 && (
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#F5F7F7]">
                Section-wise Breakdown
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {liveSummary.sectionSummaries.map((sec) => (
                  <div
                    key={sec.id}
                    className="rounded-lg bg-[#121719] border border-white/[0.06] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#F5F7F7] truncate">
                        {sec.name}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[#929B9B] shrink-0">
                        Q{sec.startQuestion}–{sec.endQuestion}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-[#929B9B]">
                        Att: {sec.attemptedCount}/{sec.questionCount}
                      </span>
                      {sec.netScore !== null && (
                        <span className="text-[#00D68F] font-semibold">
                          {sec.correctCount}✓ {sec.wrongCount}✕ ({sec.netScore})
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleSaveScore}
            className="w-full min-h-[48px] rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold hover:bg-[#00C07F] inline-flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            Save Mock Test Result
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Mock Test Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5">
          <p className="text-xs text-[#929B9B]">Tests Recorded</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
            {statsSummary.totalAttempts}
          </p>
        </div>
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5">
          <p className="text-xs text-[#929B9B]">Average Accuracy</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#438BFF]">
            {statsSummary.totalAttempts > 0 ? `${statsSummary.avgAccuracy}%` : '—'}
          </p>
        </div>
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5">
          <p className="text-xs text-[#929B9B]">Best Net Score</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#00D68F]">
            {statsSummary.totalAttempts > 0 ? statsSummary.bestNetScore : '—'}
          </p>
        </div>
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5">
          <p className="text-xs text-[#929B9B]">Questions Evaluated</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
            {statsSummary.totalQuestionsSolved}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Configure New Timed OMR Test */}
        <form
          onSubmit={handleStartTest}
          className="lg:col-span-7 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <CheckSquare className="w-5 h-5 text-[#00D68F] shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Start Timed OMR Practice
              </h2>
              <p className="text-xs text-[#929B9B]">
                Choose 50, 100, 150, 200, or custom questions &amp; split OMR sections for your exact exam pattern.
              </p>
            </div>
          </div>

          {/* One-Tap Exam Pattern Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#929B9B]">
                Quick Exam Pattern Templates
              </span>
              <span className="text-[11px] text-[#929B9B]">
                Tap any template or customize below
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
              {EXAM_OMR_PRESETS.map((preset) => {
                const selected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`min-h-[52px] px-3 py-2 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'bg-[#00D68F]/12 border-[#00D68F] text-[#F5F7F7]'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:border-white/[0.2] hover:text-[#F5F7F7]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-[#F5F7F7] truncate">
                      {preset.label}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#00D68F] mt-0.5 truncate">
                      {preset.subtitle}
                    </div>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setActivePresetId('custom');
                  setIsCustomQuestionMode(true);
                }}
                className={`min-h-[52px] px-3 py-2 rounded-xl border text-left transition-colors ${
                  activePresetId === 'custom'
                    ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#F5F7F7]'
                    : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:border-white/[0.2] hover:text-[#F5F7F7]'
                }`}
              >
                <div className="text-xs font-semibold text-[#F5F7F7] truncate">
                  Custom Exam Pattern
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#438BFF] mt-0.5 truncate">
                  Any Q (1–300) · Own Sections
                </div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Test Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Full Mock #3"
                className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm text-[#F5F7F7]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Exam / Paper Name
              </label>
              <input
                type="text"
                value={examName}
                onChange={(e) => setExamName(e.target.value)}
                placeholder="Enter your target exam or paper"
                className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm text-[#F5F7F7]"
              />
            </div>
          </div>

          {/* 50 / 100 / 150 / 200 / Custom Questions & Time Limit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Total Questions (50 / 100 / 150 / 200 / Custom)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {QUESTION_PRESETS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSelectQuestionCount(q)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-mono border ${
                      !isCustomQuestionMode && totalQuestions === q
                        ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F] font-semibold'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    {q}Q
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setActivePresetId('custom');
                    setIsCustomQuestionMode(true);
                  }}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border ${
                    isCustomQuestionMode ||
                    !QUESTION_PRESETS.includes(
                      totalQuestions as (typeof QUESTION_PRESETS)[number]
                    )
                      ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF] font-semibold'
                      : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                  }`}
                >
                  Custom
                </button>
              </div>
              <input
                type="number"
                min={1}
                max={300}
                value={totalQuestions}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(300, Number(e.target.value) || 1));
                  setActivePresetId('custom');
                  setIsCustomQuestionMode(true);
                  setTotalQuestions(val);
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Time Limit (Minutes)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {TIME_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDurationMinutes(m)}
                    className={`min-h-[36px] px-2.5 rounded-lg text-xs font-mono border ${
                      durationMinutes === m
                        ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF] font-semibold'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={1}
                max={360}
                value={durationMinutes}
                onChange={(e) =>
                  setDurationMinutes(Math.max(1, Math.min(360, Number(e.target.value) || 1)))
                }
                className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7]"
              />
            </div>
          </div>

          {/* Custom Marking Scheme */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Marks / Correct (+)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[1, 2, 4].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setMarksPerCorrect(v)}
                    className={`min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg text-xs font-mono border ${
                      marksPerCorrect === v
                        ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F] font-semibold'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    +{v}
                  </button>
                ))}
              </div>
              <input
                type="number"
                step="0.01"
                min={0}
                max={20}
                value={marksPerCorrect}
                onChange={(e) =>
                  setMarksPerCorrect(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#00D68F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Negative / Wrong (-)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[0, 0.25, 0.33, 0.5, 0.66, 1].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setNegativeMarksPerWrong(v)}
                    className={`min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg text-xs font-mono border ${
                      negativeMarksPerWrong === v
                        ? 'bg-red-500/15 border-red-500 text-red-400 font-semibold'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    {v === 0 ? '0' : `-${v}`}
                  </button>
                ))}
              </div>
              <input
                type="number"
                step="0.01"
                min={0}
                max={10}
                value={negativeMarksPerWrong}
                onChange={(e) =>
                  setNegativeMarksPerWrong(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-red-400"
              />
            </div>
          </div>

          {/* Custom OMR Sections Builder */}
          <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#438BFF]" />
                <div>
                  <span className="text-xs font-semibold text-[#F5F7F7]">
                    Custom OMR Sections (Part A / Part B / Papers)
                  </span>
                  <p className="text-[11px] text-[#929B9B]">
                    Group questions into sections like your exam paper for quick tab switching.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !useSections;
                  setUseSections(next);
                  if (next && sections.length === 0) {
                    setSections(createEvenSections(totalQuestions, 2));
                  }
                }}
                className={`min-h-[40px] sm:min-h-[34px] px-3 rounded-lg text-xs font-semibold border ${
                  useSections
                    ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                    : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                }`}
              >
                {useSections ? 'Sections On' : 'Single Sheet'}
              </button>
            </div>

            {useSections && (
              <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[2, 3, 4, 5].map((parts) => (
                      <button
                        key={parts}
                        type="button"
                        onClick={() =>
                          setSections(createEvenSections(totalQuestions, parts))
                        }
                        className="min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.08] text-[11px] text-[#929B9B] hover:text-[#F5F7F7]"
                      >
                        Split {parts}×
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setSections((prev) => [
                          ...prev,
                          {
                            id: `sec_${Date.now()}`,
                            name: `Section ${prev.length + 1}`,
                            questionCount: Math.max(
                              5,
                              totalQuestions - sectionsAssignedSum
                            ),
                          },
                        ])
                      }
                      className="min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-[#438BFF]/15 border border-[#438BFF]/40 text-[11px] font-medium text-[#438BFF] inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Add Section
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                    <span
                      className={
                        sectionsAssignedSum === totalQuestions
                          ? 'text-[#00D68F]'
                          : 'text-amber-400'
                      }
                    >
                      Assigned: {sectionsAssignedSum}/{totalQuestions}Q
                    </span>
                    {sectionsAssignedSum !== totalQuestions &&
                      sectionsAssignedSum > 0 && (
                        <button
                          type="button"
                          onClick={() => setTotalQuestions(sectionsAssignedSum)}
                          className="underline text-[#438BFF]"
                        >
                          Match Total ({sectionsAssignedSum}Q)
                        </button>
                      )}
                  </div>
                </div>

                <div className="space-y-2">
                  {sections.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="flex items-center gap-2"
                    >
                      <span className="text-[11px] font-mono text-[#929B9B] w-6 shrink-0">
                        #{idx + 1}
                      </span>
                      <input
                        type="text"
                        value={sec.name}
                        onChange={(e) =>
                          setSections((prev) =>
                            prev.map((item) =>
                              item.id === sec.id
                                ? { ...item, name: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder={`Section ${idx + 1}`}
                        className="flex-1 min-h-[38px] rounded-lg bg-[#121719] border border-white/[0.08] px-2.5 text-xs text-[#F5F7F7]"
                      />
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={sec.questionCount}
                        onChange={(e) =>
                          setSections((prev) =>
                            prev.map((item) =>
                              item.id === sec.id
                                ? {
                                    ...item,
                                    questionCount: Math.max(
                                      1,
                                      Math.min(300, Number(e.target.value) || 1)
                                    ),
                                  }
                                : item
                            )
                          )
                        }
                        aria-label={`Question count for ${sec.name}`}
                        className="w-20 min-h-[38px] rounded-lg bg-[#121719] border border-white/[0.08] px-2 text-xs font-mono text-center text-[#F5F7F7]"
                      />
                      {sections.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSections((prev) =>
                              prev.filter((item) => item.id !== sec.id)
                            )
                          }
                          aria-label={`Remove ${sec.name}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg bg-[#121719] border border-white/[0.08] text-[#929B9B] hover:text-red-400 inline-flex items-center justify-center shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Strict 1-Click OMR Lock Option */}
          <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#00D68F] shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold text-[#F5F7F7]">
                  OMR Bubble Change Rule
                </div>
                <p className="text-[11px] text-[#929B9B]">
                  Real offline OMR ki tarah 1-click ke baad bubble lock karein, ya practice mein change allowed rakhein.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStrictBubbleLock(false)}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-left transition-colors ${
                  !strictBubbleLock
                    ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#F5F7F7]'
                    : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                }`}
              >
                <div className="text-xs font-semibold">Flexible (Change Allowed)</div>
                <div className="text-[11px] opacity-80">CBT / normal practice mode</div>
              </button>
              <button
                type="button"
                onClick={() => setStrictBubbleLock(true)}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-left transition-colors ${
                  strictBubbleLock
                    ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#F5F7F7]'
                    : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                }`}
              >
                <div className="text-xs font-semibold">Strict OMR Lock (No Change)</div>
                <div className="text-[11px] opacity-80">1 click ke baad answer lock ho jayega</div>
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold hover:bg-[#00C07F] inline-flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            Launch Timed OMR Sheet ({totalQuestions}Q · {durationMinutes}m
            {useSections && sections.length > 0
              ? ` · ${sections.length} Sections`
              : ''}
            {strictBubbleLock ? ' · Strict Lock' : ''})
          </button>
        </form>

        {/* Saved Mock Test History */}
        <div className="lg:col-span-5 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Target className="w-5 h-5 text-[#438BFF] shrink-0" />
              <h2 className="text-base font-semibold text-[#F5F7F7] truncate">
                Mock Test Score History
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-mono tabular-nums text-[#929B9B]">
                {mockTests.length} saved
              </span>
              {mockTests.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const csvCell = (val: string | number) => {
                      const s = String(val ?? '');
                      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
                      return `"${safe.replace(/"/g, '""')}"`;
                    };
                    const rows: Array<Array<string | number>> = [
                      ['Date', 'Exam', 'Title', 'Questions', 'Right', 'Wrong', 'Skip', 'Net Score', 'Max Score', 'Accuracy %', 'Minutes Used'],
                      ...mockTests.map((m) => [
                        new Date(m.createdAt).toLocaleDateString(),
                        m.examName,
                        m.title,
                        m.totalQuestions,
                        m.correctCount,
                        m.wrongCount,
                        m.unattemptedCount,
                        m.netScore,
                        m.maxScore,
                        m.accuracyPercent,
                        Math.round(m.timeUsedSeconds / 60),
                      ]),
                    ];
                    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n');
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                    void saveOrShareBlob(blob, 'learvexa-mock-test-history.csv', {
                      title: 'LEARVEXA Mock Test History (CSV)',
                      share: true,
                    });
                  }}
                  className="min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] hover:border-[#00D68F]/50 text-[11px] font-medium text-[#F5F7F7] inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3 text-[#00D68F]" />
                  CSV
                </button>
              )}
            </div>
          </div>

          {mockTests.length > 0 && (() => {
            const bestPct = Math.max(
              ...mockTests.map((m) => (m.maxScore > 0 ? Math.round((m.netScore / m.maxScore) * 100) : 0))
            );
            const avgAcc = Math.round(
              mockTests.reduce((sum, m) => sum + (m.accuracyPercent || 0), 0) / mockTests.length
            );
            const deltaPct =
              mockTests.length >= 2
                ? (mockTests[0].accuracyPercent || 0) - (mockTests[1].accuracyPercent || 0)
                : null;
            return (
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-2.5">
                  <div className="text-[10px] text-[#929B9B]">Best Score</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#00D68F]">
                    {bestPct}%
                  </div>
                </div>
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-2.5">
                  <div className="text-[10px] text-[#929B9B]">Avg Accuracy</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#438BFF]">
                    {avgAcc}%
                  </div>
                </div>
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-2.5">
                  <div className="text-[10px] text-[#929B9B] flex items-center gap-1">
                    <TrendingUp className="w-3 h-3 text-indigo-400" />
                    Latest Δ
                  </div>
                  <div
                    className={`text-sm font-bold font-mono tabular-nums ${
                      deltaPct === null
                        ? 'text-[#929B9B]'
                        : deltaPct >= 0
                        ? 'text-[#00D68F]'
                        : 'text-red-400'
                    }`}
                  >
                    {deltaPct === null ? '—' : `${deltaPct >= 0 ? '+' : ''}${deltaPct}%`}
                  </div>
                </div>
              </div>
            );
          })()}

          {mockTests.length === 0 ? (
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-8 text-center space-y-2">
              <RotateCcw className="w-8 h-8 text-[#929B9B] mx-auto" />
              <p className="text-sm font-medium text-[#F5F7F7]">
                No mock tests logged yet
              </p>
              <p className="text-xs text-[#929B9B]">
                Pick 50, 100, 150, 200, or custom questions on the left and start a timed OMR session.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
              {mockTests.map((item) => {
                const negTotal = +(item.wrongCount * item.negativeMarksPerWrong).toFixed(2);
                const minsUsed = Math.round(item.timeUsedSeconds / 60);
                return (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[#438BFF] truncate">
                          {item.examName} · {item.totalQuestions}Q
                          {item.strictBubbleLock ? ' · Strict Lock' : ''} ·{' '}
                          {new Date(item.createdAt).toLocaleDateString()}
                        </p>
                        <h3 className="text-sm font-semibold text-[#F5F7F7] truncate">
                          {item.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-2.5 py-1 rounded-lg bg-[#00D68F]/15 text-xs font-bold font-mono tabular-nums text-[#00D68F]">
                          {item.netScore}/{item.maxScore}
                        </span>
                        <button
                          type="button"
                          onClick={() => applyRetakeFromHistory(item)}
                          className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.08] text-[11px] text-[#F5F7F7] hover:border-[#00D68F]"
                        >
                          Reuse
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMockTest(item.id)}
                          className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] flex items-center justify-center text-[#929B9B] hover:text-red-400"
                          aria-label="Delete mock test attempt"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                      <span className="text-[#00D68F]">
                        Right: {item.correctCount}
                      </span>
                      <span className="text-red-400">
                        Wrong: {item.wrongCount} (-{negTotal})
                      </span>
                      <span className="text-[#929B9B]">
                        Skip: {item.unattemptedCount}
                      </span>
                      <span className="text-[#438BFF]">
                        Acc: {item.accuracyPercent}%
                      </span>
                      <span className="text-[#929B9B]">{minsUsed}m used</span>
                    </div>

                    {item.sectionSummaries && item.sectionSummaries.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1.5 border-t border-white/[0.06] text-[11px] font-mono tabular-nums text-[#929B9B]">
                        {item.sectionSummaries.map((sec) => (
                          <span key={sec.id}>
                            {sec.name}: {sec.attemptedCount}/{sec.questionCount}
                            {sec.netScore !== null ? ` (${sec.netScore})` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
