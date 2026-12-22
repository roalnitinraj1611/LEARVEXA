export type CalcDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export type CalcTopicId =
  | 'addition'
  | 'subtraction'
  | 'multiplication'
  | 'division'
  | 'tables'
  | 'squares'
  | 'cubes'
  | 'square_roots'
  | 'percentage'
  | 'fraction'
  | 'decimal'
  | 'bodmas'
  | 'simplification'
  | 'ratio'
  | 'average'
  | 'approximation';

export type CalcPracticeMode =
  | 'topic'
  | 'quick'
  | 'mental'
  | 'speed'
  | 'accuracy'
  | 'mixed'
  | 'daily100'
  | 'exam';

export interface CalcLevelMeta {
  id: CalcDifficulty;
  label: string;
  shortLabel: string;
  badge: string;
  accent: string;
  unlockRequirement?: {
    prevLevel: CalcDifficulty;
    minQuestions: number;
    minAccuracy: number;
  };
}

export const CALC_LEVELS: CalcLevelMeta[] = [
  {
    id: 'beginner',
    label: 'Beginner',
    shortLabel: 'Easy',
    badge: 'Level 1',
    accent: '#00D68F',
  },
  {
    id: 'intermediate',
    label: 'Intermediate',
    shortLabel: 'Medium',
    badge: 'Level 2',
    accent: '#438BFF',
    unlockRequirement: {
      prevLevel: 'beginner',
      minQuestions: 20,
      minAccuracy: 70,
    },
  },
  {
    id: 'advanced',
    label: 'Advanced',
    shortLabel: 'Hard',
    badge: 'Level 3',
    accent: '#F59E0B',
    unlockRequirement: {
      prevLevel: 'intermediate',
      minQuestions: 30,
      minAccuracy: 75,
    },
  },
  {
    id: 'expert',
    label: 'Expert',
    shortLabel: 'Master',
    badge: 'Level 4',
    accent: '#A855F7',
    unlockRequirement: {
      prevLevel: 'advanced',
      minQuestions: 40,
      minAccuracy: 80,
    },
  },
];

export interface CalcTopicMeta {
  id: CalcTopicId;
  label: string;
  shortLabel: string;
  symbol: string;
}

export const CALC_TOPICS: CalcTopicMeta[] = [
  { id: 'addition', label: 'Addition', shortLabel: 'Add', symbol: '+' },
  { id: 'subtraction', label: 'Subtraction', shortLabel: 'Sub', symbol: '−' },
  { id: 'multiplication', label: 'Multiplication', shortLabel: 'Mul', symbol: '×' },
  { id: 'division', label: 'Division', shortLabel: 'Div', symbol: '÷' },
  { id: 'tables', label: 'Tables', shortLabel: 'Tables', symbol: 'T×' },
  { id: 'squares', label: 'Squares', shortLabel: 'Squares', symbol: 'x²' },
  { id: 'cubes', label: 'Cubes', shortLabel: 'Cubes', symbol: 'x³' },
  { id: 'square_roots', label: 'Square Roots', shortLabel: 'Roots', symbol: '√x' },
  { id: 'percentage', label: 'Percentage', shortLabel: '%', symbol: '%' },
  { id: 'fraction', label: 'Fraction', shortLabel: 'Frac', symbol: 'a/b' },
  { id: 'decimal', label: 'Decimal', shortLabel: 'Dec', symbol: '0.x' },
  { id: 'bodmas', label: 'BODMAS', shortLabel: 'BODMAS', symbol: '( )' },
  { id: 'simplification', label: 'Simplification', shortLabel: 'Simp', symbol: '≡' },
  { id: 'ratio', label: 'Ratio', shortLabel: 'Ratio', symbol: 'a:b' },
  { id: 'average', label: 'Average', shortLabel: 'Avg', symbol: 'x̄' },
  { id: 'approximation', label: 'Approximation', shortLabel: 'Approx', symbol: '≈' },
];

export interface CalcModeMeta {
  id: CalcPracticeMode;
  label: string;
  desc: string;
  defaultCount: number;
  defaultTimerSeconds: number; // 0 = no limit
  perQuestionSeconds?: number;
}

export const CALC_MODES: CalcModeMeta[] = [
  {
    id: 'topic',
    label: 'Topic-wise Practice',
    desc: 'Focus on one topic',
    defaultCount: 20,
    defaultTimerSeconds: 0,
  },
  {
    id: 'quick',
    label: 'Quick Calculation',
    desc: 'Fast 10Q warmup',
    defaultCount: 10,
    defaultTimerSeconds: 120,
  },
  {
    id: 'mental',
    label: 'Mental Maths',
    desc: 'Crisp no-paper drills',
    defaultCount: 20,
    defaultTimerSeconds: 180,
  },
  {
    id: 'speed',
    label: 'Speed Challenge',
    desc: 'Per-question timer',
    defaultCount: 20,
    defaultTimerSeconds: 0,
    perQuestionSeconds: 12,
  },
  {
    id: 'accuracy',
    label: 'Accuracy Challenge',
    desc: 'Zero-mistake focus',
    defaultCount: 20,
    defaultTimerSeconds: 0,
  },
  {
    id: 'mixed',
    label: 'Random Mixed',
    desc: 'All 16 topics shuffled',
    defaultCount: 30,
    defaultTimerSeconds: 300,
  },
  {
    id: 'daily100',
    label: 'Daily 100 Questions',
    desc: 'Complete 100Q today',
    defaultCount: 100,
    defaultTimerSeconds: 900,
  },
  {
    id: 'exam',
    label: 'Exam Simulation',
    desc: 'Strict timed test',
    defaultCount: 30,
    defaultTimerSeconds: 480,
  },
];

export interface CalcQuestion {
  id: string;
  topic: CalcTopicId;
  difficulty: CalcDifficulty;
  prompt: string;
  /** Optional hint badge (e.g. "Nearest integer", "Exact decimal") */
  hint?: string;
  /** Exact numeric answer */
  answer: number;
  /** Accepted absolute tolerance (0.01 for decimals, 1 or 0 for approx) */
  tolerance: number;
  /** Clean formatted answer string shown to user */
  displayAnswer: string;
  /** Detailed step-by-step solution */
  solutionSteps: string[];
}

export interface CalcQuestionAttempt {
  question: CalcQuestion;
  userAnswerRaw: string;
  userAnswerNum: number | null;
  isCorrect: boolean;
  timeTakenMs: number;
  answeredAt: string;
}

export interface CalcSessionConfig {
  mode: CalcPracticeMode;
  difficulty: CalcDifficulty;
  topic: CalcTopicId;
  questionCount: number;
  /** Total session limit in seconds (0 = unlimited) */
  totalTimerSeconds: number;
  /** Per-question limit in seconds (0 = unlimited) */
  perQuestionSeconds: number;
  autoNext: boolean;
  customQuestions?: CalcQuestion[];
  sessionLabel?: string;
}

export interface CalcSessionRecord {
  id: string;
  mode: CalcPracticeMode;
  label: string;
  difficulty: CalcDifficulty;
  topic: CalcTopicId | 'mixed';
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracy: number;
  totalTimeMs: number;
  avgTimeMs: number;
  bestStreakInSession: number;
  completedAt: string;
  dateStr: string; // YYYY-MM-DD local
}

export interface SavedNotebookItem {
  id: string;
  question: CalcQuestion;
  userLastAnswer?: string;
  wrongCount: number;
  savedAt: string;
}

export interface TopicStatsEntry {
  topic: CalcTopicId;
  attempted: number;
  correct: number;
  wrong: number;
  totalTimeMs: number;
}

export interface LevelStatsEntry {
  attempted: number;
  correct: number;
}

export interface CalcSpeedStoreState {
  version: number;
  dailyGoal: number;
  sessions: CalcSessionRecord[];
  topicStats: Record<CalcTopicId, TopicStatsEntry>;
  levelStats: Record<CalcDifficulty, LevelStatsEntry>;
  wrongNotebook: SavedNotebookItem[];
  bookmarks: SavedNotebookItem[];
  personalBests: {
    fastestAvgMs: number | null;
    highestAccuracy: number | null;
    longestStreak: number;
    bestSessionScore: number;
    bestModeAccuracy: Partial<Record<CalcPracticeMode, number>>;
  };
  currentCorrectStreak: number;
  activeDayDates: string[]; // sorted unique YYYY-MM-DD strings with >=1 completed session
  dailyQuestionCounts: Record<string, number>; // YYYY-MM-DD -> count
}
