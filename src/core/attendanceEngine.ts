import {
  AttendanceSettings,
  AttendanceStatus,
  DayOfWeek,
  DurationCategory,
  LibraryAttendanceRecord,
} from './types';
import { getTodayDateStr } from './storage';

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(
    secs
  ).padStart(2, '0')}`;
}

export function formatDurationShort(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatClockTime(timestampMs: number | null): string {
  if (!timestampMs) return '—';
  return new Date(timestampMs).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function getDurationThresholdsSeconds(settings?: AttendanceSettings): {
  halfDaySec: number;
  fullDaySec: number;
  extendedSec: number;
} {
  const halfMins = settings?.durationHalfDayMinMinutes ?? 300; // 5h
  const fullMins = settings?.durationFullDayMinMinutes ?? 480; // 8h
  const halfDaySec = Math.max(60, halfMins * 60);
  const fullDaySec = Math.max(halfDaySec + 60, fullMins * 60);
  return {
    halfDaySec,
    fullDaySec,
    extendedSec: fullDaySec,
  };
}

/**
 * Duration Category rules (independent of Attendance PRESENT status):
 *   0 to < 5h  -> Time Pass
 *   5h to < 8h -> Half Day
 *   >= 8h      -> Full Day
 */
export function classifyDurationCategory(
  durationSeconds: number,
  settings?: AttendanceSettings
): DurationCategory {
  const safe = Math.max(0, durationSeconds);
  const { halfDaySec, fullDaySec } = getDurationThresholdsSeconds(settings);
  if (safe >= fullDaySec) return 'FULL_DAY';
  if (safe >= halfDaySec) return 'HALF_DAY';
  return 'TIME_PASS';
}

export function getDurationCategoryLabel(
  category: DurationCategory,
  settings?: AttendanceSettings
): string {
  switch (category) {
    case 'TIME_PASS':
      return settings?.timePassLabel?.trim() || 'Time Pass';
    case 'HALF_DAY':
      return settings?.halfDayLabel?.trim() || 'Half Day';
    case 'FULL_DAY':
    case 'EXTENDED_STUDY':
      return settings?.fullDayLabel?.trim() || 'Full Day';
  }
}

export function getDurationCategoryShortTag(
  category: DurationCategory,
  settings?: AttendanceSettings
): string {
  const label = getDurationCategoryLabel(category, settings).trim();
  const words = label.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return label.slice(0, 2).toUpperCase() || 'OK';
}

export function getAttendanceDayStatus(
  record: LibraryAttendanceRecord | null
): 'PRESENT' | 'NOT MARKED' {
  return record ? 'PRESENT' : 'NOT MARKED';
}

export function classifyAttendanceDuration(
  _durationSeconds: number,
  _settings?: AttendanceSettings
): AttendanceStatus {
  // Any marked attendance entry always remains PRESENT regardless of duration.
  return 'PRESENT';
}

export function getStatusLabel(status: AttendanceStatus | 'NOT_MARKED'): string {
  if (status === 'NOT_MARKED') return 'NOT MARKED';
  return 'PRESENT';
}

export function getDayOfWeekFromDateStr(dateStr: string): DayOfWeek {
  const d = new Date(`${dateStr}T12:00:00`);
  const map: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return map[d.getDay()];
}

export function isNonWorkingDay(
  dateStr: string,
  settings: AttendanceSettings
): boolean {
  const dow = getDayOfWeekFromDateStr(dateStr);
  return (
    settings.weeklyOffDays.includes(dow) ||
    settings.holidayDates.includes(dateStr)
  );
}

function addDays(dateStr: string, delta: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + delta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface StreakSpan {
  startDate: string;
  endDate: string;
  days: number;
}

export interface AttendanceMetrics {
  todayRecord: LibraryAttendanceRecord | null;
  todayStatus: 'PRESENT' | 'NOT MARKED';
  todayDurationSeconds: number;
  todayDurationCategory: DurationCategory | null;
  unclosedPastRecords: LibraryAttendanceRecord[];
  totalPresentDays: number;
  totalTimePassDays: number;
  totalHalfDays: number;
  totalFullDays: number;
  totalExtendedStudyDays: number;
  totalPresentTierDays: number;
  totalQualifyingPresentDays: number;
  totalAbsentDays: number;
  totalLibrarySeconds: number;
  overallAverageSeconds: number;
  weeklyAverageSeconds: number;
  monthlyAverageSeconds: number;
  currentStreak: number;
  longestStreak: number;
  streakHistory: StreakSpan[];
  streakBrokenYesterday: boolean;
}

export function getEffectiveRecordDurationSeconds(
  record: LibraryAttendanceRecord,
  todayStr: string,
  nowMs: number
): number {
  if (record.attendanceDate === todayStr && record.checkOutTimestamp === null) {
    return Math.max(0, Math.floor((nowMs - record.checkInTimestamp) / 1000));
  }
  return Math.max(0, record.durationSeconds || 0);
}

export function computeAttendanceMetrics(
  records: LibraryAttendanceRecord[],
  settings: AttendanceSettings,
  nowMs: number,
  todayOverride?: string
): AttendanceMetrics {
  const today = todayOverride || getTodayDateStr();
  const byDate = new Map<string, LibraryAttendanceRecord>();
  for (const r of records) {
    if (r && r.attendanceDate && !byDate.has(r.attendanceDate)) {
      byDate.set(r.attendanceDate, r);
    }
  }

  const uniqueRecords = Array.from(byDate.values());
  const todayRecord = byDate.get(today) || null;
  const todayStatus = getAttendanceDayStatus(todayRecord);
  const todayDurationSeconds = todayRecord
    ? getEffectiveRecordDurationSeconds(todayRecord, today, nowMs)
    : 0;
  const todayDurationCategory = todayRecord
    ? classifyDurationCategory(todayDurationSeconds, settings)
    : null;

  const unclosedPastRecords = uniqueRecords
    .filter((r) => r.attendanceDate < today && r.checkOutTimestamp === null)
    .sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate));

  const closedOrToday = uniqueRecords.map((r) => {
    const effSecs = getEffectiveRecordDurationSeconds(r, today, nowMs);
    return {
      ...r,
      durationSeconds: effSecs,
      durationCategory: classifyDurationCategory(effSecs, settings),
    };
  });

  const settledRecords = closedOrToday.filter(
    (r) => r.checkOutTimestamp !== null || r.attendanceDate < today
  );

  // Every marked day is PRESENT; duration categories classify library time separately
  const totalPresentDays = uniqueRecords.length;
  const totalTimePassDays = closedOrToday.filter(
    (r) => r.durationCategory === 'TIME_PASS'
  ).length;
  const totalHalfDays = closedOrToday.filter(
    (r) => r.durationCategory === 'HALF_DAY'
  ).length;
  const totalFullDays = closedOrToday.filter(
    (r) => r.durationCategory === 'FULL_DAY'
  ).length;
  const totalExtendedStudyDays = closedOrToday.filter(
    (r) => r.durationCategory === 'EXTENDED_STUDY'
  ).length;

  const totalLibrarySeconds = closedOrToday.reduce(
    (acc, r) => acc + (r.durationSeconds || 0),
    0
  );

  const overallAverageSeconds =
    settledRecords.length > 0
      ? Math.round(
          settledRecords.reduce((acc, r) => acc + r.durationSeconds, 0) /
            settledRecords.length
        )
      : 0;

  const sevenDaysAgo = addDays(today, -6);
  const thirtyDaysAgo = addDays(today, -29);

  const weeklyRecs = settledRecords.filter((r) => r.attendanceDate >= sevenDaysAgo);
  const monthlyRecs = settledRecords.filter((r) => r.attendanceDate >= thirtyDaysAgo);

  const weeklyAverageSeconds =
    weeklyRecs.length > 0
      ? Math.round(
          weeklyRecs.reduce((acc, r) => acc + r.durationSeconds, 0) / weeklyRecs.length
        )
      : 0;
  const monthlyAverageSeconds =
    monthlyRecs.length > 0
      ? Math.round(
          monthlyRecs.reduce((acc, r) => acc + r.durationSeconds, 0) / monthlyRecs.length
        )
      : 0;

  // Attendance PRESENT streak depends strictly on marking attendance (not hours spent)
  const isValidPresentDay = (dateStr: string): boolean => byDate.has(dateStr);

  const sortedDates = uniqueRecords
    .map((r) => r.attendanceDate)
    .sort((a, b) => a.localeCompare(b));

  const streakHistory: StreakSpan[] = [];
  let longestStreak = 0;

  if (sortedDates.length > 0) {
    let cursor = sortedDates[0];
    let activeSpanStart: string | null = null;
    let activeSpanEnd: string | null = null;
    let activeCount = 0;

    let spanGuard = 0;
    while (cursor <= today && spanGuard < 3650) {
      spanGuard++;
      if (isValidPresentDay(cursor)) {
        if (!activeSpanStart) activeSpanStart = cursor;
        activeSpanEnd = cursor;
        activeCount++;
      } else if (isNonWorkingDay(cursor, settings)) {
        // Weekly off / holiday bridges active streak
      } else if (cursor !== today) {
        if (activeSpanStart && activeSpanEnd && activeCount > 0) {
          streakHistory.push({
            startDate: activeSpanStart,
            endDate: activeSpanEnd,
            days: activeCount,
          });
          if (activeCount > longestStreak) longestStreak = activeCount;
        }
        activeSpanStart = null;
        activeSpanEnd = null;
        activeCount = 0;
      }
      cursor = addDays(cursor, 1);
    }

    if (activeSpanStart && activeSpanEnd && activeCount > 0) {
      streakHistory.push({
        startDate: activeSpanStart,
        endDate: activeSpanEnd,
        days: activeCount,
      });
      if (activeCount > longestStreak) longestStreak = activeCount;
    }
  }

  let currentStreak = 0;
  let walk = today;
  if (!isValidPresentDay(today)) {
    walk = addDays(today, -1);
  }
  let guard = 0;
  while (guard < 3650) {
    if (isValidPresentDay(walk)) {
      currentStreak++;
      walk = addDays(walk, -1);
    } else if (isNonWorkingDay(walk, settings)) {
      walk = addDays(walk, -1);
    } else {
      break;
    }
    guard++;
  }

  const yesterday = addDays(today, -1);
  const streakBrokenYesterday =
    settings.streakBreakAlertsEnabled &&
    sortedDates.length > 0 &&
    sortedDates[0] <= yesterday &&
    !isNonWorkingDay(yesterday, settings) &&
    !isValidPresentDay(yesterday) &&
    currentStreak === 0;

  return {
    todayRecord,
    todayStatus,
    todayDurationSeconds,
    todayDurationCategory,
    unclosedPastRecords,
    totalPresentDays,
    totalTimePassDays,
    totalHalfDays,
    totalFullDays,
    totalExtendedStudyDays,
    totalPresentTierDays: totalTimePassDays,
    totalQualifyingPresentDays: totalPresentDays,
    totalAbsentDays: 0,
    totalLibrarySeconds,
    overallAverageSeconds,
    weeklyAverageSeconds,
    monthlyAverageSeconds,
    currentStreak,
    longestStreak,
    streakHistory: [...streakHistory].reverse(),
    streakBrokenYesterday,
  };
}

export function exportAttendanceCsv(
  records: LibraryAttendanceRecord[],
  settings?: AttendanceSettings
): string {
  const header = [
    'attendanceId',
    'attendanceDate',
    'attendanceDay',
    'checkInIso',
    'checkOutIso',
    'durationSeconds',
    'durationFormatted',
    'attendanceStatus',
    'durationCategory',
    'missingCheckOut',
    'correctionNote',
  ].join(',');

  const rows = [...records]
    .sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate))
    .map((r) => {
      const checkInIso = new Date(r.checkInTimestamp).toISOString();
      const checkOutIso = r.checkOutTimestamp
        ? new Date(r.checkOutTimestamp).toISOString()
        : '';
      const day = r.attendanceDay || getDayOfWeekFromDateStr(r.attendanceDate);
      const category = getDurationCategoryLabel(
        classifyDurationCategory(r.durationSeconds, settings),
        settings
      );
      const note = (r.correctionNote || '').replace(/"/g, '""');
      return [
        r.attendanceId,
        r.attendanceDate,
        day,
        checkInIso,
        checkOutIso,
        r.durationSeconds,
        formatDurationSeconds(r.durationSeconds),
        'PRESENT',
        category,
        r.missingCheckOut ? 'true' : 'false',
        `"${note}"`,
      ].join(',');
    });

  return [header, ...rows].join('\n');
}
