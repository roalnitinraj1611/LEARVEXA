import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Clock,
  Delete,
  Lightbulb,
  RotateCcw,
  SkipForward,
  Trophy,
  X,
} from 'lucide-react';
import {
  CALC_TOPICS,
  CalcQuestion,
  CalcQuestionAttempt,
  CalcSessionConfig,
  CalcSessionRecord,
  CalcSpeedStoreState,
} from './calcSpeedTypes';
import { getLocalDateStr, isQuestionBookmarked } from './calcSpeedStorage';
import {
  checkNumericAnswer,
  evaluateLiveInput,
  generateQuestionSet,
} from './questionGenerator';

interface CalcSpeedPracticeRunnerProps {
  config: CalcSessionConfig;
  storeState: CalcSpeedStoreState;
  onToggleBookmark: (q: CalcQuestion) => void;
  onSessionComplete: (session: CalcSessionRecord, attempts: CalcQuestionAttempt[]) => void;
  onExit: () => void;
  onRestart: (config: CalcSessionConfig) => void;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const CalcSpeedPracticeRunner: React.FC<CalcSpeedPracticeRunnerProps> = ({
  config,
  storeState,
  onToggleBookmark,
  onSessionComplete,
  onExit,
  onRestart,
}) => {
  const questions = useMemo(() => {
    if (config.customQuestions && config.customQuestions.length > 0) {
      return config.customQuestions;
    }
    const topicArg = config.mode === 'topic' ? config.topic : 'mixed';
    return generateQuestionSet(config.questionCount, config.difficulty, topicArg);
  }, [config]);

  const [index, setIndex] = useState(0);
  const [inputVal, setInputVal] = useState('');
  const [attempts, setAttempts] = useState<CalcQuestionAttempt[]>([]);
  const [solvedFlash, setSolvedFlash] = useState(false);
  const [wrongState, setWrongState] = useState<{ count: number; lastWrong: string } | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const [finished, setFinished] = useState(false);
  const [autoNext, setAutoNext] = useState(config.autoNext);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);

  // Accurate Date.now()-based timer & duplicate-submission guards
  const sessionStartMsRef = useRef<number>(Date.now());
  const questionStartMsRef = useRef<number>(Date.now());
  const settledGuardRef = useRef<Set<number>>(new Set());
  const wrongRecordedRef = useRef<Set<number>>(new Set());
  const completedGuardRef = useRef<boolean>(false);
  const autoNextTimerRef = useRef<number | null>(null);
  const clearWrongTimerRef = useRef<number | null>(null);

  const [elapsedSessionSec, setElapsedSessionSec] = useState(0);
  const [elapsedQuestionSec, setElapsedQuestionSec] = useState(0);

  const currentQuestion = questions[index] || null;
  const topicLabel = currentQuestion
    ? CALC_TOPICS.find((t) => t.id === currentQuestion.topic)?.label || currentQuestion.topic
    : '';

  const clearTimers = useCallback(() => {
    if (autoNextTimerRef.current) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
    if (clearWrongTimerRef.current) {
      window.clearTimeout(clearWrongTimerRef.current);
      clearWrongTimerRef.current = null;
    }
  }, []);

  const finalizeSession = useCallback(
    (finalAttempts: CalcQuestionAttempt[]) => {
      if (completedGuardRef.current) return;
      completedGuardRef.current = true;
      clearTimers();

      const totalTimeMs = Math.max(500, Date.now() - sessionStartMsRef.current);
      const isBlitzSprint = config.totalTimerSeconds === 60 && questions.length >= 60;
      const correctCount = finalAttempts.filter((a) => a.isCorrect).length;
      const wrongCount = finalAttempts.filter(
        (a) => !a.isCorrect && a.userAnswerRaw !== ''
      ).length;
      const totalQ = isBlitzSprint ? Math.max(1, finalAttempts.length) : questions.length;
      const skippedCount = isBlitzSprint
        ? finalAttempts.filter((a) => !a.isCorrect && a.userAnswerRaw === '').length
        : Math.max(0, questions.length - finalAttempts.length) +
          finalAttempts.filter((a) => !a.isCorrect && a.userAnswerRaw === '').length;
      const accuracy =
        isBlitzSprint && finalAttempts.length === 0
          ? 0
          : totalQ > 0
          ? Math.round((correctCount / totalQ) * 100)
          : 0;
      const avgTimeMs =
        finalAttempts.length > 0
          ? Math.round(
              finalAttempts.reduce((acc, a) => acc + a.timeTakenMs, 0) /
                finalAttempts.length
            )
          : 0;

      let run = 0;
      let localBest = 0;
      for (const a of finalAttempts) {
        if (a.isCorrect) {
          run++;
          if (run > localBest) localBest = run;
        } else {
          run = 0;
        }
      }

      const record: CalcSessionRecord = {
        id: `cs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        mode: config.mode,
        label: config.sessionLabel || `${config.mode.toUpperCase()} · ${config.difficulty}`,
        difficulty: config.difficulty,
        topic: config.mode === 'topic' ? config.topic : 'mixed',
        totalQuestions: totalQ,
        correctCount,
        wrongCount,
        skippedCount,
        accuracy,
        totalTimeMs,
        avgTimeMs,
        bestStreakInSession: localBest,
        completedAt: new Date().toISOString(),
        dateStr: getLocalDateStr(),
      };

      setFinished(true);
      onSessionComplete(record, finalAttempts);
    },
    [clearTimers, config, onSessionComplete, questions.length]
  );

  const advanceQuestion = useCallback(
    (nextAttemptsSnapshot: CalcQuestionAttempt[]) => {
      clearTimers();
      if (index + 1 >= questions.length) {
        finalizeSession(nextAttemptsSnapshot);
        return;
      }
      setIndex((i) => i + 1);
      setInputVal('');
      setSolvedFlash(false);
      setWrongState(null);
      setShowSolution(false);
      questionStartMsRef.current = Date.now();
      setElapsedQuestionSec(0);
    },
    [clearTimers, index, questions.length, finalizeSession]
  );

  const recordCorrectAndAdvance = useCallback(
    (raw: string, parsed: number | null) => {
      if (finished || !currentQuestion) return;
      if (settledGuardRef.current.has(index)) return;
      settledGuardRef.current.add(index);
      clearTimers();

      const timeTakenMs = Math.max(100, Date.now() - questionStartMsRef.current);
      const hadWrongBefore = wrongRecordedRef.current.has(index);

      // Keep the honest first wrong attempt in stats/notebook if user retried
      let nextAttempts = attempts;
      if (!hadWrongBefore) {
        const att: CalcQuestionAttempt = {
          question: currentQuestion,
          userAnswerRaw: raw,
          userAnswerNum: parsed,
          isCorrect: true,
          timeTakenMs,
          answeredAt: new Date().toISOString(),
        };
        nextAttempts = [...attempts, att];
        setAttempts(nextAttempts);
        setStreak((s) => {
          const ns = s + 1;
          setBestStreak((b) => Math.max(b, ns));
          return ns;
        });
      }

      setWrongState(null);
      setSolvedFlash(true);

      if (autoNext) {
        autoNextTimerRef.current = window.setTimeout(() => {
          advanceQuestion(nextAttempts);
        }, 320);
      }
    },
    [finished, currentQuestion, index, clearTimers, attempts, autoNext, advanceQuestion]
  );

  const registerWrongAndStay = useCallback(
    (raw: string, parsed: number | null, autoClearDelay = true) => {
      if (finished || !currentQuestion) return;
      if (settledGuardRef.current.has(index)) return;

      const timeTakenMs = Math.max(100, Date.now() - questionStartMsRef.current);
      if (!wrongRecordedRef.current.has(index)) {
        wrongRecordedRef.current.add(index);
        const att: CalcQuestionAttempt = {
          question: currentQuestion,
          userAnswerRaw: raw,
          userAnswerNum: parsed,
          isCorrect: false,
          timeTakenMs,
          answeredAt: new Date().toISOString(),
        };
        setAttempts((prev) => [...prev, att]);
      }

      setStreak(0);
      setWrongState((prev) => ({
        count: (prev?.count || 0) + 1,
        lastWrong: raw,
      }));

      if (clearWrongTimerRef.current) {
        window.clearTimeout(clearWrongTimerRef.current);
      }
      if (autoClearDelay) {
        clearWrongTimerRef.current = window.setTimeout(() => {
          setInputVal('');
        }, 300);
      }
    },
    [finished, currentQuestion, index]
  );

  const skipQuestion = useCallback(() => {
    if (finished || !currentQuestion) return;
    if (settledGuardRef.current.has(index)) return;
    settledGuardRef.current.add(index);
    clearTimers();

    const timeTakenMs = Math.max(100, Date.now() - questionStartMsRef.current);
    let nextAttempts = attempts;
    if (!wrongRecordedRef.current.has(index)) {
      const att: CalcQuestionAttempt = {
        question: currentQuestion,
        userAnswerRaw: '',
        userAnswerNum: null,
        isCorrect: false,
        timeTakenMs,
        answeredAt: new Date().toISOString(),
      };
      nextAttempts = [...attempts, att];
      setAttempts(nextAttempts);
    }
    setStreak(0);
    advanceQuestion(nextAttempts);
  }, [finished, currentQuestion, index, clearTimers, attempts, advanceQuestion]);

  const submitAnswer = useCallback(
    (rawOverride?: string) => {
      if (finished || !currentQuestion) return;
      if (settledGuardRef.current.has(index)) {
        if (solvedFlash) advanceQuestion(attempts);
        return;
      }

      const raw = rawOverride !== undefined ? rawOverride : inputVal.trim();
      if (raw === '') {
        skipQuestion();
        return;
      }
      const { parsed, isCorrect } = checkNumericAnswer(raw, currentQuestion);
      if (isCorrect) {
        recordCorrectAndAdvance(raw, parsed);
      } else {
        registerWrongAndStay(raw, parsed, true);
      }
    },
    [
      finished,
      currentQuestion,
      index,
      solvedFlash,
      inputVal,
      attempts,
      advanceQuestion,
      skipQuestion,
      recordCorrectAndAdvance,
      registerWrongAndStay,
    ]
  );

  const applyInputUpdate = useCallback(
    (nextVal: string) => {
      if (finished || !currentQuestion || settledGuardRef.current.has(index)) return;
      // If user starts typing a new digit during the wrong auto-clear window, cancel clear
      if (clearWrongTimerRef.current) {
        window.clearTimeout(clearWrongTimerRef.current);
        clearWrongTimerRef.current = null;
      }
      setInputVal(nextVal);
      if (!autoNext) return;

      const status = evaluateLiveInput(nextVal, currentQuestion);
      if (status === 'correct') {
        const { parsed } = checkNumericAnswer(nextVal, currentQuestion);
        recordCorrectAndAdvance(nextVal.trim(), parsed);
      } else if (status === 'wrong') {
        const { parsed } = checkNumericAnswer(nextVal, currentQuestion);
        registerWrongAndStay(nextVal.trim(), parsed, true);
      }
    },
    [
      finished,
      currentQuestion,
      index,
      autoNext,
      recordCorrectAndAdvance,
      registerWrongAndStay,
    ]
  );

  // Accurate Date.now() tick loop
  useEffect(() => {
    if (finished) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      const sessSec = (now - sessionStartMsRef.current) / 1000;
      const qSec = (now - questionStartMsRef.current) / 1000;
      setElapsedSessionSec(sessSec);
      setElapsedQuestionSec(qSec);

      if (config.totalTimerSeconds > 0 && sessSec >= config.totalTimerSeconds) {
        finalizeSession(attempts);
        return;
      }

      if (
        config.perQuestionSeconds > 0 &&
        !settledGuardRef.current.has(index) &&
        qSec >= config.perQuestionSeconds
      ) {
        skipQuestion();
      }
    }, 180);

    return () => window.clearInterval(id);
  }, [
    finished,
    config.totalTimerSeconds,
    config.perQuestionSeconds,
    attempts,
    index,
    finalizeSession,
    skipQuestion,
  ]);

  useEffect(() => clearTimers, [clearTimers]);

  // Desktop keyboard support
  useEffect(() => {
    if (finished) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (solvedFlash) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          advanceQuestion(attempts);
        }
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        if (inputVal.length < 10) applyInputUpdate(inputVal + e.key);
      } else if (e.key === '.' && !inputVal.includes('.')) {
        applyInputUpdate(inputVal === '' ? '0.' : inputVal + '.');
      } else if (e.key === '-' && inputVal === '') {
        applyInputUpdate('-');
      } else if (e.key === 'Backspace') {
        if (clearWrongTimerRef.current) {
          window.clearTimeout(clearWrongTimerRef.current);
          clearWrongTimerRef.current = null;
        }
        setInputVal((v) => v.slice(0, -1));
      } else if (e.key === 'Enter' && inputVal.trim() !== '') {
        e.preventDefault();
        submitAnswer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, solvedFlash, inputVal, attempts, applyInputUpdate, submitAnswer, advanceQuestion]);

  const handlePadPress = (key: string) => {
    if (solvedFlash) return;
    if (key === 'C') {
      if (clearWrongTimerRef.current) {
        window.clearTimeout(clearWrongTimerRef.current);
        clearWrongTimerRef.current = null;
      }
      setInputVal('');
    } else if (key === 'DEL') {
      if (clearWrongTimerRef.current) {
        window.clearTimeout(clearWrongTimerRef.current);
        clearWrongTimerRef.current = null;
      }
      setInputVal((v) => v.slice(0, -1));
    } else if (key === '.') {
      if (!inputVal.includes('.')) {
        applyInputUpdate(inputVal === '' ? '0.' : inputVal + '.');
      }
    } else if (key === '-') {
      const next = inputVal.startsWith('-') ? inputVal.slice(1) : '-' + inputVal;
      applyInputUpdate(next);
    } else if (inputVal.length < 10) {
      applyInputUpdate(inputVal + key);
    }
  };

  // ---------- Summary Screen ----------
  if (finished) {
    const isBlitzSprint = config.totalTimerSeconds === 60 && questions.length >= 60;
    const correctCount = attempts.filter((a) => a.isCorrect).length;
    const wrongAttempts = attempts.filter((a) => !a.isCorrect);
    const totalQ = isBlitzSprint ? attempts.length : questions.length;
    const acc = totalQ > 0 ? Math.round((correctCount / totalQ) * 100) : 0;
    const avgSec =
      attempts.length > 0
        ? (
            attempts.reduce((s, a) => s + a.timeTakenMs, 0) /
            attempts.length /
            1000
          ).toFixed(1)
        : '0.0';

    return (
      <div className="space-y-4 pb-8 max-w-2xl mx-auto">
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#00D68F]/15 border border-[#00D68F]/40 mx-auto flex items-center justify-center">
            <Trophy className="w-7 h-7 text-[#00D68F]" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-[#F5F7F7]">Session Complete</h2>
            <p className="text-xs text-[#929B9B] capitalize">
              {config.sessionLabel || `${config.mode} · ${config.difficulty}`}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3">
              <div className="text-[11px] text-[#929B9B]">Accuracy</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#00D68F]">
                {acc}%
              </div>
            </div>
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3">
              <div className="text-[11px] text-[#929B9B]">Score</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                {correctCount}/{totalQ}
              </div>
            </div>
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3">
              <div className="text-[11px] text-[#929B9B]">Avg Time</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#438BFF]">
                {avgSec}s
              </div>
            </div>
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3">
              <div className="text-[11px] text-[#929B9B]">Best Streak</div>
              <div className="text-xl font-bold font-mono tabular-nums text-amber-400">
                {bestStreak}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            {wrongAttempts.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onRestart({
                    ...config,
                    questionCount: wrongAttempts.length,
                    customQuestions: wrongAttempts.map((a) => a.question),
                    sessionLabel: 'Retry Mistakes',
                  })
                }
                className="min-h-[44px] px-4 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-bold text-amber-300 flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                Retry {wrongAttempts.length} Wrong
              </button>
            )}
            <button
              type="button"
              onClick={() => onRestart({ ...config, customQuestions: undefined })}
              className="min-h-[44px] px-5 rounded-xl bg-[#00D68F] text-black text-xs font-bold flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              New Drill
            </button>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-semibold text-[#F5F7F7]"
            >
              Back
            </button>
          </div>
        </div>

        {wrongAttempts.length > 0 && (
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#F5F7F7]">
              Review Mistakes ({wrongAttempts.length})
            </h3>
            <div className="space-y-2.5">
              {wrongAttempts.map((att, i) => (
                <div
                  key={`${att.question.id}_${i}`}
                  className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3 space-y-1.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#F5F7F7] font-mono">
                      {att.question.prompt}
                    </span>
                    <div className="flex items-center gap-2 font-mono">
                      <span className="text-red-400">
                        You: {att.userAnswerRaw || 'Skipped'}
                      </span>
                      <span className="text-[#00D68F] font-bold">
                        Ans: {att.question.displayAnswer}
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] text-[#929B9B] space-y-0.5 pl-2 border-l border-[#00D68F]/40">
                    {att.question.solutionSteps.map((st, idx) => (
                      <div key={idx}>{st}</div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!currentQuestion) return null;

  const bookmarked = isQuestionBookmarked(storeState, currentQuestion);
  const progressPct = Math.round(((index + (solvedFlash ? 1 : 0)) / questions.length) * 100);
  const sessionTimerRemaining =
    config.totalTimerSeconds > 0
      ? Math.max(0, config.totalTimerSeconds - elapsedSessionSec)
      : null;
  const questionTimerRemaining =
    config.perQuestionSeconds > 0
      ? Math.max(0, config.perQuestionSeconds - elapsedQuestionSec)
      : null;

  return (
    <div className="space-y-3.5 pb-8 max-w-xl mx-auto">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 bg-[#121719] border border-white/[0.08] rounded-2xl px-3 py-2">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
          aria-label="Exit practice"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
          <span className="text-[#F5F7F7] font-bold">
            {config.totalTimerSeconds === 60 && questions.length >= 60
              ? `Q${index + 1}`
              : `Q${index + 1}/${questions.length}`}
          </span>
          <span className="text-[#00D68F]">🔥 {streak}</span>
          {sessionTimerRemaining !== null ? (
            <span
              className={`flex items-center gap-1 font-bold ${
                sessionTimerRemaining <= 20 ? 'text-red-400' : 'text-[#438BFF]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {formatClock(sessionTimerRemaining)}
            </span>
          ) : questionTimerRemaining !== null ? (
            <span
              className={`flex items-center gap-1 font-bold ${
                questionTimerRemaining <= 4 ? 'text-red-400' : 'text-amber-400'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {Math.ceil(questionTimerRemaining)}s
            </span>
          ) : (
            <span className="text-[#929B9B] flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {formatClock(elapsedSessionSec)}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => finalizeSession(attempts)}
          className="min-h-[36px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-[11px] font-semibold text-[#F5F7F7]"
        >
          Finish
        </button>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 rounded-full bg-[#121719] overflow-hidden">
        <div
          className="h-full bg-[#00D68F] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Question Card */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            <span className="px-2.5 py-0.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[#00D68F]">
              {topicLabel}
            </span>
            <span className="capitalize text-[#929B9B]">{currentQuestion.difficulty}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAutoNext((v) => !v)}
              className={`min-h-[40px] sm:min-h-[32px] px-3 rounded-lg text-[11px] sm:text-[10px] font-semibold border active:scale-95 transition-transform ${
                autoNext
                  ? 'bg-[#00D68F]/15 border-[#00D68F]/40 text-[#00D68F]'
                  : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
              }`}
            >
              Auto-Next
            </button>
            <button
              type="button"
              onClick={() => onToggleBookmark(currentQuestion)}
              className="min-h-[40px] min-w-[40px] sm:min-h-[34px] sm:min-w-[34px] rounded-lg flex items-center justify-center hover:bg-white/[0.06] active:scale-95 transition-transform"
              aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark question'}
            >
              <BookmarkIcon bookmarked={bookmarked} />
            </button>
          </div>
        </div>

        {/* Expression */}
        <div className="py-5 text-center space-y-1.5">
          <div className="text-2xl sm:text-4xl font-bold font-mono tracking-tight text-[#F5F7F7] break-words">
            {currentQuestion.prompt}
          </div>
          {currentQuestion.hint && (
            <div className="text-[11px] text-[#929B9B]">{currentQuestion.hint}</div>
          )}
        </div>

        {/* Answer Display */}
        <div
          className={`min-h-[56px] rounded-2xl border-2 px-4 flex items-center justify-between gap-2 transition-colors ${
            solvedFlash
              ? 'bg-[#00D68F]/12 border-[#00D68F]'
              : wrongState
              ? 'bg-red-500/12 border-red-500'
              : 'bg-[#0D1012] border-white/[0.12]'
          }`}
        >
          <span className="text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
            {inputVal || '—'}
          </span>

          {solvedFlash ? (
            <span className="text-xs font-bold text-[#00D68F] flex items-center gap-1 shrink-0">
              <Check className="w-4 h-4" /> Correct
            </span>
          ) : wrongState ? (
            <span className="text-xs font-bold text-red-400 flex items-center gap-1 shrink-0">
              <X className="w-4 h-4" /> Try again
            </span>
          ) : null}
        </div>

        {/* Retry Controls after wrong attempt */}
        {wrongState && !solvedFlash && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-red-400/90 font-medium">
              Wrong ({wrongState.lastWrong}) — enter right answer or Skip
            </span>
            <button
              type="button"
              onClick={() => setShowSolution((s) => !s)}
              className="text-[#438BFF] font-semibold flex items-center gap-1 hover:underline"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              {showSolution ? 'Hide Solution' : 'Show Solution'}
            </button>
          </div>
        )}

        {/* Step-by-step Solution (only when toggled) */}
        {showSolution && (
          <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3 space-y-1 text-xs">
            <div className="font-semibold text-[#00D68F] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5" />
                Solution
              </span>
              <span className="font-mono">Ans: {currentQuestion.displayAnswer}</span>
            </div>
            {currentQuestion.solutionSteps.map((st, idx) => (
              <div key={idx} className="text-[#F5F7F7]/90 font-mono text-[11px]">
                {idx + 1}. {st}
              </div>
            ))}
          </div>
        )}

        {/* Manual Next button when Auto-Next is OFF and solved */}
        {solvedFlash && !autoNext && (
          <button
            type="button"
            onClick={() => advanceQuestion(attempts)}
            className="w-full min-h-[46px] rounded-xl bg-[#00D68F] text-sm font-bold text-black"
          >
            {index + 1 >= questions.length ? 'View Summary' : 'Next Question'}
          </button>
        )}
      </div>

      {/* Touch-friendly Numeric Keypad (stays visible on wrong answers!) */}
      {!solvedFlash && (
        <div className="grid grid-cols-4 gap-2">
          {['7', '8', '9', 'DEL', '4', '5', '6', 'C', '1', '2', '3', '-', '.', '0', 'SKIP', 'OK'].map(
            (k) => {
              if (k === 'OK') {
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={inputVal.trim() === ''}
                    onClick={() => submitAnswer()}
                    className="min-h-[54px] rounded-2xl bg-[#00D68F] hover:bg-[#00bf7f] text-sm font-bold text-black flex items-center justify-center active:scale-95 transition-transform disabled:opacity-35"
                    aria-label="Check answer"
                  >
                    <Check className="w-5 h-5" />
                  </button>
                );
              }
              if (k === 'SKIP') {
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={skipQuestion}
                    className="min-h-[54px] rounded-2xl bg-[#121719] border border-white/[0.08] text-xs font-semibold text-[#929B9B] hover:text-[#F5F7F7] flex items-center justify-center gap-1 active:scale-95 transition-transform"
                  >
                    <SkipForward className="w-4 h-4" />
                    Skip
                  </button>
                );
              }
              if (k === 'DEL') {
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => handlePadPress(k)}
                    className="min-h-[54px] rounded-2xl bg-[#121719] border border-white/[0.08] text-[#F5F7F7] flex items-center justify-center active:scale-95 transition-transform"
                    aria-label="Backspace"
                  >
                    <Delete className="w-5 h-5" />
                  </button>
                );
              }
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => handlePadPress(k)}
                  className="min-h-[54px] rounded-2xl bg-[#121719] hover:bg-[#171D20] border border-white/[0.08] text-lg font-bold font-mono text-[#F5F7F7] flex items-center justify-center active:scale-95 transition-transform"
                >
                  {k}
                </button>
              );
            }
          )}
        </div>
      )}
    </div>
  );
};

const BookmarkIcon: React.FC<{ bookmarked: boolean }> = ({ bookmarked }) => (
  <Bookmark
    className={`w-4 h-4 ${
      bookmarked ? 'text-amber-300 fill-amber-300' : 'text-[#929B9B]'
    }`}
  />
);
