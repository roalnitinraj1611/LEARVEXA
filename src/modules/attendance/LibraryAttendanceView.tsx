import React, { useEffect, useState } from 'react';
import {
  LogIn,
  LogOut,
  Flame,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  AlertTriangle,
  CheckCircle2,
  History,
  Settings as SettingsIcon,
} from 'lucide-react';
import {
  AppDatabaseState,
  DurationCategory,
  LibraryAttendanceRecord,
  NavSection,
} from '../../core/types';
import { getTodayDateStr } from '../../core/storage';
import {
  classifyDurationCategory,
  computeAttendanceMetrics,
  exportAttendanceCsv,
  formatClockTime,
  formatDurationSeconds,
  formatDurationShort,
  getDayOfWeekFromDateStr,
  getDurationCategoryLabel,
  getDurationCategoryShortTag,
  getDurationThresholdsSeconds,
  getEffectiveRecordDurationSeconds,
  isNonWorkingDay,
} from '../../core/attendanceEngine';

interface LibraryAttendanceViewProps {
  db: AppDatabaseState;
  onCheckIn: () => void;
  onCheckOut: () => void;
  onAuthorizeCorrection: (
    attendanceId: string,
    checkOutTimeHHMM: string | null,
    note: string
  ) => void;
  onNavigate: (section: NavSection) => void;
}

function getCategoryStyle(category: DurationCategory): {
  text: string;
  cell: string;
  bar: string;
  shortTag: string;
} {
  switch (category) {
    case 'FULL_DAY':
    case 'EXTENDED_STUDY':
      return {
        text: 'text-[#00D68F]',
        cell: 'bg-[#00D68F]/18 border-[#00D68F]/60 text-[#00D68F]',
        bar: 'bg-[#00D68F]',
        shortTag: 'FD',
      };
    case 'HALF_DAY':
      return {
        text: 'text-amber-400',
        cell: 'bg-amber-500/18 border-amber-500/60 text-amber-400',
        bar: 'bg-amber-400',
        shortTag: 'HD',
      };
    case 'TIME_PASS':
    default:
      return {
        text: 'text-cyan-400',
        cell: 'bg-cyan-500/15 border-cyan-500/50 text-cyan-400',
        bar: 'bg-cyan-400',
        shortTag: 'TP',
      };
  }
}

export const LibraryAttendanceView: React.FC<LibraryAttendanceViewProps> = ({
  db,
  onCheckIn,
  onCheckOut,
  onAuthorizeCorrection,
  onNavigate,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const today = getTodayDateStr();

  // Calendar Month State
  const nowDate = new Date();
  const [calYear, setCalYear] = useState(nowDate.getFullYear());
  const [calMonth, setCalMonth] = useState(nowDate.getMonth()); // 0-indexed
  const [selectedDate, setSelectedDate] = useState<string>(today);

  // Reports Window State
  const [reportScope, setReportScope] = useState<
    'daily' | 'weekly' | 'monthly' | 'yearly'
  >('monthly');

  // Missing Check-Out Correction Modal State
  const [correctingRecord, setCorrectingRecord] =
    useState<LibraryAttendanceRecord | null>(null);
  const [correctionTime, setCorrectionTime] = useState('18:00');
  const [correctionNote, setCorrectionNote] = useState('');

  // Live 1-second timestamp tick so elapsed counter always mirrors real clock timestamps
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const metrics = computeAttendanceMetrics(
    db.libraryAttendance,
    db.attendanceSettings,
    nowMs
  );

  const todayRec = metrics.todayRecord;
  const isCheckedInActive = todayRec !== null && todayRec.checkOutTimestamp === null;
  const isTodayClosed = todayRec !== null && todayRec.checkOutTimestamp !== null;
  const todayElapsedSeconds = metrics.todayDurationSeconds;
  const todayCategory = metrics.todayDurationCategory;

  const { halfDaySec, fullDaySec } = getDurationThresholdsSeconds(
    db.attendanceSettings
  );
  const timePassLabel = getDurationCategoryLabel('TIME_PASS', db.attendanceSettings);
  const halfDayLabel = getDurationCategoryLabel('HALF_DAY', db.attendanceSettings);
  const fullDayLabel = getDurationCategoryLabel('FULL_DAY', db.attendanceSettings);
  const tpTag = getDurationCategoryShortTag('TIME_PASS', db.attendanceSettings);
  const hdTag = getDurationCategoryShortTag('HALF_DAY', db.attendanceSettings);
  const fdTag = getDurationCategoryShortTag('FULL_DAY', db.attendanceSettings);
  const halfHrsLabel = Math.round((halfDaySec / 3600) * 10) / 10;
  const fullHrsLabel = Math.round((fullDaySec / 3600) * 10) / 10;
  const fullDayProgressPct = Math.min(
    100,
    Math.round((todayElapsedSeconds / Math.max(1, fullDaySec)) * 100)
  );
  const halfDayMarkerPct = Math.min(
    100,
    Math.round((halfDaySec / Math.max(1, fullDaySec)) * 100)
  );

  // Calendar grid generation
  const firstDayOfMonth = new Date(calYear, calMonth, 1);
  const startWeekday = (firstDayOfMonth.getDay() + 6) % 7; // Mon=0..Sun=6
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const monthLabel = firstDayOfMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const recordByDate = new Map<string, LibraryAttendanceRecord>();
  for (const r of db.libraryAttendance) {
    if (r && r.attendanceDate && !recordByDate.has(r.attendanceDate)) {
      recordByDate.set(r.attendanceDate, r);
    }
  }

  const selectedRecord = recordByDate.get(selectedDate) || null;
  const selectedIsNonWorking = isNonWorkingDay(
    selectedDate,
    db.attendanceSettings
  );
  const selectedEffectiveSeconds = selectedRecord
    ? getEffectiveRecordDurationSeconds(selectedRecord, today, nowMs)
    : 0;
  const selectedCategory = selectedRecord
    ? classifyDurationCategory(selectedEffectiveSeconds, db.attendanceSettings)
    : null;

  // Reports computation (based on unique saved records; categories track duration only)
  const reportCutoff = (() => {
    const d = new Date();
    if (reportScope === 'daily') return today;
    if (reportScope === 'weekly') d.setDate(d.getDate() - 6);
    else if (reportScope === 'monthly') d.setDate(d.getDate() - 29);
    else d.setDate(d.getDate() - 364);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  })();

  const reportRecords = Array.from(recordByDate.values())
    .filter((r) => r.attendanceDate >= reportCutoff)
    .map((r) => {
      const secs = getEffectiveRecordDurationSeconds(r, today, nowMs);
      return {
        record: r,
        secs,
        category: classifyDurationCategory(secs, db.attendanceSettings),
      };
    });

  const reportTotalSeconds = reportRecords.reduce((sum, item) => sum + item.secs, 0);
  const reportFullCount = reportRecords.filter(
    (item) =>
      item.category === 'FULL_DAY' || item.category === 'EXTENDED_STUDY'
  ).length;
  const reportHalfCount = reportRecords.filter(
    (item) => item.category === 'HALF_DAY'
  ).length;
  const reportTimePassCount = reportRecords.filter(
    (item) => item.category === 'TIME_PASS'
  ).length;
  const reportPresentCount = reportRecords.length;
  const reportAvgSeconds =
    reportRecords.length > 0
      ? Math.round(reportTotalSeconds / reportRecords.length)
      : 0;

  const sortedHistory = Array.from(recordByDate.values()).sort((a, b) =>
    b.attendanceDate.localeCompare(a.attendanceDate)
  );

  const handleDownloadCsv = () => {
    const csv = exportAttendanceCsv(db.libraryAttendance, db.attendanceSettings);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `learvexa-library-attendance-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F7F7]">
            Library Attendance
          </h1>
          <p className="mt-1 text-sm text-[#929B9B]">
            Mark Attendance saves PRESENT immediately (one entry per day); library duration and categories are tracked separately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="h-10 px-3.5 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center gap-2 whitespace-nowrap"
          >
            <SettingsIcon className="w-4 h-4 text-[#929B9B] shrink-0" />
            <span>Settings</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={db.libraryAttendance.length === 0}
            className="h-10 px-3.5 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#00D68F] hover:bg-[#171D20] disabled:opacity-40 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Missing Check-Out Recovery Banner (Never fabricates checkout!) */}
      {metrics.unclosedPastRecords.length > 0 && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/35 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[#F5F7F7]">
                Unclosed Library Exit Time Detected
              </h2>
              <p className="text-xs text-[#929B9B] leading-relaxed">
                Your attendance remains PRESENT, and LEARVEXA never invents exit times. Add your confirmed exit time below to calculate the exact library duration category.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {metrics.unclosedPastRecords.map((rec) => (
              <button
                key={rec.attendanceId}
                type="button"
                onClick={() => {
                  setCorrectingRecord(rec);
                  setCorrectionTime('18:00');
                  setCorrectionNote('');
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#121719] border border-amber-500/40 text-xs font-medium text-amber-400 hover:bg-[#171D20]"
              >
                Resolve {rec.attendanceDate} (Entry {formatClockTime(rec.checkInTimestamp)})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Streak Break Alert Banner */}
      {metrics.streakBrokenYesterday && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 flex items-center gap-3 text-xs text-red-400">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          <span>
            Streak Break Notice: No attendance was marked on your previous scheduled study day. Mark Attendance today to start a new streak.
          </span>
        </div>
      )}

      {/* Primary Attendance Control Panel */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="text-[#929B9B]">
                {today} ({getDayOfWeekFromDateStr(today)})
              </span>
              <span aria-hidden="true" className="text-[#929B9B]">
                ·
              </span>
              <span className="text-[#929B9B]">Today&apos;s Attendance:</span>
              <span
                className={`px-2.5 py-0.5 rounded-md font-semibold text-xs border ${
                  todayRec
                    ? 'bg-[#00D68F]/15 border-[#00D68F]/40 text-[#00D68F]'
                    : 'bg-[#0D1012] border-white/[0.1] text-[#929B9B]'
                }`}
              >
                {metrics.todayStatus}
              </span>
              {todayCategory && (
                <span
                  className={`px-2.5 py-0.5 rounded-md font-semibold text-xs border ${getCategoryStyle(
                    todayCategory
                  ).cell}`}
                >
                  Duration Category: {getDurationCategoryLabel(todayCategory, db.attendanceSettings)}
                </span>
              )}
            </div>

            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#929B9B] mb-1">
                Current Library Duration
              </div>
              <div className="text-4xl sm:text-5xl font-bold font-mono tabular-nums tracking-tight text-[#F5F7F7]">
                {formatDurationSeconds(todayElapsedSeconds)}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#929B9B] font-mono tabular-nums">
              <span>
                Library Entry Time:{' '}
                <strong className="text-[#F5F7F7]">
                  {todayRec ? formatClockTime(todayRec.checkInTimestamp) : '—'}
                </strong>
              </span>
              <span>
                Exit Time:{' '}
                <strong className="text-[#F5F7F7]">
                  {todayRec?.checkOutTimestamp
                    ? formatClockTime(todayRec.checkOutTimestamp)
                    : isCheckedInActive
                    ? 'Active Session'
                    : '—'}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={todayRec !== null}
              onClick={onCheckIn}
              className="min-h-[48px] px-6 rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold hover:bg-[#00C07F] disabled:opacity-45 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              {todayRec ? 'Attendance Marked (PRESENT)' : 'Mark Attendance'}
            </button>

            <button
              type="button"
              disabled={!isCheckedInActive}
              onClick={onCheckOut}
              className="min-h-[48px] px-6 rounded-xl bg-[#171D20] border border-white/[0.12] text-sm font-semibold text-[#F5F7F7] hover:border-[#438BFF] disabled:opacity-35 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 text-[#438BFF]" />
              {isTodayClosed ? 'Exit Recorded' : 'Check Out'}
            </button>
          </div>
        </div>

        {/* Duration Category Progress Bar (Separate from Attendance PRESENT status) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[#929B9B]">
            <span>Library Duration Category Progress</span>
            <span className="font-mono tabular-nums text-[#F5F7F7]">
              {todayCategory ? getDurationCategoryLabel(todayCategory, db.attendanceSettings) : 'Not Marked'} (
              {fullDayProgressPct}%)
            </span>
          </div>
          <div className="relative h-2 w-full rounded-full bg-[#0D1012] overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                todayCategory ? getCategoryStyle(todayCategory).bar : 'bg-white/20'
              }`}
              style={{ width: `${fullDayProgressPct}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white/40"
              style={{ left: `${halfDayMarkerPct}%` }}
              title={`${halfDayLabel} (${halfHrsLabel}h)`}
            />
          </div>
          <div className="grid grid-cols-3 gap-2 text-[11px] text-[#929B9B] font-mono tabular-nums">
            <span className="truncate">0–{halfHrsLabel}h: {timePassLabel}</span>
            <span className="text-center truncate">
              {halfHrsLabel}–{fullHrsLabel}h: {halfDayLabel}
            </span>
            <span className="text-right truncate">
              {fullHrsLabel}h+: {fullDayLabel}
            </span>
          </div>
        </div>

        <p className="text-xs text-[#929B9B]">
          One attendance entry per calendar day is enforced. Marking attendance immediately saves PRESENT; time-based categories track study duration separately and never mark you Absent.
        </p>

        {isCheckedInActive && (
          <div className="pt-3 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-[#929B9B]">
              {todayElapsedSeconds >= db.vitalPro.settings.libraryMovementReminderMinutes * 60
                ? `You have been studying for ${Math.floor(todayElapsedSeconds / 60)}m. Stand up for a 4-minute posture reset & sip water.`
                : `Movement break suggested every ${db.vitalPro.settings.libraryMovementReminderMinutes}m during long study blocks.`}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('vital-studio')}
                className="min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-cyan-500/40 text-cyan-400 font-medium whitespace-nowrap"
              >
                Desk Yoga / Break
              </button>
              <button
                type="button"
                onClick={() => onNavigate('vital-health')}
                className="min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] font-medium whitespace-nowrap"
              >
                Log Water
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Attendance & Duration Dashboard KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B]">Total Present Days</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#00D68F]">
            {metrics.totalPresentDays}
          </p>
        </div>
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B]">Current Streak</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#00D68F] inline-flex items-center gap-1.5">
            <Flame className="w-5 h-5" />
            {metrics.currentStreak}d
          </p>
        </div>
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B]">Longest Streak</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
            {metrics.longestStreak}d
          </p>
        </div>
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B] truncate">{timePassLabel} (0–{halfHrsLabel}h)</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-cyan-400">
            {metrics.totalTimePassDays}
          </p>
        </div>
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B] truncate">
            {halfDayLabel} ({halfHrsLabel}–{fullHrsLabel}h)
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-400">
            {metrics.totalHalfDays}
          </p>
        </div>
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B] truncate">{fullDayLabel} ({fullHrsLabel}h+)</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#00D68F]">
            {metrics.totalFullDays}
          </p>
        </div>
      </div>

      {/* Averages Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#0D1012] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B]">Total Library Hours</p>
          <p className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-[#F5F7F7]">
            {formatDurationShort(metrics.totalLibrarySeconds)}
          </p>
        </div>
        <div className="rounded-2xl bg-[#0D1012] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B]">Overall Avg Duration</p>
          <p className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-[#F5F7F7]">
            {formatDurationShort(metrics.overallAverageSeconds)}
          </p>
        </div>
        <div className="rounded-2xl bg-[#0D1012] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B]">Weekly Avg (7d)</p>
          <p className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-[#F5F7F7]">
            {formatDurationShort(metrics.weeklyAverageSeconds)}
          </p>
        </div>
        <div className="rounded-2xl bg-[#0D1012] border border-white/[0.08] p-4">
          <p className="text-xs text-[#929B9B]">Monthly Avg (30d)</p>
          <p className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-[#F5F7F7]">
            {formatDurationShort(metrics.monthlyAverageSeconds)}
          </p>
        </div>
      </div>

      {/* Monthly Calendar & Selected Date Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-[#00D68F]" />
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Monthly Attendance Calendar · {monthLabel}
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (calMonth === 0) {
                    setCalYear((y) => y - 1);
                    setCalMonth(11);
                  } else {
                    setCalMonth((m) => m - 1);
                  }
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] active:scale-95 transition-transform"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const n = new Date();
                  setCalYear(n.getFullYear());
                  setCalMonth(n.getMonth());
                  setSelectedDate(today);
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7] active:scale-95 transition-transform"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  if (calMonth === 11) {
                    setCalYear((y) => y + 1);
                    setCalMonth(0);
                  } else {
                    setCalMonth((m) => m + 1);
                  }
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] active:scale-95 transition-transform"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-[#929B9B]">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar Cells */}
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: startWeekday }).map((_, idx) => (
              <div key={`empty_${idx}`} className="aspect-square" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dateStr = `${calYear}-${String(calMonth + 1).padStart(
                2,
                '0'
              )}-${String(dayNum).padStart(2, '0')}`;
              const rec = recordByDate.get(dateStr);
              const isFuture = dateStr > today;
              const isSelected = selectedDate === dateStr;
              const isOff = isNonWorkingDay(dateStr, db.attendanceSettings);

              let cellStyle =
                'bg-[#0D1012] border-white/[0.06] text-[#929B9B]';
              let statusMarker = '';

              if (!isFuture && rec) {
                const effSecs = getEffectiveRecordDurationSeconds(rec, today, nowMs);
                const cat = classifyDurationCategory(effSecs, db.attendanceSettings);
                const style = getCategoryStyle(cat);
                cellStyle = style.cell;
                statusMarker = `P·${getDurationCategoryShortTag(cat, db.attendanceSettings)}`;
              }

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  className={`aspect-square rounded-xl border flex flex-col items-center justify-center text-xs font-mono tabular-nums transition-transform active:scale-95 ${cellStyle} ${
                    isSelected ? 'ring-2 ring-[#F5F7F7]' : ''
                  }`}
                >
                  <span>{dayNum}</span>
                  <span className="text-[9px] leading-none mt-0.5">
                    {statusMarker || (isOff ? 'Off' : '')}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3.5 pt-2 border-t border-white/[0.06] text-[11px] text-[#929B9B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400" />
              P·{tpTag}: {timePassLabel} (0–{halfHrsLabel}h)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
              P·{hdTag}: {halfDayLabel} ({halfHrsLabel}–{fullHrsLabel}h)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#00D68F]" />
              P·{fdTag}: {fullDayLabel} ({fullHrsLabel}h+)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-white/20" />
              Not Marked
            </span>
          </div>
        </div>

        {/* Selected Date Detail & Streak History */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Session Details · {selectedDate}
              </h2>
              {selectedIsNonWorking && (
                <span className="text-xs text-[#438BFF]">Weekly Off / Holiday</span>
              )}
            </div>

            {selectedRecord && selectedCategory ? (
              <div className="space-y-3 pt-2 border-t border-white/[0.06] text-xs">
                <div className="flex justify-between">
                  <span className="text-[#929B9B]">Attendance Status</span>
                  <span className="font-semibold text-[#00D68F]">PRESENT</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#929B9B]">Duration Category</span>
                  <span
                    className={`font-semibold ${getCategoryStyle(selectedCategory).text}`}
                  >
                    {getDurationCategoryLabel(selectedCategory, db.attendanceSettings)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#929B9B]">Entry Time</span>
                  <span className="font-mono tabular-nums text-[#F5F7F7]">
                    {formatClockTime(selectedRecord.checkInTimestamp)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#929B9B]">Exit Time</span>
                  <span className="font-mono tabular-nums text-[#F5F7F7]">
                    {selectedRecord.checkOutTimestamp
                      ? formatClockTime(selectedRecord.checkOutTimestamp)
                      : selectedDate === today
                      ? 'Active now'
                      : 'Exit Not Recorded'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#929B9B]">Library Duration</span>
                  <span className="font-mono tabular-nums text-[#00D68F]">
                    {formatDurationSeconds(selectedEffectiveSeconds)}
                  </span>
                </div>
                {selectedRecord.correctionNote && (
                  <p className="text-[11px] text-[#929B9B] pt-1">
                    Note: {selectedRecord.correctionNote}
                  </p>
                )}

                {selectedRecord.checkOutTimestamp === null &&
                  selectedDate < today && (
                    <button
                      type="button"
                      onClick={() => {
                        setCorrectingRecord(selectedRecord);
                        setCorrectionTime('18:00');
                        setCorrectionNote('');
                      }}
                      className="w-full min-h-[40px] rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-medium text-amber-400 mt-2"
                    >
                      Authorize Exit Time Correction
                    </button>
                  )}
              </div>
            ) : (
              <p className="text-xs text-[#929B9B] py-3">
                {selectedDate > today
                  ? 'Future calendar date — NOT MARKED.'
                  : 'Attendance Status: NOT MARKED for this date.'}
              </p>
            )}
          </div>

          {/* Streak History */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#F5F7F7]">
              Streak History
            </h2>
            <p className="text-xs text-[#929B9B]">
              Consecutive scheduled days with Attendance marked PRESENT (independent of duration).
            </p>
            {metrics.streakHistory.length === 0 ? (
              <p className="text-xs text-[#929B9B] py-2">
                Click Mark Attendance on your first library day to begin streak tracking.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06] max-h-44 overflow-y-auto">
                {metrics.streakHistory.slice(0, 6).map((span, idx) => (
                  <div
                    key={`${span.startDate}_${idx}`}
                    className="py-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="font-mono tabular-nums text-[#929B9B]">
                      {span.startDate} → {span.endDate}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#00D68F]">
                      {span.days} {span.days === 1 ? 'day' : 'days'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Attendance Duration Analytics & Reports */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#F5F7F7]">
              Duration Analytics &amp; Reports
            </h2>
            <p className="text-xs text-[#929B9B] mt-0.5">
              {timePassLabel} (0–{halfHrsLabel}h), {halfDayLabel} ({halfHrsLabel}–{fullHrsLabel}h), and {fullDayLabel} ({fullHrsLabel}h+) measure actual library time without altering PRESENT status.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#0D1012] border border-white/[0.08] self-start sm:self-auto">
            {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((scope) => (
              <button
                key={scope}
                type="button"
                onClick={() => setReportScope(scope)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium capitalize ${
                  reportScope === scope
                    ? 'bg-[#00D68F] text-[#050607]'
                    : 'text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                {scope}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-2 border-t border-white/[0.06]">
          <div>
            <p className="text-xs text-[#929B9B]">Present Days</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#00D68F]">
              {reportPresentCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#929B9B]">Total Library Hours</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#F5F7F7]">
              {formatDurationShort(reportTotalSeconds)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#929B9B]">Average Session</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#F5F7F7]">
              {formatDurationShort(reportAvgSeconds)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#929B9B]">Categories ({fdTag} / {hdTag} / {tpTag})</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#F5F7F7]">
              {reportFullCount} / {reportHalfCount} / {reportTimePassCount}
            </p>
          </div>
        </div>

        {reportRecords.length > 0 && (
          <div className="space-y-2">
            <div className="h-2.5 w-full rounded-full bg-[#0D1012] overflow-hidden flex">
              <div
                className="bg-[#00D68F] h-full"
                style={{
                  width: `${(reportFullCount / reportRecords.length) * 100}%`,
                }}
                title={`${fullDayLabel}: ${reportFullCount}`}
              />
              <div
                className="bg-amber-400 h-full"
                style={{
                  width: `${(reportHalfCount / reportRecords.length) * 100}%`,
                }}
                title={`${halfDayLabel}: ${reportHalfCount}`}
              />
              <div
                className="bg-cyan-400 h-full"
                style={{
                  width: `${(reportTimePassCount / reportRecords.length) * 100}%`,
                }}
                title={`${timePassLabel}: ${reportTimePassCount}`}
              />
            </div>
          </div>
        )}
      </div>

      {/* Attendance History Ledger */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#438BFF]" />
            <h2 className="text-base font-semibold text-[#F5F7F7]">
              Attendance History
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#929B9B]">
            {sortedHistory.length} saved {sortedHistory.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {sortedHistory.length === 0 ? (
          <p className="text-xs text-[#929B9B] py-4">
            No attendance entries recorded yet. Click &ldquo;Mark Attendance&rdquo; above to log your first session.
          </p>
        ) : (
          <>
            {/* Mobile Native Card List */}
            <div className="md:hidden space-y-2.5">
              {sortedHistory.map((rec) => {
                const effSecs = getEffectiveRecordDurationSeconds(rec, today, nowMs);
                const cat = classifyDurationCategory(effSecs, db.attendanceSettings);
                const catStyle = getCategoryStyle(cat);
                const dayLabel =
                  rec.attendanceDay || getDayOfWeekFromDateStr(rec.attendanceDate);
                return (
                  <button
                    key={rec.attendanceId}
                    type="button"
                    onClick={() => setSelectedDate(rec.attendanceDate)}
                    className="w-full text-left rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 space-y-1.5 active:scale-[0.99] transition-transform"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold tabular-nums text-[#F5F7F7]">
                        {rec.attendanceDate} · {dayLabel}
                      </span>
                      <span className="text-[11px] font-semibold text-[#00D68F]">
                        PRESENT
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#929B9B]">
                      <span className="font-mono tabular-nums">
                        {formatClockTime(rec.checkInTimestamp)} –{' '}
                        {rec.checkOutTimestamp
                          ? formatClockTime(rec.checkOutTimestamp)
                          : rec.attendanceDate === today
                          ? 'Active'
                          : 'Unclosed'}
                      </span>
                      <span className={`font-semibold ${catStyle.text}`}>
                        {formatDurationShort(effSecs)} · {getDurationCategoryLabel(cat, db.attendanceSettings)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Full Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[#929B9B]">
                    <th className="py-2.5 pr-4 font-medium">Date</th>
                    <th className="py-2.5 pr-4 font-medium">Day</th>
                    <th className="py-2.5 pr-4 font-medium">Entry Time</th>
                    <th className="py-2.5 pr-4 font-medium">Exit Time</th>
                    <th className="py-2.5 pr-4 font-medium">Duration</th>
                    <th className="py-2.5 pr-4 font-medium">Attendance</th>
                    <th className="py-2.5 font-medium">Duration Category</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {sortedHistory.map((rec) => {
                    const effSecs = getEffectiveRecordDurationSeconds(rec, today, nowMs);
                    const cat = classifyDurationCategory(effSecs, db.attendanceSettings);
                    const catStyle = getCategoryStyle(cat);
                    const dayLabel =
                      rec.attendanceDay || getDayOfWeekFromDateStr(rec.attendanceDate);
                    return (
                      <tr
                        key={rec.attendanceId}
                        onClick={() => setSelectedDate(rec.attendanceDate)}
                        className="hover:bg-[#0D1012]/60 cursor-pointer"
                      >
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-[#F5F7F7] whitespace-nowrap">
                          {rec.attendanceDate}
                        </td>
                        <td className="py-2.5 pr-4 text-[#929B9B] whitespace-nowrap">
                          {dayLabel}
                        </td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-[#F5F7F7] whitespace-nowrap">
                          {formatClockTime(rec.checkInTimestamp)}
                        </td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-[#929B9B] whitespace-nowrap">
                          {rec.checkOutTimestamp
                            ? formatClockTime(rec.checkOutTimestamp)
                            : rec.attendanceDate === today
                            ? 'Active'
                            : 'Unclosed'}
                        </td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-[#F5F7F7] whitespace-nowrap">
                          {formatDurationShort(effSecs)}
                        </td>
                        <td className="py-2.5 pr-4 font-semibold text-[#00D68F] whitespace-nowrap">
                          PRESENT
                        </td>
                        <td className={`py-2.5 font-semibold whitespace-nowrap ${catStyle.text}`}>
                          {getDurationCategoryLabel(cat, db.attendanceSettings)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Authorized Missing Check-Out Correction Modal */}
      {correctingRecord && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setCorrectingRecord(null);
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="mobile-sheet-enter w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#121719] border-t sm:border border-amber-500/40 px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4">
            <div className="sm:hidden w-10 h-1.5 bg-white/20 rounded-full mx-auto" />
            <h3 className="text-base font-semibold text-[#F5F7F7]">
              Authorize Exit Time Correction
            </h3>
            <p className="text-xs text-[#929B9B] leading-relaxed">
              Date: <strong className="text-[#F5F7F7]">{correctingRecord.attendanceDate}</strong> · Entry at{' '}
              <span className="font-mono text-[#F5F7F7]">
                {formatClockTime(correctingRecord.checkInTimestamp)}
              </span>
              . Enter your confirmed exit time to compute the library duration category (Attendance remains PRESENT).
            </p>

            <div>
              <label className="block text-xs text-[#929B9B] mb-1">
                Confirmed Exit Time (same day)
              </label>
              <input
                type="time"
                value={correctionTime}
                onChange={(e) => setCorrectionTime(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#929B9B] mb-1">
                Note (optional)
              </label>
              <input
                type="text"
                value={correctionNote}
                onChange={(e) => setCorrectionNote(e.target.value)}
                placeholder="e.g., Left library without checking out"
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCorrectingRecord(null)}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] text-xs text-[#929B9B]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onAuthorizeCorrection(
                    correctingRecord.attendanceId,
                    null,
                    correctionNote.trim() || 'Closed without exit time'
                  );
                  setCorrectingRecord(null);
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-amber-500/40 text-xs font-medium text-amber-400"
              >
                Close (Keep PRESENT)
              </button>
              <button
                type="button"
                onClick={() => {
                  onAuthorizeCorrection(
                    correctingRecord.attendanceId,
                    correctionTime,
                    correctionNote.trim() || 'Authorized manual exit correction'
                  );
                  setCorrectingRecord(null);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Save Correction
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
