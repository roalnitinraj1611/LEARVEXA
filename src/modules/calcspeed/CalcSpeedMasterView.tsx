import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bookmark,
  BookOpen,
  Crown,
  Flame,
  Lightbulb,
  Lock,
  Play,
  RotateCcw,
  Table2,
  Target,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import { FOCUS_PRO_ACCESS } from '../../core/focusProBackground';
import {
  CALC_LEVELS,
  CALC_MODES,
  CALC_TOPICS,
  CalcDifficulty,
  CalcPracticeMode,
  CalcQuestion,
  CalcQuestionAttempt,
  CalcSessionConfig,
  CalcSessionRecord,
  CalcSpeedStoreState,
  CalcTopicId,
} from './calcSpeedTypes';
import {
  computeDailyStreak,
  computeLevelUnlockStatus,
  getLocalDateStr,
  loadCalcSpeedState,
  recordCompletedSession,
  saveCalcSpeedState,
  toggleBookmarkQuestion,
} from './calcSpeedStorage';
import { CALC_TRICKS } from './calcTricksData';
import { CalcSpeedPracticeRunner } from './CalcSpeedPracticeRunner';
import { CalcChartsView } from './CalcChartsView';
import {
  generateCubeRootsRangeQuestions,
  generateCubesRangeQuestions,
  generateFractionPercentQuestions,
  generateSquaresRangeQuestions,
  generateTablesRangeQuestions,
} from './questionGenerator';
import {
  generateBaseSquaresQuestions,
  generateBlitzQuestions,
  generateChainMathQuestions,
  generateDigitalSumQuestions,
  generateMissingNumberQuestions,
  generateShortcutDivideQuestions,
  generateShortcutMultiplyQuestions,
  generateUnitDigitQuestions,
} from './speedDrillsGenerator';

type HubTab = 'practice' | 'charts' | 'notebook' | 'analytics' | 'tricks';

const QUESTION_COUNTS = [10, 20, 30, 50];
const TIMER_PRESETS: Array<{ label: string; seconds: number }> = [
  { label: 'No Limit', seconds: 0 },
  { label: '1m', seconds: 60 },
  { label: '3m', seconds: 180 },
  { label: '5m', seconds: 300 },
  { label: '10m', seconds: 600 },
  { label: '15m', seconds: 900 },
];

const EXAM_PACE_TARGETS = [
  { id: 'ssc', label: 'SSC', targetSec: 8 },
  { id: 'bank', label: 'Banking', targetSec: 10 },
  { id: 'railway', label: 'Railway', targetSec: 12 },
] as const;

const VIP_MODES = new Set<CalcPracticeMode>(['speed', 'daily100', 'exam']);
const VIP_LEVELS = new Set<CalcDifficulty>(['advanced', 'expert']);

export const CalcSpeedMasterView: React.FC = () => {
  const [store, setStore] = useState<CalcSpeedStoreState>(() => loadCalcSpeedState());
  const [tab, setTab] = useState<HubTab>('practice');
  const [activeConfig, setActiveConfig] = useState<CalcSessionConfig | null>(null);
  const [runSeq, setRunSeq] = useState(0);

  // Builder state
  const [mode, setMode] = useState<CalcPracticeMode>('topic');
  const [difficulty, setDifficulty] = useState<CalcDifficulty>('beginner');
  const [topic, setTopic] = useState<CalcTopicId>('addition');
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [totalTimerSeconds, setTotalTimerSeconds] = useState<number>(0);
  const [customMinutes, setCustomMinutes] = useState<string>('');
  const [autoNext, setAutoNext] = useState<boolean>(true);
  const [notebookTab, setNotebookTab] = useState<'wrong' | 'bookmarks'>('wrong');
  const [expandedNotebookId, setExpandedNotebookId] = useState<string | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(store.dailyGoal));
  const [targetPaceId, setTargetPaceId] = useState<(typeof EXAM_PACE_TARGETS)[number]['id']>('ssc');

  const updateStore = (next: CalcSpeedStoreState) => {
    setStore(next);
    saveCalcSpeedState(next);
  };

  const launchSession = (cfg: CalcSessionConfig) => {
    setRunSeq((n) => n + 1);
    setActiveConfig(cfg);
  };

  const today = getLocalDateStr();
  const todaySolved = store.dailyQuestionCounts[today] || 0;
  const dailyPct = Math.min(
    100,
    Math.round((todaySolved / Math.max(1, store.dailyGoal)) * 100)
  );
  const streakInfo = useMemo(
    () => computeDailyStreak(store.activeDayDates),
    [store.activeDayDates]
  );

  const bestBlitzScore = useMemo(() => {
    let best = 0;
    for (const s of store.sessions) {
      if (s.label.includes('60s Blitz') && s.correctCount > best) {
        best = s.correctCount;
      }
    }
    return best;
  }, [store.sessions]);

  // Aggregate real stats
  const totals = useMemo(() => {
    let attempted = 0;
    let correct = 0;
    let wrong = 0;
    let timeMs = 0;
    for (const t of CALC_TOPICS) {
      const s = store.topicStats[t.id];
      if (!s) continue;
      attempted += s.attempted;
      correct += s.correct;
      wrong += s.wrong;
      timeMs += s.totalTimeMs;
    }
    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
    const avgSec = attempted > 0 ? (timeMs / attempted / 1000).toFixed(1) : '0.0';
    return { attempted, correct, wrong, accuracy, avgSec };
  }, [store.topicStats]);

  const handleSelectMode = (m: CalcPracticeMode) => {
    setMode(m);
    const meta = CALC_MODES.find((x) => x.id === m);
    if (meta) {
      setQuestionCount(meta.defaultCount);
      setTotalTimerSeconds(meta.defaultTimerSeconds);
      setCustomMinutes('');
    }
  };

  const handleStartPractice = () => {
    const customSec = Number(customMinutes) > 0 ? Math.round(Number(customMinutes) * 60) : null;
    const meta = CALC_MODES.find((x) => x.id === mode);
    const finalTimer = customSec !== null ? customSec : totalTimerSeconds;
    const finalCount = mode === 'daily100' ? 100 : questionCount;

    launchSession({
      mode,
      difficulty,
      topic,
      questionCount: finalCount,
      totalTimerSeconds: finalTimer,
      perQuestionSeconds: mode === 'speed' ? meta?.perQuestionSeconds || 12 : 0,
      autoNext,
      sessionLabel:
        mode === 'topic'
          ? `${CALC_TOPICS.find((t) => t.id === topic)?.label || topic} · ${difficulty}`
          : `${meta?.label || mode} · ${difficulty}`,
    });
  };

  const handleStartAutoRevision = () => {
    if (store.wrongNotebook.length > 0) {
      const picked = store.wrongNotebook.slice(0, 15).map((item) => item.question);
      launchSession({
        mode: 'accuracy',
        difficulty,
        topic: 'addition',
        questionCount: picked.length,
        totalTimerSeconds: 0,
        perQuestionSeconds: 0,
        autoNext: false,
        customQuestions: picked,
        sessionLabel: 'Auto Revision (Mistakes)',
      });
      return;
    }
    // Otherwise pick weakest attempted topic
    const attemptedTopics = CALC_TOPICS.map((t) => store.topicStats[t.id]).filter(
      (s) => s && s.attempted > 0
    );
    const weakest = attemptedTopics.sort(
      (a, b) => a.correct / a.attempted - b.correct / b.attempted
    )[0];
    launchSession({
      mode: 'topic',
      difficulty,
      topic: weakest?.topic || 'multiplication',
      questionCount: 15,
      totalTimerSeconds: 0,
      perQuestionSeconds: 0,
      autoNext: true,
      sessionLabel: weakest
        ? `Revision: ${CALC_TOPICS.find((t) => t.id === weakest.topic)?.label}`
        : 'Warmup Revision',
    });
  };

  const handleSessionComplete = (
    record: CalcSessionRecord,
    attempts: CalcQuestionAttempt[]
  ) => {
    setStore((prev) => {
      const next = recordCompletedSession(prev, record, attempts);
      saveCalcSpeedState(next);
      return next;
    });
  };

  const handleToggleBookmark = (q: CalcQuestion) => {
    setStore((prev) => {
      const next = toggleBookmarkQuestion(prev, q);
      saveCalcSpeedState(next);
      return next;
    });
  };

  const handleSaveDailyGoal = () => {
    const num = Math.max(10, Math.min(500, Math.round(Number(goalDraft) || 50)));
    setEditingGoal(false);
    setGoalDraft(String(num));
    setStore((prev) => {
      const next = { ...prev, dailyGoal: num };
      saveCalcSpeedState(next);
      return next;
    });
  };

  if (activeConfig) {
    return (
      <CalcSpeedPracticeRunner
        key={`calc_run_${runSeq}`}
        config={activeConfig}
        storeState={store}
        onToggleBookmark={handleToggleBookmark}
        onSessionComplete={handleSessionComplete}
        onExit={() => setActiveConfig(null)}
        onRestart={(cfg) => launchSession({ ...cfg })}
      />
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-[#F5F7F7]">
          Calc Speed
        </h1>

        <div className="inline-flex items-center p-1 rounded-xl bg-[#121719] border border-white/[0.08] h-10 overflow-x-auto no-scrollbar max-w-full">
          {(
            [
              { id: 'practice', label: 'Practice', Icon: Zap, vip: false },
              { id: 'charts', label: 'Charts', Icon: Table2, vip: false },
              { id: 'notebook', label: 'Notebook', Icon: BookOpen, vip: false },
              { id: 'analytics', label: 'Stats', Icon: BarChart3, vip: true },
              { id: 'tricks', label: 'Tricks', Icon: Lightbulb, vip: true },
            ] as const
          ).map(({ id, label, Icon, vip }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-full px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                tab === id
                  ? 'bg-[#00D68F] text-[#050607] font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
              {vip && FOCUS_PRO_ACCESS.isProUnlocked && (
                <Crown
                  className={`w-2.5 h-2.5 shrink-0 ${
                    tab === id ? 'text-[#050607]/75' : 'text-amber-400'
                  }`}
                />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* PRACTICE TAB */}
      {tab === 'practice' && (
        <div className="space-y-4">
          {/* Daily Goal + Streak + Auto-Revision */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-8 rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F7F7]">
                  <Target className="w-4 h-4 text-[#00D68F]" />
                  <span>Daily Goal</span>
                  <span className="font-mono tabular-nums text-[#00D68F]">
                    {todaySolved}/{store.dailyGoal} Qs
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-semibold text-amber-300 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    {streakInfo.currentStreak}d streak
                  </span>
                  {editingGoal ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        value={goalDraft}
                        onChange={(e) => setGoalDraft(e.target.value)}
                        className="w-16 min-h-[40px] sm:min-h-[28px] px-2 rounded-lg bg-[#0D1012] border border-[#00D68F] text-xs text-[#F5F7F7]"
                      />
                      <button
                        type="button"
                        onClick={handleSaveDailyGoal}
                        className="min-h-[40px] sm:min-h-[28px] px-2 rounded-lg bg-[#00D68F] text-black text-[10px] font-bold"
                      >
                        OK
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setGoalDraft(String(store.dailyGoal));
                        setEditingGoal(true);
                      }}
                      className="text-[11px] text-[#438BFF] hover:underline"
                    >
                      Edit Goal
                    </button>
                  )}
                </div>
              </div>
              <div className="h-2 rounded-full bg-[#0D1012] overflow-hidden">
                <div
                  className="h-full bg-[#00D68F] transition-all duration-300"
                  style={{ width: `${dailyPct}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleStartAutoRevision}
              className="md:col-span-4 rounded-2xl bg-[#438BFF]/12 hover:bg-[#438BFF]/20 border border-[#438BFF]/35 p-4 text-left flex items-center justify-between gap-2 transition-colors"
            >
              <div>
                <div className="text-xs font-bold text-[#438BFF] flex items-center gap-1.5 flex-wrap">
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Auto Revision</span>
                  {FOCUS_PRO_ACCESS.isProUnlocked && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-400 border border-amber-400/30">
                      <Crown className="w-2.5 h-2.5" />
                      Pro
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#929B9B] mt-0.5 tabular-nums">
                  {store.wrongNotebook.length > 0
                    ? `${store.wrongNotebook.length} mistake(s) queued`
                    : 'Practice weakest topic'}
                </div>
              </div>
              <Play className="w-4 h-4 text-[#438BFF] shrink-0" />
            </button>
          </div>

          {/* Featured 60s Blitz + Fast Calculation Lab */}
          <div className="rounded-2xl bg-[#121719] border border-amber-400/25 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                  <Flame className="w-4 h-4 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#F5F7F7] flex items-center gap-2 flex-wrap">
                    <span>60-Second Blitz &amp; Speed Drills</span>
                    {FOCUS_PRO_ACCESS.isProUnlocked && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-400 border border-amber-400/30">
                        <Crown className="w-2.5 h-2.5" />
                        VIP
                      </span>
                    )}
                    {bestBlitzScore > 0 && (
                      <span className="font-mono text-[11px] text-amber-300">
                        Best: {bestBlitzScore} Qs
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#929B9B]">
                    Fill-and-go rapid fire · beat your 60s record
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  launchSession({
                    mode: 'quick',
                    difficulty,
                    topic: 'addition',
                    questionCount: 120,
                    totalTimerSeconds: 60,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateBlitzQuestions(120, difficulty),
                    sessionLabel: '60s Blitz',
                  })
                }
                className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold flex items-center gap-1.5 shrink-0"
              >
                <Zap className="w-3.5 h-3.5 fill-current" />
                Start 60s
              </button>
            </div>

            {/* Recall Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() =>
                  launchSession({
                    mode: 'topic',
                    difficulty,
                    topic: 'tables',
                    questionCount: 25,
                    totalTimerSeconds: 240,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateTablesRangeQuestions(2, 30, 25, difficulty),
                    sessionLabel: 'Tables 2–30 Mix',
                  })
                }
                className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] hover:border-[#00D68F]/50 text-[11px] font-semibold text-[#F5F7F7]"
              >
                Tables 2–30
              </button>
              <button
                type="button"
                onClick={() =>
                  launchSession({
                    mode: 'topic',
                    difficulty,
                    topic: 'squares',
                    questionCount: 20,
                    totalTimerSeconds: 240,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateSquaresRangeQuestions(1, 100, 20, difficulty),
                    sessionLabel: 'Squares 1–100',
                  })
                }
                className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] hover:border-[#00D68F]/50 text-[11px] font-semibold text-[#F5F7F7]"
              >
                Squares 1–100
              </button>
              <button
                type="button"
                onClick={() =>
                  launchSession({
                    mode: 'topic',
                    difficulty,
                    topic: 'cubes',
                    questionCount: 20,
                    totalTimerSeconds: 300,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateCubesRangeQuestions(1, 40, 20, difficulty),
                    sessionLabel: 'Cubes 1–40',
                  })
                }
                className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] hover:border-[#00D68F]/50 text-[11px] font-semibold text-[#F5F7F7]"
              >
                Cubes 1–40
              </button>
              <button
                type="button"
                onClick={() =>
                  launchSession({
                    mode: 'topic',
                    difficulty,
                    topic: 'cubes',
                    questionCount: 15,
                    totalTimerSeconds: 240,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateCubeRootsRangeQuestions(1, 40, 15, difficulty),
                    sessionLabel: '∛ Cube Roots (1–40)',
                  })
                }
                className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] hover:border-[#00D68F]/50 text-[11px] font-semibold text-[#F5F7F7]"
              >
                Cube Roots
              </button>
              <button
                type="button"
                onClick={() =>
                  launchSession({
                    mode: 'topic',
                    difficulty,
                    topic: 'percentage',
                    questionCount: 15,
                    totalTimerSeconds: 180,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateFractionPercentQuestions(15, difficulty),
                    sessionLabel: 'Fraction ↔ %',
                  })
                }
                className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] hover:border-[#00D68F]/50 text-[11px] font-semibold text-[#F5F7F7]"
              >
                Frac ↔ %
              </button>
              <button
                type="button"
                onClick={() => setTab('charts')}
                className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#438BFF]/15 border border-[#438BFF]/35 text-[11px] font-semibold text-[#438BFF] flex items-center gap-1"
              >
                <Table2 className="w-3 h-3" />
                Charts
              </button>
            </div>

            {/* Speed Shortcut Drills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/[0.06]">
              {(
                [
                  {
                    label: '×11 / 15 / 25 / 99',
                    sub: 'Fast multiply',
                    run: () =>
                      launchSession({
                        mode: 'topic',
                        difficulty,
                        topic: 'multiplication',
                        questionCount: 20,
                        totalTimerSeconds: 180,
                        perQuestionSeconds: 0,
                        autoNext: true,
                        customQuestions: generateShortcutMultiplyQuestions(20, difficulty),
                        sessionLabel: 'Fast Multiply (×11/15/25/99)',
                      }),
                  },
                  {
                    label: '÷5 / 25 / 125',
                    sub: 'Fast divide',
                    run: () =>
                      launchSession({
                        mode: 'topic',
                        difficulty,
                        topic: 'division',
                        questionCount: 15,
                        totalTimerSeconds: 150,
                        perQuestionSeconds: 0,
                        autoNext: true,
                        customQuestions: generateShortcutDivideQuestions(15, difficulty),
                        sessionLabel: 'Fast Divide (÷5/25/125)',
                      }),
                  },
                  {
                    label: 'Base 50 / 100 & 5²',
                    sub: 'Vedic squares',
                    run: () =>
                      launchSession({
                        mode: 'topic',
                        difficulty,
                        topic: 'squares',
                        questionCount: 15,
                        totalTimerSeconds: 180,
                        perQuestionSeconds: 0,
                        autoNext: true,
                        customQuestions: generateBaseSquaresQuestions(15, difficulty),
                        sessionLabel: 'Base 50/100 Squares',
                      }),
                  },
                  {
                    label: 'Missing ?',
                    sub: 'Reverse math',
                    run: () =>
                      launchSession({
                        mode: 'topic',
                        difficulty,
                        topic: 'simplification',
                        questionCount: 20,
                        totalTimerSeconds: 180,
                        perQuestionSeconds: 0,
                        autoNext: true,
                        customQuestions: generateMissingNumberQuestions(20, difficulty),
                        sessionLabel: 'Missing Number (?)',
                      }),
                  },
                  {
                    label: 'Unit Digit',
                    sub: '1-digit cyclicity',
                    run: () =>
                      launchSession({
                        mode: 'topic',
                        difficulty,
                        topic: 'simplification',
                        questionCount: 15,
                        totalTimerSeconds: 120,
                        perQuestionSeconds: 0,
                        autoNext: true,
                        customQuestions: generateUnitDigitQuestions(15, difficulty),
                        sessionLabel: 'Unit Digit Finder',
                      }),
                  },
                  {
                    label: 'Digital Sum',
                    sub: 'Cast out 9s',
                    run: () =>
                      launchSession({
                        mode: 'topic',
                        difficulty,
                        topic: 'addition',
                        questionCount: 15,
                        totalTimerSeconds: 120,
                        perQuestionSeconds: 0,
                        autoNext: true,
                        customQuestions: generateDigitalSumQuestions(15, difficulty),
                        sessionLabel: 'Digital Sum (1–9)',
                      }),
                  },
                  {
                    label: 'Chain Math',
                    sub: 'Running memory',
                    run: () =>
                      launchSession({
                        mode: 'mental',
                        difficulty,
                        topic: 'addition',
                        questionCount: 15,
                        totalTimerSeconds: 180,
                        perQuestionSeconds: 0,
                        autoNext: true,
                        customQuestions: generateChainMathQuestions(15, difficulty),
                        sessionLabel: 'Chain Math',
                      }),
                  },
                  {
                    label: 'Shortcut Tricks',
                    sub: 'Solved examples',
                    run: () => setTab('tricks'),
                  },
                ] as const
              ).map((card) => (
                <button
                  key={card.label}
                  type="button"
                  onClick={card.run}
                  className="min-h-[48px] px-3 py-2 rounded-xl bg-[#0D1012] border border-white/[0.08] hover:border-[#00D68F]/50 text-left transition-colors"
                >
                  <div className="text-[11px] font-bold text-[#F5F7F7] leading-tight">
                    {card.label}
                  </div>
                  <div className="text-[10px] text-[#929B9B] mt-0.5">{card.sub}</div>
                </button>
              ))}
            </div>
          </div>

          {/* 4 Learning Levels with Unlock System */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929B9B]">
              Level
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {CALC_LEVELS.map((lv) => {
                const unlock = computeLevelUnlockStatus(store, lv.id);
                const selected = difficulty === lv.id;
                return (
                  <button
                    key={lv.id}
                    type="button"
                    disabled={!unlock.unlocked}
                    onClick={() => setDifficulty(lv.id)}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      !unlock.unlocked
                        ? 'bg-[#0D1012]/60 border-white/[0.06] opacity-65 cursor-not-allowed'
                        : selected
                        ? 'bg-[#171D20] border-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="text-[10px] font-bold uppercase tracking-wider"
                        style={{ color: unlock.unlocked ? lv.accent : '#929B9B' }}
                      >
                        {lv.badge}
                      </span>
                      <div className="flex items-center gap-1">
                        {VIP_LEVELS.has(lv.id) && FOCUS_PRO_ACCESS.isProUnlocked && (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1 py-0.5 rounded bg-amber-400/15 text-amber-400 border border-amber-400/30">
                            <Crown className="w-2.5 h-2.5" />
                            VIP
                          </span>
                        )}
                        {!unlock.unlocked && <Lock className="w-3.5 h-3.5 text-[#929B9B]" />}
                      </div>
                    </div>
                    <div className="text-sm font-bold text-[#F5F7F7] mt-0.5">
                      {lv.label}
                    </div>
                    <div className="text-[10px] text-[#929B9B] mt-0.5 tabular-nums">
                      {unlock.unlocked
                        ? lv.shortLabel
                        : `${unlock.prevAttempted}/${unlock.prevRequired}Q · ${unlock.prevAccuracy}/${unlock.accuracyRequired}%`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 8 Practice Modes */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929B9B]">
              Mode
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CALC_MODES.map((m) => {
                const active = mode === m.id;
                const isVipMode = VIP_MODES.has(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectMode(m.id)}
                    className={`min-h-[56px] rounded-xl border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold leading-tight truncate">
                        {m.label}
                      </span>
                      {isVipMode && FOCUS_PRO_ACCESS.isProUnlocked && (
                        <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                      )}
                    </div>
                    <div className="text-[10px] text-[#929B9B] mt-0.5">{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 16 Topics (shown for Topic-wise Practice) */}
          {mode === 'topic' && (
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929B9B]">
                Topic (16)
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                {CALC_TOPICS.map((t) => {
                  const active = topic === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTopic(t.id)}
                      className={`min-h-[48px] rounded-xl border px-2 py-1.5 text-center transition-colors ${
                        active
                          ? 'bg-[#438BFF]/18 border-[#438BFF] text-[#438BFF]'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7] hover:border-white/20'
                      }`}
                    >
                      <div className="text-xs font-bold font-mono">{t.symbol}</div>
                      <div className="text-[10px] leading-tight truncate mt-0.5">
                        {t.shortLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Test Settings + Launch */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {mode !== 'daily100' && (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[#929B9B]">Questions</span>
                  <div className="grid grid-cols-4 gap-2">
                    {QUESTION_COUNTS.map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setQuestionCount(cnt)}
                        className={`min-h-[40px] rounded-xl border text-xs font-bold font-mono ${
                          questionCount === cnt
                            ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                            : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[#929B9B]">
                  Timer {mode === 'speed' ? '(12s/Q + optional total)' : ''}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {TIMER_PRESETS.map((p) => (
                    <button
                      key={p.seconds}
                      type="button"
                      onClick={() => {
                        setTotalTimerSeconds(p.seconds);
                        setCustomMinutes('');
                      }}
                      className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-semibold ${
                        totalTimerSeconds === p.seconds && !customMinutes
                          ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={60}
                    placeholder="Custom min"
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    className="w-24 min-h-[38px] px-2.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-[11px] text-[#F5F7F7] placeholder:text-[#929B9B]/70 focus:outline-none focus:border-[#438BFF]"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs text-[#F5F7F7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoNext}
                  onChange={(e) => setAutoNext(e.target.checked)}
                  className="accent-[#00D68F] w-4 h-4"
                />
                Auto-advance on correct answer
              </label>

              <button
                type="button"
                onClick={handleStartPractice}
                className="min-h-[48px] px-7 rounded-xl bg-[#00D68F] hover:bg-[#00bf7f] text-sm font-bold text-black flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Practice
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CHARTS TAB (Tables 30, Squares 100, Cubes 40, Frac-%, Powers, Triplets) */}
      {tab === 'charts' && (
        <CalcChartsView difficulty={difficulty} onLaunchSession={launchSession} />
      )}

      {/* NOTEBOOK TAB (Wrong Answers + Bookmarks) */}
      {tab === 'notebook' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex p-1 rounded-xl bg-[#121719] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setNotebookTab('wrong')}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold ${
                  notebookTab === 'wrong'
                    ? 'bg-red-500/20 text-red-400'
                    : 'text-[#929B9B]'
                }`}
              >
                Wrong Answers ({store.wrongNotebook.length})
              </button>
              <button
                type="button"
                onClick={() => setNotebookTab('bookmarks')}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                  notebookTab === 'bookmarks'
                    ? 'bg-amber-400/20 text-amber-300'
                    : 'text-[#929B9B]'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                Bookmarks ({store.bookmarks.length})
              </button>
            </div>

            {(notebookTab === 'wrong'
              ? store.wrongNotebook.length
              : store.bookmarks.length) > 0 && (
              <button
                type="button"
                onClick={() => {
                  const list =
                    notebookTab === 'wrong' ? store.wrongNotebook : store.bookmarks;
                  launchSession({
                    mode: 'accuracy',
                    difficulty,
                    topic: 'addition',
                    questionCount: Math.min(25, list.length),
                    totalTimerSeconds: 0,
                    perQuestionSeconds: 0,
                    autoNext: false,
                    customQuestions: list.slice(0, 25).map((x) => x.question),
                    sessionLabel:
                      notebookTab === 'wrong' ? 'Wrong Notebook Drill' : 'Bookmarks Drill',
                  });
                }}
                className="min-h-[38px] px-4 rounded-xl bg-[#00D68F] text-black text-xs font-bold flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                Practice List
              </button>
            )}
          </div>

          {(() => {
            const list =
              notebookTab === 'wrong' ? store.wrongNotebook : store.bookmarks;
            if (list.length === 0) {
              return (
                <div className="rounded-2xl bg-[#121719] border border-dashed border-white/15 p-10 text-center text-xs text-[#929B9B]">
                  {notebookTab === 'wrong'
                    ? 'No mistakes recorded yet.'
                    : 'No bookmarked questions yet.'}
                </div>
              );
            }
            return (
              <div className="space-y-2.5">
                {list.map((item) => {
                  const open = expandedNotebookId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedNotebookId(open ? null : item.id)
                          }
                          className="text-left min-w-0 flex-1"
                        >
                          <div className="text-sm font-bold font-mono text-[#F5F7F7]">
                            {item.question.prompt}
                          </div>
                          <div className="text-[11px] text-[#929B9B] flex items-center gap-2 mt-0.5 capitalize">
                            <span>{item.question.topic.replace('_', ' ')}</span>
                            <span>·</span>
                            <span className="text-[#00D68F] font-mono">
                              Ans: {item.question.displayAnswer}
                            </span>
                            {notebookTab === 'wrong' && item.userLastAnswer && (
                              <>
                                <span>·</span>
                                <span className="text-red-400">
                                  Last: {item.userLastAnswer}
                                </span>
                              </>
                            )}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (notebookTab === 'wrong') {
                              updateStore({
                                ...store,
                                wrongNotebook: store.wrongNotebook.filter(
                                  (x) => x.id !== item.id
                                ),
                              });
                            } else {
                              updateStore({
                                ...store,
                                bookmarks: store.bookmarks.filter(
                                  (x) => x.id !== item.id
                                ),
                              });
                            }
                          }}
                          className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#929B9B] hover:text-red-400"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      {open && (
                        <div className="pt-2 border-t border-white/[0.06] text-[11px] font-mono text-[#929B9B] space-y-0.5">
                          {item.question.solutionSteps.map((st, idx) => (
                            <div key={idx}>
                              {idx + 1}. {st}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* ANALYTICS TAB (100% real recorded data) */}
      {tab === 'analytics' && (
        <div className="space-y-4">
          {/* KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5">
              <div className="text-[11px] text-[#929B9B]">Questions</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                {totals.attempted}
              </div>
            </div>
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5">
              <div className="text-[11px] text-[#929B9B]">Correct</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#00D68F]">
                {totals.correct}
              </div>
            </div>
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5">
              <div className="text-[11px] text-[#929B9B]">Wrong</div>
              <div className="text-xl font-bold font-mono tabular-nums text-red-400">
                {totals.wrong}
              </div>
            </div>
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5">
              <div className="text-[11px] text-[#929B9B]">Accuracy</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#438BFF]">
                {totals.accuracy}%
              </div>
            </div>
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5 col-span-2 sm:col-span-1">
              <div className="text-[11px] text-[#929B9B]">Avg Time/Q</div>
              <div className="text-xl font-bold font-mono tabular-nums text-amber-300">
                {totals.avgSec}s
              </div>
            </div>
          </div>

          {/* Personal Bests */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[#F5F7F7] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              Personal Bests
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3">
                <div className="text-[#929B9B]">Fastest Avg</div>
                <div className="text-base font-bold font-mono text-[#00D68F] mt-0.5">
                  {store.personalBests.fastestAvgMs !== null
                    ? `${(store.personalBests.fastestAvgMs / 1000).toFixed(1)}s`
                    : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3">
                <div className="text-[#929B9B]">Best Accuracy</div>
                <div className="text-base font-bold font-mono text-[#438BFF] mt-0.5">
                  {store.personalBests.highestAccuracy !== null
                    ? `${store.personalBests.highestAccuracy}%`
                    : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3">
                <div className="text-[#929B9B]">Best Answer Streak</div>
                <div className="text-base font-bold font-mono text-amber-300 mt-0.5">
                  {store.personalBests.longestStreak}
                </div>
              </div>
              <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3">
                <div className="text-[#929B9B]">Best Day Streak</div>
                <div className="text-base font-bold font-mono text-cyan-400 mt-0.5">
                  {streakInfo.bestStreak}d
                </div>
              </div>
            </div>
          </div>

          {/* Real Speed & Accuracy Trend (Last 12 Drills) */}
          {store.sessions.length >= 2 && (() => {
            const recent = [...store.sessions.slice(0, 12)].reverse();
            const first = recent[0];
            const latest = recent[recent.length - 1];
            const accDelta = latest.accuracy - first.accuracy;
            const speedDeltaSec = +((first.avgTimeMs - latest.avgTimeMs) / 1000).toFixed(1);
            return (
              <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#F5F7F7] flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#438BFF]" />
                    Accuracy &amp; Speed Trend (Last {recent.length} Drills)
                  </h2>
                  <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
                    <span className={accDelta >= 0 ? 'text-[#00D68F]' : 'text-red-400'}>
                      Acc {accDelta >= 0 ? `+${accDelta}%` : `${accDelta}%`}
                    </span>
                    <span className={speedDeltaSec >= 0 ? 'text-[#00D68F]' : 'text-amber-300'}>
                      {speedDeltaSec >= 0 ? `${speedDeltaSec}s faster` : `${Math.abs(speedDeltaSec)}s slower`}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5 items-end h-28 pt-2">
                  {recent.map((sess, idx) => (
                    <div key={sess.id} className="flex flex-col items-center gap-1 h-full justify-end min-w-0">
                      <span className="text-[9px] font-mono tabular-nums text-[#929B9B]">
                        {sess.accuracy}%
                      </span>
                      <div className="w-full max-w-[26px] flex-1 rounded-md bg-[#0D1012] border border-white/[0.05] overflow-hidden flex items-end">
                        <div
                          className={`w-full rounded-t-sm transition-all ${
                            sess.accuracy >= 80
                              ? 'bg-[#00D68F]'
                              : sess.accuracy >= 60
                              ? 'bg-amber-400'
                              : 'bg-red-400'
                          }`}
                          style={{ height: `${Math.max(8, sess.accuracy)}%` }}
                          title={`${sess.label}: ${sess.accuracy}% · ${(sess.avgTimeMs / 1000).toFixed(1)}s/Q`}
                        />
                      </div>
                      <span className="text-[9px] font-mono text-[#929B9B]/80">
                        #{idx + 1}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Pro Exam Target Pace & Weakness Radar (100% Real Data) */}
          {(() => {
            const activeExam =
              EXAM_PACE_TARGETS.find((e) => e.id === targetPaceId) ??
              EXAM_PACE_TARGETS[0];
            const ranked = CALC_TOPICS.map((t) => {
              const s = store.topicStats[t.id];
              if (!s || s.attempted === 0) return null;
              const avgSec = s.totalTimeMs / s.attempted / 1000;
              const acc = Math.round((s.correct / s.attempted) * 100);
              const paceRatio = avgSec / activeExam.targetSec;
              const riskScore =
                (100 - acc) * 0.65 + Math.max(0, paceRatio - 0.85) * 45;
              return { topic: t, attempted: s.attempted, avgSec, acc, riskScore };
            })
              .filter((x): x is NonNullable<typeof x> => Boolean(x))
              .sort((a, b) => b.riskScore - a.riskScore)
              .slice(0, 4);

            return (
              <div className="rounded-2xl bg-[#121719] border border-amber-400/30 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[#F5F7F7] flex items-center gap-2 flex-wrap">
                      <Target className="w-4 h-4 text-amber-400" />
                      <span>Target Pace &amp; Weakness Radar</span>
                      {FOCUS_PRO_ACCESS.isProUnlocked && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-400 border border-amber-400/30">
                          <Crown className="w-2.5 h-2.5" />
                          Pro
                        </span>
                      )}
                    </h2>
                    <p className="text-[11px] text-[#929B9B]">
                      Target benchmark: {activeExam.targetSec}s / question
                    </p>
                  </div>
                  <div className="inline-flex items-center p-0.5 rounded-xl bg-[#0D1012] border border-white/[0.08]">
                    {EXAM_PACE_TARGETS.map((exam) => (
                      <button
                        key={exam.id}
                        type="button"
                        onClick={() => setTargetPaceId(exam.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                          targetPaceId === exam.id
                            ? 'bg-amber-400 text-[#050607]'
                            : 'text-[#929B9B] hover:text-[#F5F7F7]'
                        }`}
                      >
                        {exam.label}
                      </button>
                    ))}
                  </div>
                </div>

                {ranked.length === 0 ? (
                  <p className="text-xs text-[#929B9B] py-2">
                    Complete any practice drill to unlock your live speed vs {activeExam.label} benchmark.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {ranked.map(({ topic: tMeta, avgSec, acc }) => {
                      const onPace = avgSec <= activeExam.targetSec && acc >= 80;
                      const close = avgSec <= activeExam.targetSec * 1.35 && acc >= 65;
                      const fillPct = Math.min(
                        100,
                        Math.round((activeExam.targetSec / Math.max(0.5, avgSec)) * 100)
                      );
                      return (
                        <div
                          key={tMeta.id}
                          className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#F5F7F7] truncate">
                                {tMeta.label}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-[#929B9B]">
                                {avgSec.toFixed(1)}s/Q · {acc}% ·{' '}
                                <span
                                  className={
                                    onPace
                                      ? 'text-[#00D68F]'
                                      : close
                                      ? 'text-amber-300'
                                      : 'text-red-400'
                                  }
                                >
                                  {onPace
                                    ? 'On Pace'
                                    : close
                                    ? 'Close'
                                    : 'Needs Speed'}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                launchSession({
                                  mode: 'speed',
                                  difficulty,
                                  topic: tMeta.id,
                                  questionCount: 15,
                                  totalTimerSeconds: 0,
                                  perQuestionSeconds: activeExam.targetSec,
                                  autoNext: true,
                                  sessionLabel: `${activeExam.label} Pace: ${tMeta.shortLabel}`,
                                })
                              }
                              className="min-h-[40px] sm:min-h-[30px] px-2.5 rounded-lg bg-[#00D68F]/15 border border-[#00D68F]/35 text-[11px] font-semibold text-[#00D68F] shrink-0"
                            >
                              Drill
                            </button>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#121719] overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                onPace
                                  ? 'bg-[#00D68F]'
                                  : close
                                  ? 'bg-amber-400'
                                  : 'bg-red-400'
                              }`}
                              style={{ width: `${Math.max(10, fillPct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Topic-wise Breakdown */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F5F7F7]">
                Topic Performance
              </h2>
              {(() => {
                const attempted = CALC_TOPICS.map((t) => store.topicStats[t.id]).filter(
                  (s) => s && s.attempted > 0
                );
                if (attempted.length === 0) return null;
                const weakest = attempted.sort(
                  (a, b) => a.correct / a.attempted - b.correct / b.attempted
                )[0];
                const weakestMeta = CALC_TOPICS.find((t) => t.id === weakest.topic);
                if (!weakestMeta) return null;
                return (
                  <button
                    type="button"
                    onClick={() =>
                      launchSession({
                        mode: 'topic',
                        difficulty,
                        topic: weakest.topic,
                        questionCount: 15,
                        totalTimerSeconds: 0,
                        perQuestionSeconds: 0,
                        autoNext: true,
                        sessionLabel: `Weak Focus: ${weakestMeta.label}`,
                      })
                    }
                    className="min-h-[40px] sm:min-h-[34px] px-3 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/40 text-[#00D68F] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Target className="w-3.5 h-3.5" />
                    Practice Weakest: {weakestMeta.shortLabel}
                  </button>
                );
              })()}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CALC_TOPICS.map((t) => {
                const s = store.topicStats[t.id];
                const acc = s && s.attempted > 0 ? Math.round((s.correct / s.attempted) * 100) : 0;
                const avg =
                  s && s.attempted > 0 ? (s.totalTimeMs / s.attempted / 1000).toFixed(1) : '—';
                return (
                  <div
                    key={t.id}
                    className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#F5F7F7]">{t.label}</span>
                      <span className="font-mono tabular-nums text-[#929B9B]">
                        {s?.attempted || 0}Q · {avg === '—' ? '—' : `${avg}s`} ·{' '}
                        <strong
                          className={
                            !s?.attempted
                              ? 'text-[#929B9B]'
                              : acc >= 80
                              ? 'text-[#00D68F]'
                              : acc >= 60
                              ? 'text-amber-300'
                              : 'text-red-400'
                          }
                        >
                          {s?.attempted ? `${acc}%` : '—'}
                        </strong>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#121719] overflow-hidden">
                      <div
                        className="h-full bg-[#00D68F] transition-all"
                        style={{ width: `${s?.attempted ? acc : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent History */}
          {store.sessions.length > 0 && (
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-2.5">
              <h2 className="text-sm font-semibold text-[#F5F7F7]">Recent Drills</h2>
              <div className="divide-y divide-white/[0.06]">
                {store.sessions.slice(0, 12).map((sess) => (
                  <div
                    key={sess.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#F5F7F7] truncate capitalize">
                        {sess.label}
                      </div>
                      <div className="text-[10px] text-[#929B9B]">
                        {new Date(sess.completedAt).toLocaleDateString(undefined, {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                      <span className="text-[#00D68F] font-bold">
                        {sess.correctCount}/{sess.totalQuestions}
                      </span>
                      <span className="text-[#438BFF]">{sess.accuracy}%</span>
                      <span className="text-[#929B9B]">
                        {(sess.avgTimeMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TRICKS TAB */}
      {tab === 'tricks' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {CALC_TRICKS.map((trick) => (
            <div
              key={trick.id}
              className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#F5F7F7]">{trick.title}</h3>
                  <span className="px-2 py-0.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[10px] text-[#00D68F] capitalize shrink-0">
                    {trick.topic.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-xs text-[#929B9B] leading-relaxed">{trick.rule}</p>
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3 space-y-1 text-xs font-mono">
                  <div className="text-[#438BFF] font-bold">{trick.exampleProblem}</div>
                  {trick.exampleSteps.map((s, idx) => (
                    <div key={idx} className="text-[#F5F7F7]/85 text-[11px]">
                      {idx + 1}. {s}
                    </div>
                  ))}
                  <div className="text-[#00D68F] font-bold pt-0.5">
                    Answer: {trick.exampleAnswer}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode('topic');
                  setTopic(trick.topic);
                  setQuestionCount(15);
                  launchSession({
                    mode: 'topic',
                    difficulty,
                    topic: trick.topic,
                    questionCount: 15,
                    totalTimerSeconds: 0,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    sessionLabel: `Trick Drill: ${trick.title}`,
                  });
                }}
                className="min-h-[40px] rounded-xl bg-[#00D68F]/15 hover:bg-[#00D68F] text-[#00D68F] hover:text-black border border-[#00D68F]/35 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                Practice {CALC_TOPICS.find((t) => t.id === trick.topic)?.label}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
