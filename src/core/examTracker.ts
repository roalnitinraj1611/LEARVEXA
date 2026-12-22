import { ExamRecord, ExamStatus } from './types';

export const EXAM_STATUS_OPTIONS: ExamStatus[] = [
  'Preparation',
  'Applied',
  'Admit Card Out',
  'Scheduled',
  'Completed',
  'Missed',
  'Cancelled',
];

const HISTORY_STATUSES = new Set<ExamStatus>([
  'Completed',
  'Missed',
  'Cancelled',
]);

export function isExamHistoryStatus(status: ExamStatus): boolean {
  return HISTORY_STATUSES.has(status);
}

export function parseLocalDateOnly(dateStr: string): Date | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(y, m - 1, d);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return dt;
}

export interface ExamCountdownInfo {
  valid: boolean;
  daysRemaining: number;
  isToday: boolean;
  isExpired: boolean;
  eyebrow: string;
  countText: string;
  unitText: string;
  compactText: string;
  formattedDate: string;
  shortDate: string;
}

export function getExamCountdown(
  examDate: string,
  now: Date = new Date()
): ExamCountdownInfo {
  const target = parseLocalDateOnly(examDate);
  if (!target) {
    return {
      valid: false,
      daysRemaining: 0,
      isToday: false,
      isExpired: false,
      eyebrow: 'DATE NOT SET',
      countText: '—',
      unitText: '',
      compactText: 'Invalid date',
      formattedDate: examDate || 'Not set',
      shortDate: examDate || 'Not set',
    };
  }

  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const diffDays = Math.round(
    (target.getTime() - todayMidnight.getTime()) / 86_400_000
  );

  const formattedDate = target.toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const shortDate = target.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  if (diffDays < 0) {
    const daysAgo = Math.abs(diffDays);
    return {
      valid: true,
      daysRemaining: diffDays,
      isToday: false,
      isExpired: true,
      eyebrow: 'EXPIRED',
      countText: String(daysAgo),
      unitText: daysAgo === 1 ? 'DAY AGO' : 'DAYS AGO',
      compactText: daysAgo === 1 ? '1 day ago' : `${daysAgo} days ago`,
      formattedDate,
      shortDate,
    };
  }

  if (diffDays === 0) {
    return {
      valid: true,
      daysRemaining: 0,
      isToday: true,
      isExpired: false,
      eyebrow: 'EXAM DAY',
      countText: 'TODAY',
      unitText: '',
      compactText: 'TODAY',
      formattedDate,
      shortDate,
    };
  }

  const unitText = diffDays === 1 ? 'DAY' : 'DAYS';
  return {
    valid: true,
    daysRemaining: diffDays,
    isToday: false,
    isExpired: false,
    eyebrow: 'EXAM IN',
    countText: String(diffDays),
    unitText,
    compactText: `${diffDays} ${unitText}`,
    formattedDate,
    shortDate,
  };
}

export interface PartitionedExamItem {
  exam: ExamRecord;
  countdown: ExamCountdownInfo;
}

export function partitionExams(
  exams: ExamRecord[],
  now: Date = new Date()
): {
  upcoming: PartitionedExamItem[];
  history: PartitionedExamItem[];
} {
  const upcoming: PartitionedExamItem[] = [];
  const history: PartitionedExamItem[] = [];

  for (const exam of exams) {
    if (!exam || !exam.id) continue;
    const countdown = getExamCountdown(exam.examDate, now);
    const archived =
      !countdown.valid ||
      countdown.isExpired ||
      isExamHistoryStatus(exam.status);

    if (archived) {
      history.push({ exam, countdown });
    } else {
      upcoming.push({ exam, countdown });
    }
  }

  upcoming.sort((a, b) => {
    const dateDiff = a.exam.examDate.localeCompare(b.exam.examDate);
    if (dateDiff !== 0) return dateDiff;
    const timeDiff = (a.exam.examTime || '99:99').localeCompare(
      b.exam.examTime || '99:99'
    );
    if (timeDiff !== 0) return timeDiff;
    return a.exam.examName.localeCompare(b.exam.examName);
  });

  history.sort((a, b) => {
    const dateDiff = b.exam.examDate.localeCompare(a.exam.examDate);
    if (dateDiff !== 0) return dateDiff;
    return b.exam.updatedAt.localeCompare(a.exam.updatedAt);
  });

  return { upcoming, history };
}

function normalizeStatus(rawStatus: unknown): ExamStatus {
  if (
    typeof rawStatus === 'string' &&
    EXAM_STATUS_OPTIONS.includes(rawStatus as ExamStatus)
  ) {
    return rawStatus as ExamStatus;
  }
  const lower = String(rawStatus || '').toLowerCase();
  if (lower.includes('admit')) return 'Admit Card Out';
  if (lower.includes('apply') || lower.includes('applied')) return 'Applied';
  if (lower.includes('sched') || lower.includes('upcoming')) return 'Scheduled';
  if (lower.includes('comp') || lower.includes('appear') || lower.includes('pass'))
    return 'Completed';
  if (lower.includes('miss')) return 'Missed';
  if (lower.includes('cancel')) return 'Cancelled';
  return 'Scheduled';
}

/**
 * Preserves existing Exam Tracker records across any legacy field names
 * without creating synthetic or fake exam entries.
 */
export function normalizeLegacyExamRecords(
  raw: Record<string, unknown>
): ExamRecord[] {
  const candidates = Array.isArray(raw.exams)
    ? raw.exams
    : Array.isArray(raw.examRecords)
    ? raw.examRecords
    : Array.isArray(raw.examTracker)
    ? raw.examTracker
    : [];

  const result: ExamRecord[] = [];
  const seenIds = new Set<string>();

  for (const item of candidates) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const examName = String(
      rec.examName || rec.title || rec.name || ''
    ).trim();
    const examDate = String(
      rec.examDate || rec.date || ''
    ).trim();
    if (!examName && !examDate) continue;

    const id = String(
      rec.id || `exam_${result.length}_${examDate || 'undated'}`
    );
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const nowIso = new Date().toISOString();
    result.push({
      id,
      examName: examName || 'Untitled Exam',
      organization: String(
        rec.organization || rec.board || rec.conductingBody || ''
      ).trim(),
      postName: String(
        rec.postName || rec.post || rec.role || ''
      ).trim(),
      examDate,
      examTime: rec.examTime ? String(rec.examTime) : undefined,
      status: normalizeStatus(rec.status),
      applicationNumber: rec.applicationNumber
        ? String(rec.applicationNumber)
        : undefined,
      examCenter: rec.examCenter ? String(rec.examCenter) : undefined,
      notes: rec.notes ? String(rec.notes) : undefined,
      createdAt: String(rec.createdAt || nowIso),
      updatedAt: String(rec.updatedAt || nowIso),
    });
  }

  return result;
}
