import {
  CALC_LEVELS,
  CALC_TOPICS,
  CalcDifficulty,
  CalcQuestion,
  CalcQuestionAttempt,
  CalcSessionRecord,
  CalcSpeedStoreState,
  CalcTopicId,
  LevelStatsEntry,
  TopicStatsEntry,
} from './calcSpeedTypes';

const STORAGE_KEY = 'vyroniq_calc_speed_master_v1';

export function getLocalDateStr(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createEmptyTopicStats(): Record<CalcTopicId, TopicStatsEntry> {
  const map = {} as Record<CalcTopicId, TopicStatsEntry>;
  for (const t of CALC_TOPICS) {
    map[t.id] = { topic: t.id, attempted: 0, correct: 0, wrong: 0, totalTimeMs: 0 };
  }
  return map;
}

function createEmptyLevelStats(): Record<CalcDifficulty, LevelStatsEntry> {
  return {
    beginner: { attempted: 0, correct: 0 },
    intermediate: { attempted: 0, correct: 0 },
    advanced: { attempted: 0, correct: 0 },
    expert: { attempted: 0, correct: 0 },
  };
}

export function createInitialCalcSpeedState(): CalcSpeedStoreState {
  return {
    version: 1,
    dailyGoal: 50,
    sessions: [],
    topicStats: createEmptyTopicStats(),
    levelStats: createEmptyLevelStats(),
    wrongNotebook: [],
    bookmarks: [],
    personalBests: {
      fastestAvgMs: null,
      highestAccuracy: null,
      longestStreak: 0,
      bestSessionScore: 0,
      bestModeAccuracy: {},
    },
    currentCorrectStreak: 0,
    activeDayDates: [],
    dailyQuestionCounts: {},
  };
}

export function loadCalcSpeedState(): CalcSpeedStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialCalcSpeedState();
    const parsed = JSON.parse(raw) as Partial<CalcSpeedStoreState>;
    const base = createInitialCalcSpeedState();
    return {
      ...base,
      ...parsed,
      topicStats: { ...base.topicStats, ...(parsed.topicStats || {}) },
      levelStats: { ...base.levelStats, ...(parsed.levelStats || {}) },
      personalBests: { ...base.personalBests, ...(parsed.personalBests || {}) },
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      wrongNotebook: Array.isArray(parsed.wrongNotebook) ? parsed.wrongNotebook : [],
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      activeDayDates: Array.isArray(parsed.activeDayDates) ? parsed.activeDayDates : [],
      dailyQuestionCounts: parsed.dailyQuestionCounts || {},
    };
  } catch {
    return createInitialCalcSpeedState();
  }
}

export function saveCalcSpeedState(state: CalcSpeedStoreState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to persist Calc Speed Master state:', err);
  }
}

export function computeLevelUnlockStatus(
  state: CalcSpeedStoreState,
  levelId: CalcDifficulty
): {
  unlocked: boolean;
  prevAttempted: number;
  prevRequired: number;
  prevAccuracy: number;
  accuracyRequired: number;
} {
  const meta = CALC_LEVELS.find((l) => l.id === levelId);
  if (!meta || !meta.unlockRequirement) {
    return {
      unlocked: true,
      prevAttempted: 0,
      prevRequired: 0,
      prevAccuracy: 100,
      accuracyRequired: 0,
    };
  }
  const req = meta.unlockRequirement;
  const prev = state.levelStats[req.prevLevel] || { attempted: 0, correct: 0 };
  const acc = prev.attempted > 0 ? Math.round((prev.correct / prev.attempted) * 100) : 0;
  return {
    unlocked: prev.attempted >= req.minQuestions && acc >= req.minAccuracy,
    prevAttempted: prev.attempted,
    prevRequired: req.minQuestions,
    prevAccuracy: acc,
    accuracyRequired: req.minAccuracy,
  };
}

export function computeDailyStreak(activeDates: string[]): {
  currentStreak: number;
  bestStreak: number;
} {
  if (activeDates.length === 0) return { currentStreak: 0, bestStreak: 0 };
  const uniqueSorted = Array.from(new Set(activeDates)).sort();

  const toDayNum = (str: string) => {
    const [y, m, d] = str.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  };

  let best = 1;
  let run = 1;
  for (let i = 1; i < uniqueSorted.length; i++) {
    if (toDayNum(uniqueSorted[i]) - toDayNum(uniqueSorted[i - 1]) === 1) {
      run++;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }

  const todayNum = toDayNum(getLocalDateStr());
  const lastNum = toDayNum(uniqueSorted[uniqueSorted.length - 1]);
  if (todayNum - lastNum > 1) {
    return { currentStreak: 0, bestStreak: best };
  }

  let current = 1;
  for (let i = uniqueSorted.length - 1; i > 0; i--) {
    if (toDayNum(uniqueSorted[i]) - toDayNum(uniqueSorted[i - 1]) === 1) {
      current++;
    } else {
      break;
    }
  }
  return { currentStreak: current, bestStreak: best };
}

export function recordCompletedSession(
  prev: CalcSpeedStoreState,
  session: CalcSessionRecord,
  attempts: CalcQuestionAttempt[]
): CalcSpeedStoreState {
  const today = session.dateStr || getLocalDateStr();
  const nextTopicStats: Record<CalcTopicId, TopicStatsEntry> = { ...prev.topicStats };
  const nextLevelStats: Record<CalcDifficulty, LevelStatsEntry> = { ...prev.levelStats };
  let nextWrong = [...prev.wrongNotebook];
  let runningStreak = prev.currentCorrectStreak;
  let bestStreakAll = prev.personalBests.longestStreak;

  for (const att of attempts) {
    const tId = att.question.topic;
    const prevT = nextTopicStats[tId] || {
      topic: tId,
      attempted: 0,
      correct: 0,
      wrong: 0,
      totalTimeMs: 0,
    };
    nextTopicStats[tId] = {
      ...prevT,
      attempted: prevT.attempted + 1,
      correct: prevT.correct + (att.isCorrect ? 1 : 0),
      wrong: prevT.wrong + (att.isCorrect ? 0 : 1),
      totalTimeMs: prevT.totalTimeMs + Math.max(0, att.timeTakenMs),
    };

    const lvId = att.question.difficulty;
    const prevL = nextLevelStats[lvId] || { attempted: 0, correct: 0 };
    nextLevelStats[lvId] = {
      attempted: prevL.attempted + 1,
      correct: prevL.correct + (att.isCorrect ? 1 : 0),
    };

    if (att.isCorrect) {
      runningStreak++;
      if (runningStreak > bestStreakAll) bestStreakAll = runningStreak;
    } else {
      runningStreak = 0;
      const existingIdx = nextWrong.findIndex(
        (w) => w.question.prompt === att.question.prompt && w.question.topic === tId
      );
      if (existingIdx !== -1) {
        nextWrong[existingIdx] = {
          ...nextWrong[existingIdx],
          userLastAnswer: att.userAnswerRaw || 'Skipped',
          wrongCount: nextWrong[existingIdx].wrongCount + 1,
          savedAt: att.answeredAt,
        };
      } else {
        nextWrong.unshift({
          id: `wn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          question: att.question,
          userLastAnswer: att.userAnswerRaw || 'Skipped',
          wrongCount: 1,
          savedAt: att.answeredAt,
        });
      }
    }
  }

  // Keep notebook lean (latest 150 wrong questions)
  if (nextWrong.length > 150) {
    nextWrong = nextWrong.slice(0, 150);
  }

  const nextBestModeAcc = { ...prev.personalBests.bestModeAccuracy };
  const curModeBest = nextBestModeAcc[session.mode];
  if (curModeBest === undefined || session.accuracy > curModeBest) {
    nextBestModeAcc[session.mode] = session.accuracy;
  }

  const answeredCount = session.correctCount + session.wrongCount;
  const fastestAvg =
    answeredCount >= 5 && session.avgTimeMs > 0
      ? prev.personalBests.fastestAvgMs === null
        ? session.avgTimeMs
        : Math.min(prev.personalBests.fastestAvgMs, session.avgTimeMs)
      : prev.personalBests.fastestAvgMs;

  const highestAcc =
    answeredCount >= 5
      ? prev.personalBests.highestAccuracy === null
        ? session.accuracy
        : Math.max(prev.personalBests.highestAccuracy, session.accuracy)
      : prev.personalBests.highestAccuracy;

  const nextDates = Array.from(new Set([...prev.activeDayDates, today])).sort();
  const nextDailyCounts = {
    ...prev.dailyQuestionCounts,
    [today]: (prev.dailyQuestionCounts[today] || 0) + attempts.length,
  };

  return {
    ...prev,
    sessions: [session, ...prev.sessions].slice(0, 120),
    topicStats: nextTopicStats,
    levelStats: nextLevelStats,
    wrongNotebook: nextWrong,
    personalBests: {
      fastestAvgMs: fastestAvg,
      highestAccuracy: highestAcc,
      longestStreak: Math.max(bestStreakAll, session.bestStreakInSession),
      bestSessionScore: Math.max(prev.personalBests.bestSessionScore, session.correctCount),
      bestModeAccuracy: nextBestModeAcc,
    },
    currentCorrectStreak: runningStreak,
    activeDayDates: nextDates,
    dailyQuestionCounts: nextDailyCounts,
  };
}

export function toggleBookmarkQuestion(
  prev: CalcSpeedStoreState,
  question: CalcQuestion
): CalcSpeedStoreState {
  const exists = prev.bookmarks.some(
    (b) => b.question.id === question.id || (b.question.prompt === question.prompt && b.question.topic === question.topic)
  );
  if (exists) {
    return {
      ...prev,
      bookmarks: prev.bookmarks.filter(
        (b) =>
          b.question.id !== question.id &&
          !(b.question.prompt === question.prompt && b.question.topic === question.topic)
      ),
    };
  }
  return {
    ...prev,
    bookmarks: [
      {
        id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        question,
        wrongCount: 0,
        savedAt: new Date().toISOString(),
      },
      ...prev.bookmarks,
    ].slice(0, 150),
  };
}

export function isQuestionBookmarked(
  state: CalcSpeedStoreState,
  question: CalcQuestion
): boolean {
  return state.bookmarks.some(
    (b) =>
      b.question.id === question.id ||
      (b.question.prompt === question.prompt && b.question.topic === question.topic)
  );
}
