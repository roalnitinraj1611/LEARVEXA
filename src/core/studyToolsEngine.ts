import {
  FlashcardConfidence,
  FlashcardItem,
  MockTestAttempt,
  OmrChoice,
  OmrSectionConfig,
  OmrSectionRange,
  OmrSectionSummary,
} from './types';

export type FlashcardRating = 'again' | 'hard' | 'good' | 'easy';

export function addDaysToIsoDate(baseDateYYYYMMDD: string, days: number): string {
  const [y, m, d] = baseDateYYYYMMDD.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function scheduleFlashcardReview(
  card: FlashcardItem,
  rating: FlashcardRating,
  todayDate = getTodayIsoDate()
): FlashcardItem {
  let daysUntilNext = 0;
  let confidence: FlashcardConfidence = card.confidence;

  if (rating === 'again') {
    daysUntilNext = 0;
    confidence = 'learning';
  } else if (rating === 'hard') {
    daysUntilNext = 1;
    confidence = 'learning';
  } else if (rating === 'good') {
    daysUntilNext = card.reviewCount >= 2 ? 4 : 3;
    confidence = card.reviewCount >= 1 ? 'mastered' : 'learning';
  } else {
    daysUntilNext = card.reviewCount >= 2 ? 10 : 7;
    confidence = 'mastered';
  }

  return {
    ...card,
    confidence,
    reviewCount: card.reviewCount + 1,
    nextReviewDate: addDaysToIsoDate(todayDate, daysUntilNext),
    lastReviewedAt: new Date().toISOString(),
  };
}

export function buildRevisionQueue(
  cards: FlashcardItem[],
  subjectFilter: string,
  todayDate = getTodayIsoDate(),
  limit = 15
): FlashcardItem[] {
  const filtered =
    subjectFilter === 'all'
      ? cards
      : cards.filter((c) => c.subjectId === subjectFilter);

  const due = filtered.filter((c) => c.nextReviewDate <= todayDate);
  const upcoming = filtered.filter((c) => c.nextReviewDate > todayDate);

  const rank = (c: FlashcardItem) =>
    c.confidence === 'new' ? 0 : c.confidence === 'learning' ? 1 : 2;

  due.sort(
    (a, b) =>
      rank(a) - rank(b) || a.nextReviewDate.localeCompare(b.nextReviewDate)
  );
  upcoming.sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));

  return [...due, ...upcoming].slice(0, limit);
}

export function buildOmrSectionRanges(
  totalQuestions: number,
  sections?: OmrSectionConfig[]
): OmrSectionRange[] {
  const totalQ = Math.max(1, Math.floor(totalQuestions));
  if (!sections || sections.length === 0) return [];

  const ranges: OmrSectionRange[] = [];
  let cursor = 1;
  for (let i = 0; i < sections.length && cursor <= totalQ; i++) {
    const sec = sections[i];
    const requested = Math.max(1, Math.floor(sec.questionCount || 0));
    const end = Math.min(totalQ, cursor + requested - 1);
    ranges.push({
      id: sec.id,
      name: sec.name.trim() || `Section ${i + 1}`,
      questionCount: end - cursor + 1,
      startQuestion: cursor,
      endQuestion: end,
    });
    cursor = end + 1;
  }

  if (cursor <= totalQ && ranges.length > 0) {
    ranges.push({
      id: 'sec_remaining',
      name: `Section ${ranges.length + 1}`,
      questionCount: totalQ - cursor + 1,
      startQuestion: cursor,
      endQuestion: totalQ,
    });
  }

  return ranges;
}

export function computeMockSectionSummaries(params: {
  totalQuestions: number;
  sections?: OmrSectionConfig[];
  answers: Record<number, OmrChoice>;
  marksPerCorrect: number;
  negativeMarksPerWrong: number;
  answerKey?: Record<number, OmrChoice>;
}): OmrSectionSummary[] {
  const ranges = buildOmrSectionRanges(params.totalQuestions, params.sections);
  if (ranges.length === 0) return [];

  const hasAnswerKey = Boolean(
    params.answerKey && Object.keys(params.answerKey).length > 0
  );
  const pos = Math.max(0, params.marksPerCorrect);
  const neg = Math.max(0, params.negativeMarksPerWrong);

  return ranges.map((range) => {
    let attemptedCount = 0;
    let correctCount = 0;
    let wrongCount = 0;

    for (let q = range.startQuestion; q <= range.endQuestion; q++) {
      const userAns = params.answers[q];
      if (!userAns) continue;
      attemptedCount++;
      if (hasAnswerKey && params.answerKey?.[q]) {
        if (userAns === params.answerKey[q]) correctCount++;
        else wrongCount++;
      }
    }

    const netScore = hasAnswerKey
      ? +(correctCount * pos - wrongCount * neg).toFixed(2)
      : null;

    return {
      id: range.id,
      name: range.name,
      startQuestion: range.startQuestion,
      endQuestion: range.endQuestion,
      questionCount: range.questionCount,
      attemptedCount,
      correctCount: hasAnswerKey ? correctCount : null,
      wrongCount: hasAnswerKey ? wrongCount : null,
      netScore,
    };
  });
}

export interface MockScoreSummary {
  totalQuestions: number;
  attemptedCount: number;
  unattemptedCount: number;
  correctCount: number;
  wrongCount: number;
  positiveMarks: number;
  negativePenalty: number;
  netScore: number;
  maxScore: number;
  accuracyPercent: number;
  sectionSummaries?: OmrSectionSummary[];
}

export function computeMockTestScore(params: {
  totalQuestions: number;
  answers: Record<number, OmrChoice>;
  marksPerCorrect: number;
  negativeMarksPerWrong: number;
  answerKey?: Record<number, OmrChoice>;
  manualCorrectCount?: number;
  sections?: OmrSectionConfig[];
}): MockScoreSummary {
  const totalQ = Math.max(1, Math.floor(params.totalQuestions));
  const pos = Math.max(0, params.marksPerCorrect);
  const neg = Math.max(0, params.negativeMarksPerWrong);

  const attemptedNums = Object.keys(params.answers)
    .map(Number)
    .filter((q) => q >= 1 && q <= totalQ && Boolean(params.answers[q]));

  const attemptedCount = attemptedNums.length;
  const unattemptedCount = Math.max(0, totalQ - attemptedCount);

  let correctCount = 0;
  let wrongCount = 0;

  if (params.answerKey && Object.keys(params.answerKey).length > 0) {
    for (const q of attemptedNums) {
      const expected = params.answerKey[q];
      if (!expected) continue;
      if (params.answers[q] === expected) correctCount++;
      else wrongCount++;
    }
  } else {
    const clampedCorrect = Math.max(
      0,
      Math.min(attemptedCount, Math.floor(params.manualCorrectCount ?? 0))
    );
    correctCount = clampedCorrect;
    wrongCount = Math.max(0, attemptedCount - clampedCorrect);
  }

  const positiveMarks = +(correctCount * pos).toFixed(2);
  const negativePenalty = +(wrongCount * neg).toFixed(2);
  const netScore = +(positiveMarks - negativePenalty).toFixed(2);
  const maxScore = +(totalQ * pos).toFixed(2);
  const evaluatedCount = correctCount + wrongCount;
  const accuracyPercent =
    evaluatedCount > 0 ? Math.round((correctCount / evaluatedCount) * 100) : 0;

  const sectionSummaries = computeMockSectionSummaries({
    totalQuestions: totalQ,
    sections: params.sections,
    answers: params.answers,
    marksPerCorrect: pos,
    negativeMarksPerWrong: neg,
    answerKey: params.answerKey,
  });

  return {
    totalQuestions: totalQ,
    attemptedCount,
    unattemptedCount,
    correctCount,
    wrongCount,
    positiveMarks,
    negativePenalty,
    netScore,
    maxScore,
    accuracyPercent,
    sectionSummaries:
      sectionSummaries.length > 0 ? sectionSummaries : undefined,
  };
}

export function buildMockAttemptRecord(params: {
  title: string;
  examName: string;
  durationMinutes: number;
  timeUsedSeconds: number;
  marksPerCorrect: number;
  negativeMarksPerWrong: number;
  answers: Record<number, OmrChoice>;
  flagged: number[];
  sections?: OmrSectionConfig[];
  strictBubbleLock?: boolean;
  summary: MockScoreSummary;
}): MockTestAttempt {
  return {
    id: `mock_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: params.title.trim() || 'Mock Practice Test',
    examName: params.examName.trim() || 'General Exam',
    totalQuestions: params.summary.totalQuestions,
    durationMinutes: params.durationMinutes,
    timeUsedSeconds: params.timeUsedSeconds,
    marksPerCorrect: params.marksPerCorrect,
    negativeMarksPerWrong: params.negativeMarksPerWrong,
    answers: { ...params.answers },
    flagged: [...params.flagged].sort((a, b) => a - b),
    sections:
      params.sections && params.sections.length > 0
        ? params.sections.map((s) => ({ ...s }))
        : undefined,
    sectionSummaries: params.summary.sectionSummaries,
    strictBubbleLock: Boolean(params.strictBubbleLock),
    correctCount: params.summary.correctCount,
    wrongCount: params.summary.wrongCount,
    unattemptedCount: params.summary.unattemptedCount,
    netScore: params.summary.netScore,
    maxScore: params.summary.maxScore,
    accuracyPercent: params.summary.accuracyPercent,
    createdAt: new Date().toISOString(),
  };
}
