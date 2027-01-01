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
  Pause,
  Play,
  RotateCcw,
  Pencil,
  Trash2,
  Plus,
  Target,
  MapPin,
  BarChart2,
  X,
} from 'lucide-react';
import {
  AppDatabaseState,
  AttendanceSettings,
  DurationCategory,
  LibraryAttendanceRecord,
  NavSection,
} from '../../core/types';
import { getTodayDateStr } from '../../core/storage';
import { saveOrShareBlob } from '../../core/nativeAndroid';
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
  getLastNDaysSeries,
  getRecordPausedSeconds,
  isNonWorkingDay,
  parseSameDayHHMM,
  suggestDefaultExitHHMM,
  timestampToHHMM,
} from '../../core/attendanceEngine';

interface LibraryAttendanceViewProps {
  db: AppDatabaseState;
  onCheckIn: () => void;
  onTogglePause: () => void;
  onCheckOut: () => void;
  onReopenToday: () => void;
  onAuthorizeCorrection: (
    attendanceId: string,
    checkOutTimeHHMM: string | null,
    note: string
  ) => void;
  onSaveEntry: (payload: {
    attendanceId?: string;
    dateStr: string;
    checkInHHMM: string;
    checkOutHHMM: string | null;
    breakMinutes: number;
    sessionNote: string;
  }) => void;
  onDeleteEntry: (attendanceId: string) => void;
  onUpdateAttendanceSettings: (settings: AttendanceSettings) => void;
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
  onTogglePause,
  onCheckOut,
  onReopenToday,
  onAuthorizeCorrection,
  onSaveEntry,
  onDeleteEntry,
  onUpdateAttendanceSettings,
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

  // Subtle status toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
  };
  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 2800);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Missing Check-Out Correction Modal State
  const [correctingRecord, setCorrectingRecord] =
    useState<LibraryAttendanceRecord | null>(null);
  const [correctionTime, setCorrectionTime] = useState('18:00');
  const [correctionNote, setCorrectionNote] = useState('');

  // Manual Add / Edit Modal State
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [editDate, setEditDate] = useState(today);
  const [editCheckIn, setEditCheckIn] = useState('09:00');
  const [editCheckOut, setEditCheckOut] = useState('17:00');
  const [editIsActiveToday, setEditIsActiveToday] = useState(false);
  const [editBreakMins, setEditBreakMins] = useState('0');
  const [editSessionNote, setEditSessionNote] = useState('');

  // Inline Delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Library Info & Monthly Goal Sheet State
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalDaysInput, setGoalDaysInput] = useState(
    String(db.attendanceSettings.monthlyTargetDays ?? 24)
  );
  const [goalHoursInput, setGoalHoursInput] = useState(
    String(db.attendanceSettings.monthlyTargetHours ?? 150)
  );
  const [libNameInput, setLibNameInput] = useState(
    db.attendanceSettings.libraryName || ''
  );
  const [seatInput, setSeatInput] = useState(
    db.attendanceSettings.seatNumber || ''
  );
  const [feeInput, setFeeInput] = useState(
    db.attendanceSettings.monthlyFeeAmount
      ? String(db.attendanceSettings.monthlyFeeAmount)
      : ''
  );
  const [feeDueInput, setFeeDueInput] = useState(
    db.attendanceSettings.feeDueDate || ''
  );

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
  const isTodayPaused = isCheckedInActive && Boolean(todayRec?.isPaused);
  const isTodayClosed = todayRec !== null && todayRec.checkOutTimestamp !== null;
  const todayElapsedSeconds = metrics.todayDurationSeconds;
  const todayPausedSeconds = todayRec
    ? getRecordPausedSeconds(todayRec, today, nowMs)
    : 0;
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

  // Monthly goal stats (for current calendar month of today)
  const currentMonthPrefix = today.slice(0, 7);
  const thisMonthRecords = Array.from(recordByDate.values()).filter((r) =>
    r.attendanceDate.startsWith(currentMonthPrefix)
  );
  const thisMonthDays = thisMonthRecords.length;
  const thisMonthSeconds = thisMonthRecords.reduce(
    (sum, r) => sum + getEffectiveRecordDurationSeconds(r, today, nowMs),
    0
  );
  const monthlyTargetDays = Math.max(1, db.attendanceSettings.monthlyTargetDays ?? 24);
  const monthlyTargetHours = Math.max(1, db.attendanceSettings.monthlyTargetHours ?? 150);
  const monthDaysPct = Math.min(100, Math.round((thisMonthDays / monthlyTargetDays) * 100));
  const monthHoursPct = Math.min(
    100,
    Math.round((thisMonthSeconds / (monthlyTargetHours * 3600)) * 100)
  );

  // Fee due indicator
  const feeDueInfo = (() => {
    const due = db.attendanceSettings.feeDueDate?.trim();
    if (!due) return null;
    const dueMs = new Date(`${due}T12:00:00`).getTime();
    const todayMs = new Date(`${today}T12:00:00`).getTime();
    const diffDays = Math.round((dueMs - todayMs) / 86400000);
    if (diffDays < 0) return { text: `Fee overdue (${Math.abs(diffDays)}d)`, tone: 'text-red-400' };
    if (diffDays === 0) return { text: 'Fee due today', tone: 'text-red-400' };
    if (diffDays <= 3) return { text: `Fee due in ${diffDays}d`, tone: 'text-amber-400' };
    return { text: `Fee due: ${due}`, tone: 'text-[#929B9B]' };
  })();

  const selectedRecord = recordByDate.get(selectedDate) || null;
  const selectedIsNonWorking = isNonWorkingDay(
    selectedDate,
    db.attendanceSettings
  );
  const selectedEffectiveSeconds = selectedRecord
    ? getEffectiveRecordDurationSeconds(selectedRecord, today, nowMs)
    : 0;
  const selectedPausedSeconds = selectedRecord
    ? getRecordPausedSeconds(selectedRecord, today, nowMs)
    : 0;
  const selectedCategory = selectedRecord
    ? classifyDurationCategory(selectedEffectiveSeconds, db.attendanceSettings)
    : null;

  // Reports computation (based on unique saved records; categories track duration only)
  const reportCutoff = (() => {
    const d = new Date(`${today}T12:00:00`);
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
  const reportSettled = reportRecords.filter(
    (item) => !(item.record.missingCheckOut && item.secs === 0)
  );
  const reportAvgSeconds =
    reportSettled.length > 0
      ? Math.round(
          reportSettled.reduce((sum, item) => sum + item.secs, 0) /
            reportSettled.length
        )
      : 0;

  // 14-day hours chart
  const chartPoints = getLastNDaysSeries(
    db.libraryAttendance,
    db.attendanceSettings,
    14,
    nowMs,
    today
  );
  const chartMaxSecs = Math.max(
    fullDaySec,
    ...chartPoints.map((p) => p.seconds),
    3600
  );

  const sortedHistory = Array.from(recordByDate.values()).sort((a, b) =>
    b.attendanceDate.localeCompare(a.attendanceDate)
  );

  const openResolveModal = (rec: LibraryAttendanceRecord) => {
    setCorrectingRecord(rec);
    setCorrectionTime(suggestDefaultExitHHMM(rec.checkInTimestamp));
    setCorrectionNote('');
  };

  const openManualAddModal = (dateStr: string) => {
    setEditingId(undefined);
    setEditDate(dateStr <= today ? dateStr : today);
    setEditCheckIn('09:00');
    setEditCheckOut('17:00');
    setEditIsActiveToday(false);
    setEditBreakMins('0');
    setEditSessionNote('');
    setEditorOpen(true);
  };

  const openEditModal = (rec: LibraryAttendanceRecord) => {
    setEditingId(rec.attendanceId);
    setEditDate(rec.attendanceDate);
    setEditCheckIn(timestampToHHMM(rec.checkInTimestamp));
    setEditIsActiveToday(rec.attendanceDate === today && rec.checkOutTimestamp === null);
    setEditCheckOut(
      rec.checkOutTimestamp
        ? timestampToHHMM(rec.checkOutTimestamp)
        : suggestDefaultExitHHMM(rec.checkInTimestamp)
    );
    setEditBreakMins(String(Math.round((rec.totalPausedSeconds || 0) / 60)));
    setEditSessionNote(rec.sessionNote || '');
    setEditorOpen(true);
  };

  const openGoalModal = () => {
    setGoalDaysInput(String(db.attendanceSettings.monthlyTargetDays ?? 24));
    setGoalHoursInput(String(db.attendanceSettings.monthlyTargetHours ?? 150));
    setLibNameInput(db.attendanceSettings.libraryName || '');
    setSeatInput(db.attendanceSettings.seatNumber || '');
    setFeeInput(
      db.attendanceSettings.monthlyFeeAmount
        ? String(db.attendanceSettings.monthlyFeeAmount)
        : ''
    );
    setFeeDueInput(db.attendanceSettings.feeDueDate || '');
    setGoalModalOpen(true);
  };

  // Live preview & validation for Resolve Missing Exit modal
  const resolvePreview = (() => {
    if (!correctingRecord) return null;
    const outMs = parseSameDayHHMM(correctingRecord.attendanceDate, correctionTime);
    const invalid = outMs <= correctingRecord.checkInTimestamp;
    const gross = Math.max(0, Math.floor((outMs - correctingRecord.checkInTimestamp) / 1000));
    const net = Math.max(0, gross - Math.max(0, correctingRecord.totalPausedSeconds || 0));
    return {
      invalid,
      netSeconds: net,
      category: classifyDurationCategory(net, db.attendanceSettings),
    };
  })();

  // Live preview & validation for Manual Add / Edit modal
  const editorPreview = (() => {
    const inMs = parseSameDayHHMM(editDate, editCheckIn);
    const breakMins = Math.max(0, Number(editBreakMins) || 0);
    if (editIsActiveToday) {
      return { invalid: false, netSeconds: 0, breakTooLong: false, error: '' };
    }
    const outMs = parseSameDayHHMM(editDate, editCheckOut);
    if (outMs <= inMs) {
      return {
        invalid: true,
        netSeconds: 0,
        breakTooLong: false,
        error: 'Exit time must be after Entry time.',
      };
    }
    const gross = Math.floor((outMs - inMs) / 1000);
    const paused = Math.round(breakMins * 60);
    const breakTooLong = paused >= gross;
    const net = Math.max(0, gross - paused);
    return {
      invalid: false,
      netSeconds: net,
      breakTooLong,
      error: '',
      category: classifyDurationCategory(net, db.attendanceSettings),
    };
  })();

  const handleDownloadCsv = () => {
    const csv = exportAttendanceCsv(
      db.libraryAttendance,
      db.attendanceSettings,
      nowMs,
      today
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    void saveOrShareBlob(blob, `learvexa-library-attendance-${today}.csv`, {
      title: 'Library Attendance CSV',
      share: true,
    });
    showToast('CSV exported with live durations.');
  };

  const hasLibraryInfo = Boolean(
    db.attendanceSettings.libraryName?.trim() ||
      db.attendanceSettings.seatNumber?.trim() ||
      db.attendanceSettings.feeDueDate?.trim() ||
      db.attendanceSettings.monthlyFeeAmount
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
        <h1 className="text-2xl font-semibold text-[#F5F7F7]">Attendance</h1>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openManualAddModal(today)}
            className="h-10 px-3.5 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#00D68F] shrink-0" />
            <span>Add Entry</span>
          </button>
          <button
            type="button"
            onClick={openGoalModal}
            className="h-10 px-3.5 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Target className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Goal &amp; Seat</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="h-10 px-3.5 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center gap-2 whitespace-nowrap"
          >
            <SettingsIcon className="w-4 h-4 text-[#929B9B] shrink-0" />
            <span>Rules</span>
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

      {/* Inline Toast Feedback */}
      {toastMsg && (
        <div className="rounded-xl bg-[#00D68F]/12 border border-[#00D68F]/40 px-4 py-2.5 flex items-center gap-2 text-xs font-medium text-[#00D68F]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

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
                onClick={() => openResolveModal(rec)}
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
              {isTodayPaused && (
                <span className="px-2.5 py-0.5 rounded-md font-semibold text-xs border bg-amber-500/15 border-amber-500/40 text-amber-400">
                  On Break
                </span>
              )}
              {todayCategory && (
                <span
                  className={`px-2.5 py-0.5 rounded-md font-semibold text-xs border ${getCategoryStyle(
                    todayCategory
                  ).cell}`}
                >
                  {getDurationCategoryLabel(todayCategory, db.attendanceSettings)}
                </span>
              )}
            </div>

            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#929B9B] mb-1">
                {isTodayPaused ? 'Study Time (Paused for Break)' : 'Current Library Study Time'}
              </div>
              <div
                className={`text-4xl sm:text-5xl font-bold font-mono tabular-nums tracking-tight ${
                  isTodayPaused ? 'text-amber-300' : 'text-[#F5F7F7]'
                }`}
              >
                {formatDurationSeconds(todayElapsedSeconds)}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#929B9B] font-mono tabular-nums">
              <span>
                Entry:{' '}
                <strong className="text-[#F5F7F7]">
                  {todayRec ? formatClockTime(todayRec.checkInTimestamp) : '—'}
                </strong>
              </span>
              <span>
                Exit:{' '}
                <strong className="text-[#F5F7F7]">
                  {todayRec?.checkOutTimestamp
                    ? formatClockTime(todayRec.checkOutTimestamp)
                    : isTodayPaused
                    ? 'On Break'
                    : isCheckedInActive
                    ? 'Active Session'
                    : '—'}
                </strong>
              </span>
              {todayPausedSeconds > 0 && (
                <span>
                  Break:{' '}
                  <strong className="text-amber-400">
                    {formatDurationShort(todayPausedSeconds)}
                    {todayRec?.breakCount ? ` (${todayRec.breakCount})` : ''}
                  </strong>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 shrink-0">
            {!todayRec && (
              <button
                type="button"
                onClick={() => {
                  onCheckIn();
                  showToast('Attendance marked PRESENT.');
                }}
                className="min-h-[48px] px-6 rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold hover:bg-[#00C07F] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                Mark Attendance
              </button>
            )}

            {isCheckedInActive && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onTogglePause();
                    showToast(
                      isTodayPaused ? 'Break ended — timer resumed.' : 'Break started — timer paused.'
                    );
                  }}
                  className={`min-h-[48px] px-5 rounded-xl border text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap ${
                    isTodayPaused
                      ? 'bg-[#00D68F] border-[#00D68F] text-[#050607] hover:bg-[#00C07F]'
                      : 'bg-amber-500/15 border-amber-500/45 text-amber-300 hover:bg-amber-500/20'
                  }`}
                >
                  {isTodayPaused ? (
                    <>
                      <Play className="w-4 h-4" />
                      Resume Study
                    </>
                  ) : (
                    <>
                      <Pause className="w-4 h-4" />
                      Take Break
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCheckOut();
                    showToast('Checked out — session saved.');
                  }}
                  className="min-h-[48px] px-5 rounded-xl bg-[#171D20] border border-white/[0.12] text-sm font-semibold text-[#F5F7F7] hover:border-[#438BFF] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4 text-[#438BFF]" />
                  Check Out
                </button>
              </>
            )}

            {isTodayClosed && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onReopenToday();
                    showToast('Session re-opened (gap counted as break).');
                  }}
                  className="min-h-[48px] px-5 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/45 text-sm font-semibold text-[#00D68F] hover:bg-[#00D68F]/20 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  Re-open Session
                </button>
                <button
                  type="button"
                  onClick={() => todayRec && openEditModal(todayRec)}
                  className="min-h-[48px] px-5 rounded-xl bg-[#171D20] border border-white/[0.12] text-sm font-semibold text-[#F5F7F7] hover:border-white/[0.25] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Pencil className="w-4 h-4 text-[#929B9B]" />
                  Edit Today
                </button>
              </>
            )}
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
          One attendance entry per calendar day is enforced. Use <strong className="text-[#F5F7F7]">Take Break</strong> during lunch/tea so break time isn&apos;t added to study hours, or <strong className="text-[#F5F7F7]">Re-open Session</strong> if you checked out early.
        </p>

        {isCheckedInActive && !isTodayPaused && (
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
                className="min-h-[40px] sm:min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-cyan-500/40 text-cyan-400 font-medium whitespace-nowrap"
              >
                Desk Yoga / Break
              </button>
              <button
                type="button"
                onClick={() => onNavigate('vital-health')}
                className="min-h-[40px] sm:min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] font-medium whitespace-nowrap"
              >
                Log Water
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Monthly Goal & Library Seat/Fee Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#00D68F]" />
              <h2 className="text-sm font-semibold text-[#F5F7F7]">
                Monthly Goal ({currentMonthPrefix})
              </h2>
            </div>
            <button
              type="button"
              onClick={openGoalModal}
              className="text-xs font-medium text-[#00D68F] hover:underline"
            >
              Edit Goal
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#929B9B]">Days Present</span>
                <span className="font-mono tabular-nums text-[#F5F7F7]">
                  {thisMonthDays} / {monthlyTargetDays} ({monthDaysPct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#0D1012] overflow-hidden">
                <div
                  className="h-full bg-[#00D68F] transition-all duration-500"
                  style={{ width: `${monthDaysPct}%` }}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#929B9B]">Library Hours</span>
                <span className="font-mono tabular-nums text-[#F5F7F7]">
                  {formatDurationShort(thisMonthSeconds)} / {monthlyTargetHours}h ({monthHoursPct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#0D1012] overflow-hidden">
                <div
                  className="h-full bg-[#438BFF] transition-all duration-500"
                  style={{ width: `${monthHoursPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-[#F5F7F7]">Library Seat &amp; Fee</h2>
            </div>
            <button
              type="button"
              onClick={openGoalModal}
              className="text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
            >
              {hasLibraryInfo ? 'Edit' : 'Set'}
            </button>
          </div>
          {hasLibraryInfo ? (
            <div className="space-y-1 text-xs">
              <p className="text-[#F5F7F7] font-medium truncate">
                {db.attendanceSettings.libraryName || 'My Library'}
                {db.attendanceSettings.seatNumber
                  ? ` · Seat ${db.attendanceSettings.seatNumber}`
                  : ''}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono tabular-nums">
                {db.attendanceSettings.monthlyFeeAmount ? (
                  <span className="text-[#929B9B]">
                    ₹{db.attendanceSettings.monthlyFeeAmount}/mo
                  </span>
                ) : null}
                {feeDueInfo && <span className={feeDueInfo.tone}>{feeDueInfo.text}</span>}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#929B9B]">
              Save your library name, seat number, monthly fee &amp; due date reminder.
            </p>
          )}
        </div>
      </div>

      {/* Attendance & Duration Dashboard KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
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
                Monthly Calendar · {monthLabel}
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
              } else if (isOff && !isFuture) {
                cellStyle = 'bg-[#0D1012] border-[#438BFF]/25 text-[#929B9B]';
              }

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => {
                    setSelectedDate(dateStr);
                    setConfirmDeleteId(null);
                  }}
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

          {/* Legend (now includes Weekly Off / Holiday) */}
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
              <span className="w-2.5 h-2.5 rounded-sm border border-[#438BFF]/60 bg-[#0D1012]" />
              Off: Weekly Off / Holiday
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
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Session Details · {selectedDate}
              </h2>
              {selectedIsNonWorking && (
                <span className="text-xs text-[#438BFF]">Off / Holiday</span>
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
                      ? selectedRecord.isPaused
                        ? 'On Break'
                        : 'Active now'
                      : 'Exit Not Recorded'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#929B9B]">Study Duration</span>
                  <span className="font-mono tabular-nums text-[#00D68F]">
                    {formatDurationSeconds(selectedEffectiveSeconds)}
                  </span>
                </div>
                {selectedPausedSeconds > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#929B9B]">Break Time Deducted</span>
                    <span className="font-mono tabular-nums text-amber-400">
                      {formatDurationShort(selectedPausedSeconds)}
                    </span>
                  </div>
                )}
                {selectedRecord.sessionNote && (
                  <p className="text-[11px] text-[#F5F7F7]/90 rounded-lg bg-[#0D1012] border border-white/[0.06] px-3 py-2">
                    {selectedRecord.sessionNote}
                  </p>
                )}
                {selectedRecord.correctionNote && (
                  <p className="text-[11px] text-[#929B9B]">
                    Note: {selectedRecord.correctionNote}
                  </p>
                )}

                {selectedRecord.checkOutTimestamp === null &&
                  selectedDate < today && (
                    <button
                      type="button"
                      onClick={() => openResolveModal(selectedRecord)}
                      className="w-full min-h-[40px] rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-medium text-amber-400 mt-1"
                    >
                      Authorize Exit Time Correction
                    </button>
                  )}

                {/* Edit / Re-open / Delete Controls */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedRecord)}
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:border-white/[0.25] inline-flex items-center justify-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  {selectedDate === today && selectedRecord.checkOutTimestamp !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        onReopenToday();
                        showToast('Session re-opened.');
                      }}
                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#00D68F]/12 border border-[#00D68F]/35 text-xs font-medium text-[#00D68F] inline-flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Re-open
                    </button>
                  )}
                  {confirmDeleteId === selectedRecord.attendanceId ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteEntry(selectedRecord.attendanceId);
                        setConfirmDeleteId(null);
                        showToast('Attendance entry deleted.');
                      }}
                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-red-500 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
                    >
                      Confirm Delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedRecord.attendanceId)}
                      className="min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-red-500/30 text-xs font-medium text-red-400 hover:bg-red-500/10 inline-flex items-center justify-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3 py-2">
                <p className="text-xs text-[#929B9B]">
                  {selectedDate > today
                    ? 'Future calendar date — NOT MARKED.'
                    : 'Attendance Status: NOT MARKED for this date.'}
                </p>
                {selectedDate <= today && (
                  <button
                    type="button"
                    onClick={() => openManualAddModal(selectedDate)}
                    className="w-full min-h-[40px] rounded-xl bg-[#00D68F]/12 border border-[#00D68F]/40 text-xs font-semibold text-[#00D68F] hover:bg-[#00D68F]/18 inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Attendance for {selectedDate}
                  </button>
                )}
              </div>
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

      {/* Attendance Duration Analytics & Reports + 14-Day Bar Chart */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#F5F7F7]">
              Duration Analytics &amp; Reports
            </h2>
            <p className="text-xs text-[#929B9B] mt-0.5">
              {timePassLabel} (0–{halfHrsLabel}h), {halfDayLabel} ({halfHrsLabel}–{fullHrsLabel}h), and {fullDayLabel} ({fullHrsLabel}h+) measure actual study time excluding breaks.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#0D1012] border border-white/[0.08] self-start sm:self-auto">
            {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((scope) => (
              <button
                key={scope}
                type="button"
                onClick={() => setReportScope(scope)}
                className={`min-h-[40px] sm:min-h-[34px] px-3 rounded-lg text-xs font-medium capitalize ${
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

        {/* Last 14 Days Study Hours Bar Chart */}
        <div className="pt-4 border-t border-white/[0.06] space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#F5F7F7]">
              <BarChart2 className="w-3.5 h-3.5 text-[#00D68F]" />
              Last 14 Days Study Hours
            </span>
            <span className="font-mono tabular-nums text-[#929B9B]">
              Target: {fullHrsLabel}h ({fullDayLabel})
            </span>
          </div>
          <div className="grid grid-cols-14 gap-1 sm:gap-1.5 items-end h-28 pt-2">
            {chartPoints.map((pt) => {
              const pct = pt.seconds > 0 ? Math.max(8, Math.round((pt.seconds / chartMaxSecs) * 100)) : 4;
              const barColor = pt.category
                ? getCategoryStyle(pt.category).bar
                : 'bg-white/[0.08]';
              return (
                <button
                  key={pt.dateStr}
                  type="button"
                  onClick={() => {
                    setSelectedDate(pt.dateStr);
                    const d = new Date(`${pt.dateStr}T12:00:00`);
                    setCalYear(d.getFullYear());
                    setCalMonth(d.getMonth());
                  }}
                  title={`${pt.dateStr}: ${formatDurationShort(pt.seconds)}`}
                  className="h-full flex flex-col items-center justify-end gap-1 group"
                >
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-md transition-all ${barColor} ${
                        selectedDate === pt.dateStr ? 'ring-1 ring-white' : 'group-hover:opacity-85'
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[9px] font-mono tabular-nums text-[#929B9B] leading-none">
                    {pt.dateStr.slice(8)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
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
                          ? rec.isPaused
                            ? 'Paused'
                            : 'Active'
                          : 'Unclosed'}
                      </span>
                      <span className={`font-semibold ${catStyle.text}`}>
                        {formatDurationShort(effSecs)} · {getDurationCategoryLabel(cat, db.attendanceSettings)}
                      </span>
                    </div>
                    {rec.sessionNote && (
                      <p className="text-[11px] text-[#929B9B] truncate">{rec.sessionNote}</p>
                    )}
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
                    <th className="py-2.5 pr-4 font-medium">Entry</th>
                    <th className="py-2.5 pr-4 font-medium">Exit</th>
                    <th className="py-2.5 pr-4 font-medium">Duration</th>
                    <th className="py-2.5 pr-4 font-medium">Category</th>
                    <th className="py-2.5 pr-4 font-medium">Note</th>
                    <th className="py-2.5 font-medium text-right">Action</th>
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
                            ? rec.isPaused
                              ? 'Paused'
                              : 'Active'
                            : 'Unclosed'}
                        </td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-[#F5F7F7] whitespace-nowrap">
                          {formatDurationShort(effSecs)}
                        </td>
                        <td className={`py-2.5 pr-4 font-semibold whitespace-nowrap ${catStyle.text}`}>
                          {getDurationCategoryLabel(cat, db.attendanceSettings)}
                        </td>
                        <td className="py-2.5 pr-4 text-[#929B9B] max-w-[180px] truncate">
                          {rec.sessionNote || rec.correctionNote || '—'}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(rec);
                            }}
                            className="p-1.5 rounded-lg text-[#929B9B] hover:text-[#F5F7F7] hover:bg-white/[0.06]"
                            aria-label="Edit entry"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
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

      {/* Authorized Missing Check-Out Correction Modal (with live validation & preview) */}
      {correctingRecord && resolvePreview && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setCorrectingRecord(null);
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="mobile-sheet-enter w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#121719] border-t sm:border border-amber-500/40 px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4">
            <div className="sm:hidden w-10 h-1.5 bg-white/20 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#F5F7F7]">
                Authorize Exit Time Correction
              </h3>
              <button
                type="button"
                onClick={() => setCorrectingRecord(null)}
                className="p-1.5 rounded-lg text-[#929B9B] hover:text-[#F5F7F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#929B9B] leading-relaxed">
              Date: <strong className="text-[#F5F7F7]">{correctingRecord.attendanceDate}</strong> · Entry at{' '}
              <span className="font-mono text-[#F5F7F7]">
                {formatClockTime(correctingRecord.checkInTimestamp)}
              </span>
              . Confirm your exit time to calculate the exact duration.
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
              {resolvePreview.invalid ? (
                <p className="mt-1.5 text-[11px] text-red-400">
                  Exit time must be after your entry time ({formatClockTime(correctingRecord.checkInTimestamp)}). Check AM/PM.
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] text-[#929B9B]">
                  Calculated study time:{' '}
                  <strong className="text-[#F5F7F7] font-mono">
                    {formatDurationShort(resolvePreview.netSeconds)}
                  </strong>{' '}
                  ·{' '}
                  <span className={getCategoryStyle(resolvePreview.category).text}>
                    {getDurationCategoryLabel(resolvePreview.category, db.attendanceSettings)}
                  </span>
                </p>
              )}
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
                  setSelectedDate(correctingRecord.attendanceDate);
                  setCorrectingRecord(null);
                  showToast('Marked closed without skewing averages.');
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-amber-500/40 text-xs font-medium text-amber-400"
              >
                Close (Keep PRESENT)
              </button>
              <button
                type="button"
                disabled={resolvePreview.invalid}
                onClick={() => {
                  onAuthorizeCorrection(
                    correctingRecord.attendanceId,
                    correctionTime,
                    correctionNote.trim() || 'Authorized manual exit correction'
                  );
                  setSelectedDate(correctingRecord.attendanceDate);
                  setCorrectingRecord(null);
                  showToast('Exit time corrected.');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Save Correction
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Add / Edit Attendance Modal */}
      {editorOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditorOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="mobile-sheet-enter w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#121719] border-t sm:border border-white/[0.12] px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4">
            <div className="sm:hidden w-10 h-1.5 bg-white/20 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#F5F7F7]">
                {editingId ? 'Edit Attendance Entry' : 'Add Manual Attendance'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-lg text-[#929B9B] hover:text-[#F5F7F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#929B9B] mb-1">Date</label>
                <input
                  type="date"
                  value={editDate}
                  max={today}
                  disabled={Boolean(editingId)}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7] disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">Entry Time</label>
                  <input
                    type="time"
                    value={editCheckIn}
                    onChange={(e) => setEditCheckIn(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">Exit Time</label>
                  <input
                    type="time"
                    value={editCheckOut}
                    disabled={editIsActiveToday}
                    onChange={(e) => setEditCheckOut(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7] disabled:opacity-40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#929B9B] mb-1">
                  Break Time (minutes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={720}
                  value={editBreakMins}
                  onChange={(e) => setEditBreakMins(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7]"
                />
              </div>

              {!editIsActiveToday && (
                <div className="text-[11px]">
                  {editorPreview.invalid ? (
                    <p className="text-red-400">{editorPreview.error}</p>
                  ) : (
                    <p className="text-[#929B9B]">
                      Net study time:{' '}
                      <strong className="text-[#F5F7F7] font-mono">
                        {formatDurationShort(editorPreview.netSeconds)}
                      </strong>
                      {editorPreview.category && (
                        <>
                          {' '}
                          ·{' '}
                          <span className={getCategoryStyle(editorPreview.category).text}>
                            {getDurationCategoryLabel(
                              editorPreview.category,
                              db.attendanceSettings
                            )}
                          </span>
                        </>
                      )}
                      {editorPreview.breakTooLong && (
                        <span className="text-amber-400"> (break exceeds total span)</span>
                      )}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs text-[#929B9B] mb-1">
                  Daily Study Note (optional)
                </label>
                <input
                  type="text"
                  value={editSessionNote}
                  onChange={(e) => setEditSessionNote(e.target.value)}
                  placeholder="e.g., Polity revision + 1 mock test"
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-[40px] px-4 rounded-xl bg-[#0D1012] text-xs text-[#929B9B]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!editDate || editorPreview.invalid}
                onClick={() => {
                  onSaveEntry({
                    attendanceId: editingId,
                    dateStr: editDate,
                    checkInHHMM: editCheckIn,
                    checkOutHHMM: editIsActiveToday ? null : editCheckOut,
                    breakMinutes: Math.max(0, Number(editBreakMins) || 0),
                    sessionNote: editSessionNote,
                  });
                  setSelectedDate(editDate);
                  setEditorOpen(false);
                  showToast(editingId ? 'Attendance updated.' : 'Manual entry saved.');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Save Entry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Monthly Goal & Library Seat/Fee Modal */}
      {goalModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setGoalModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="mobile-sheet-enter w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#121719] border-t sm:border border-white/[0.12] px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4">
            <div className="sm:hidden w-10 h-1.5 bg-white/20 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#F5F7F7]">
                Monthly Goal &amp; Library Seat
              </h3>
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                className="p-1.5 rounded-lg text-[#929B9B] hover:text-[#F5F7F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">
                    Monthly Target Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={goalDaysInput}
                    onChange={(e) => setGoalDaysInput(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">
                    Monthly Target Hours
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={450}
                    value={goalHoursInput}
                    onChange={(e) => setGoalHoursInput(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">
                    Library Name (optional)
                  </label>
                  <input
                    type="text"
                    value={libNameInput}
                    onChange={(e) => setLibNameInput(e.target.value)}
                    placeholder="e.g., Target Library"
                    className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">
                    Seat Number (optional)
                  </label>
                  <input
                    type="text"
                    value={seatInput}
                    onChange={(e) => setSeatInput(e.target.value)}
                    placeholder="e.g., A-42"
                    className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">
                    Monthly Fee ₹ (optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={feeInput}
                    onChange={(e) => setFeeInput(e.target.value)}
                    placeholder="e.g., 800"
                    className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">
                    Next Fee Due Date
                  </label>
                  <input
                    type="date"
                    value={feeDueInput}
                    onChange={(e) => setFeeDueInput(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                className="min-h-[40px] px-4 rounded-xl bg-[#0D1012] text-xs text-[#929B9B]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateAttendanceSettings({
                    ...db.attendanceSettings,
                    monthlyTargetDays: Math.min(31, Math.max(1, Number(goalDaysInput) || 24)),
                    monthlyTargetHours: Math.min(450, Math.max(1, Number(goalHoursInput) || 150)),
                    libraryName: libNameInput.trim() || undefined,
                    seatNumber: seatInput.trim() || undefined,
                    monthlyFeeAmount: feeInput ? Math.max(0, Number(feeInput) || 0) : undefined,
                    feeDueDate: feeDueInput || undefined,
                  });
                  setGoalModalOpen(false);
                  showToast('Monthly goal & library info saved.');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
