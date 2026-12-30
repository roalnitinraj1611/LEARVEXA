import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Briefcase,
  Calculator,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Clock,
  Droplets,
  Footprints,
  HeartPulse,
  LayoutGrid,
  ListChecks,
  Moon,
  Play,
  RotateCcw,
  ScanLine,
  Settings,
  Shield,
  SlidersHorizontal,
  TrendingUp,
  UserCheck,
  Zap,
} from 'lucide-react';
import {
  AppDatabaseState,
  DashboardCardId,
  ExamRecord,
  NavSection,
} from '../../core/types';
import {
  DEFAULT_DASHBOARD_CARD_ORDER,
  calculateDisciplineScore,
  formatMinutesAsHours,
  getCurrentDayOfWeek,
  getTodayDateStr,
} from '../../core/storage';
import { getDailyQuote } from '../../core/quotes';
import {
  computeAttendanceMetrics,
  formatDurationSeconds,
  getDurationCategoryLabel,
} from '../../core/attendanceEngine';
import { getEnabledMainModules } from '../../core/moduleControls';
import { summarizeVitalDay } from '../../core/vitalEngine';
import { computeStudyPlanAnalytics } from '../../core/studyPlanEngine';
import { getNextAlarmOccurrence } from '../../core/alarmUtils';
import { getTodayDateKey } from '../../core/focusLockEngine';
import { getRingtoneInfo } from '../../core/alarmAudioEngine';
import { partitionExams } from '../../core/examTracker';
import { UpcomingExamWidget } from '../exam/UpcomingExamWidget';
import { ExamFormModal } from '../exam/ExamFormModal';
import { ExamDetailsModal } from '../exam/ExamDetailsModal';
import {
  computeDailyStreak,
  getLocalDateStr,
  loadCalcSpeedState,
} from '../calcspeed/calcSpeedStorage';

interface DashboardViewProps {
  db: AppDatabaseState;
  activeFocusState: {
    isRunning: boolean;
    remainingSeconds: number;
    subjectName: string;
    studyTarget: string;
  } | null;
  onNavigate: (section: NavSection) => void;
  onOpenExamTracker: (initialTab?: 'upcoming' | 'history') => void;
  onSaveExam: (exam: ExamRecord) => void;
  onDeleteExam: (examId: string) => void;
  onQuickStartFocus: () => void;
  onLibraryCheckIn: () => void;
  onLibraryCheckOut: () => void;
  onToggleAlarm: (alarmId: string) => void;
  onUpdateCardOrder: (order: DashboardCardId[]) => void;
  onToggleDistractionLess?: () => void;
}

const SECTION_LABELS: Record<DashboardCardId, string> = {
  primary_kpis: 'Primary Overview & KPIs',
  attendance_studyplan: 'Library Attendance & Study Plan Master',
  timetable_alarm_focus: 'Timetable, Smart Alarm & Focus Lock',
  upcoming_exam: 'Upcoming Exam Countdown',
  health_and_tools: 'Health Overview, Job Utility & Quick Tools',
  analytics_and_shortcuts: 'Daily Performance Analytics & Quotes',
};

function formatEpochClock(ts: number | null | undefined): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  db,
  activeFocusState,
  onNavigate,
  onOpenExamTracker,
  onSaveExam,
  onDeleteExam,
  onQuickStartFocus,
  onLibraryCheckIn,
  onLibraryCheckOut,
  onToggleAlarm,
  onUpdateCardOrder,
  onToggleDistractionLess,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [showSecondaryInCalm, setShowSecondaryInCalm] = useState(false);
  const [examFormOpen, setExamFormOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamRecord | null>(null);
  const [detailsExam, setDetailsExam] = useState<ExamRecord | null>(null);

  // Calm tick (1s when library checked-in timer is running, otherwise 15s)
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const today = getTodayDateStr();
  const currentMonthPrefix = today.slice(0, 7);
  const currentDayOfWeek = getCurrentDayOfWeek();
  const quote = getDailyQuote();
  const calcSpeedSummary = useMemo(() => {
    const cs = loadCalcSpeedState();
    const csToday = getLocalDateStr();
    const todaySolved = cs.dailyQuestionCounts[csToday] || 0;
    const streak = computeDailyStreak(cs.activeDayDates).currentStreak;
    return {
      todaySolved,
      dailyGoal: cs.dailyGoal,
      streak,
      wrongCount: cs.wrongNotebook.length,
    };
  }, []);

  const now = new Date(nowMs);
  const hour = now.getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const liveClockStr = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  // Library Attendance metrics (live + monthly summary)
  const attendanceMetrics = computeAttendanceMetrics(
    db.libraryAttendance,
    db.attendanceSettings,
    nowMs
  );
  const attToday = attendanceMetrics.todayRecord;
  const attActive = attToday !== null && attToday.checkOutTimestamp === null;
  const attLiveSecs = attToday
    ? attActive
      ? Math.max(0, Math.floor((nowMs - attToday.checkInTimestamp) / 1000))
      : attToday.durationSeconds
    : 0;
  const monthlyAttendance = db.libraryAttendance.filter((r) =>
    r.attendanceDate.startsWith(currentMonthPrefix)
  );
  const monthlyPresentDays = monthlyAttendance.length;
  const monthlyLibrarySeconds = monthlyAttendance.reduce((acc, r) => {
    if (r.attendanceDate === today && attActive) return acc + attLiveSecs;
    return acc + r.durationSeconds;
  }, 0);

  // Study records & targets
  const visibleRecords = db.preferences.showSampleBaseline
    ? db.analyticsRecords
    : db.analyticsRecords.filter((r) => !r.isSampleData);
  const todayRecord = visibleRecords.find((r) => r.date === today);
  const todayStudyMinutes = todayRecord?.studyMinutes ?? 0;
  const targetMinutes = db.profile.dailyStudyTargetMinutes || 360;
  const targetCompletionPct = Math.min(
    100,
    Math.round((todayStudyMinutes / targetMinutes) * 100)
  );

  // Focus metrics
  const todayFocusSessions = db.focusSessions.filter(
    (s) => !s.isSampleData && getTodayDateKey(new Date(s.startTime).getTime()) === today
  );
  const completedFocusToday = todayFocusSessions.filter(
    (s) => s.status === 'completed'
  ).length;
  const completedFocusTotal = db.focusSessions.filter(
    (s) => !s.isSampleData && s.status === 'completed'
  ).length;
  const todayFocusMinutes = todayFocusSessions.reduce(
    (acc, s) => acc + (s.actualMinutes || 0),
    0
  );

  // Timetable today
  const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const todaySchedule = db.timetable
    .filter((t) => t.dayOfWeek === currentDayOfWeek || t.dayOfWeek === 'Daily')
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const completedTimetableToday = todaySchedule.filter(
    (t) => t.status === 'completed'
  ).length;
  const upcomingEntry =
    todaySchedule.find(
      (t) => t.status === 'pending' && t.endTime >= currentHHMM
    ) ||
    db.timetable
      .filter((t) => t.status === 'pending' && t.endTime >= currentHHMM)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))[0] ||
    db.timetable.find((t) => t.status === 'pending');
  const upcomingSubject = upcomingEntry
    ? db.subjects.find((s) => s.id === upcomingEntry.subjectId)
    : undefined;

  // Smart Alarm
  const enabledAlarms = db.alarms
    .filter((a) => a.enabled)
    .sort((a, b) => a.time.localeCompare(b.time));
  const nextOccurrence = getNextAlarmOccurrence(db.alarms, now);
  const nextAlarm = nextOccurrence?.alarm || db.alarms[0] || null;

  // Exam countdown synced with Exam Tracker (fallback to profile target date only if no exams saved)
  const { upcoming: upcomingExams } = partitionExams(db.exams || [], now);
  const nearestExamItem = upcomingExams[0] || null;
  const examDateMs = new Date(`${db.profile.examDate}T00:00:00`).getTime();
  const daysUntilExam = nearestExamItem
    ? nearestExamItem.countdown.daysRemaining
    : Math.max(0, Math.ceil((examDateMs - nowMs) / 86400000));

  // Active Study Plan Master metrics
  const savedPlans = db.studyPlans || [];
  const activePlan =
    savedPlans.find((p) => p.id === db.activeStudyPlanId) ||
    savedPlans[0] ||
    null;
  const planAnalytics = activePlan
    ? computeStudyPlanAnalytics(activePlan, today)
    : null;
  const activePlanToday = activePlan
    ? activePlan.days.find((d) => d.date === today) || activePlan.days[0]
    : null;
  const planTodayCompleted = activePlanToday
    ? activePlanToday.tasks.filter((t) => t.status === 'completed').length
    : 0;
  const planTodayPending = activePlanToday
    ? activePlanToday.tasks.filter((t) => t.status !== 'completed').length
    : 0;

  // Combined tasks completion % (Study Plan + Today's Timetable)
  const totalCombinedTasks =
    (activePlanToday?.tasks.length || 0) + todaySchedule.length;
  const completedCombinedTasks = planTodayCompleted + completedTimetableToday;
  const tasksCompletedPct =
    totalCombinedTasks > 0
      ? Math.round((completedCombinedTasks / totalCombinedTasks) * 100)
      : 0;

  // Weekly chart data (last 7 calendar days with real recorded study + library minutes)
  const weeklyDays = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(nowMs);
    d.setDate(d.getDate() - (6 - idx));
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${day}`;
    const rec = visibleRecords.find((r) => r.date === dateStr);
    const att = db.libraryAttendance.find((a) => a.attendanceDate === dateStr);
    const libMins = att
      ? Math.round(
          (dateStr === today && attActive ? attLiveSecs : att.durationSeconds) /
            60
        )
      : 0;
    return {
      date: dateStr,
      label: d.toLocaleDateString('en-US', { weekday: 'short' }),
      studyMinutes: rec?.studyMinutes ?? 0,
      libraryMinutes: libMins,
    };
  });
  const maxWeeklyMinutes = Math.max(
    targetMinutes,
    ...weeklyDays.map((d) => Math.max(d.studyMinutes, d.libraryMinutes)),
    60
  );
  const weeklyTotalStudyMins = weeklyDays.reduce(
    (acc, d) => acc + d.studyMinutes,
    0
  );
  const weeklyTotalLibMins = weeklyDays.reduce(
    (acc, d) => acc + d.libraryMinutes,
    0
  );

  // Discipline score
  const discipline = calculateDisciplineScore(
    db.analyticsRecords,
    db.focusSessions,
    targetMinutes,
    db.disciplineWeights,
    db.preferences.showSampleBaseline
  );

  // Health summary
  const vitalToday = summarizeVitalDay(db.vitalPro, today);
  const hydrationPct = Math.min(
    100,
    Math.round(
      (vitalToday.hydrationMl /
        Math.max(500, db.vitalPro.settings.dailyHydrationTargetMl || 2500)) *
        100
    )
  );
  const todayRuns = db.vitalPro.runs.filter((r) => r.date === today);
  const todayRunKm = todayRuns.reduce((acc, r) => acc + r.distanceKm, 0);

  // Today's Overall OS Progress (weighted strictly from real active targets)
  const progressFactors: number[] = [targetCompletionPct];
  if (totalCombinedTasks > 0) progressFactors.push(tasksCompletedPct);
  if (db.vitalPro.settings.dailyHydrationTargetMl > 0 && vitalToday.hydrationMl > 0) {
    progressFactors.push(hydrationPct);
  }
  const overallTodayPct = Math.round(
    progressFactors.reduce((a, b) => a + b, 0) / progressFactors.length
  );

  const cardOrder: DashboardCardId[] = (() => {
    const saved = Array.isArray(db.preferences.dashboardCardOrder)
      ? db.preferences.dashboardCardOrder.filter((id) =>
          DEFAULT_DASHBOARD_CARD_ORDER.includes(id)
        )
      : [];
    if (saved.length === 0) return DEFAULT_DASHBOARD_CARD_ORDER;
    const next = [...saved];
    if (!next.includes('upcoming_exam')) {
      const anchorIdx = next.indexOf('timetable_alarm_focus');
      const insertAt = anchorIdx >= 0 ? anchorIdx + 1 : Math.min(3, next.length);
      next.splice(insertAt, 0, 'upcoming_exam');
    }
    for (const id of DEFAULT_DASHBOARD_CARD_ORDER) {
      if (!next.includes(id)) next.push(id);
    }
    return next;
  })();

  const moveCard = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= cardOrder.length) return;
    const copy = [...cardOrder];
    const tmp = copy[idx];
    copy[idx] = copy[nextIdx];
    copy[nextIdx] = tmp;
    onUpdateCardOrder(copy);
  };

  const renderSection = (sectionId: DashboardCardId) => {
    switch (sectionId) {
      case 'primary_kpis':
        return (
          <div
            key={sectionId}
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
          >
            {/* Today's Study Hours */}
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#929B9B]">
                  Today&apos;s Study Time
                </span>
                <Clock className="w-4 h-4 text-[#00D68F]" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                  {formatMinutesAsHours(todayStudyMinutes)}
                </span>
                <span className="text-xs text-[#929B9B] font-mono tabular-nums">
                  / {formatMinutesAsHours(targetMinutes)} target
                </span>
              </div>
              <div className="mt-4 h-1.5 w-full rounded-full bg-[#0D1012] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#00D68F] transition-all duration-300"
                  style={{ width: `${targetCompletionPct}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-[#929B9B] tabular-nums">
                {targetCompletionPct}% daily target completion
              </p>
            </div>

            {/* Discipline Score / Active Focus */}
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#929B9B]">
                  {activeFocusState?.isRunning
                    ? 'Active Focus Session'
                    : 'Discipline Score'}
                </span>
                <TrendingUp className="w-4 h-4 text-[#00D68F]" />
              </div>
              {activeFocusState?.isRunning ? (
                <>
                  <div className="mt-3 text-2xl font-bold font-mono tabular-nums text-[#00D68F]">
                    {String(
                      Math.floor(activeFocusState.remainingSeconds / 60)
                    ).padStart(2, '0')}
                    :
                    {String(activeFocusState.remainingSeconds % 60).padStart(
                      2,
                      '0'
                    )}
                  </div>
                  <p className="mt-2 text-xs text-[#F5F7F7] truncate">
                    {activeFocusState.subjectName} ·{' '}
                    {activeFocusState.studyTarget}
                  </p>
                </>
              ) : (
                <>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                      {discipline.hasRecordedData
                        ? `${discipline.totalScore}`
                        : '—'}
                    </span>
                    <span className="text-xs text-[#929B9B] font-mono tabular-nums">
                      / 100
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#929B9B] tabular-nums">
                    {discipline.streakDays} day streak · Recorded activity
                  </p>
                </>
              )}
            </div>

            {/* Today's Overall OS Progress */}
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#929B9B]">
                  Today&apos;s Overall Progress
                </span>
                <CheckCircle2 className="w-4 h-4 text-[#438BFF]" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                  {overallTodayPct}%
                </span>
                <span className="text-xs text-[#929B9B] tabular-nums">
                  {totalCombinedTasks > 0
                    ? `${completedCombinedTasks}/${totalCombinedTasks} tasks`
                    : 'Study & goals'}
                </span>
              </div>
              <div className="mt-4 h-1.5 w-full rounded-full bg-[#0D1012] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#438BFF] transition-all duration-300"
                  style={{ width: `${overallTodayPct}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-[#929B9B] truncate">
                Study, plan tasks &amp; daily milestones
              </p>
            </div>

            {/* Exam Countdown */}
            <button
              type="button"
              onClick={() =>
                nearestExamItem
                  ? setDetailsExam(nearestExamItem.exam)
                  : onOpenExamTracker('upcoming')
              }
              className="text-left rounded-2xl bg-[#121719] border border-white/[0.08] p-5 hover:border-white/[0.16] transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#929B9B]">
                  {nearestExamItem ? nearestExamItem.exam.examName : 'Exam Countdown'}
                </span>
                <CalendarClock className="w-4 h-4 text-[#438BFF]" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                  {nearestExamItem
                    ? nearestExamItem.countdown.isToday
                      ? 'TODAY'
                      : daysUntilExam
                    : daysUntilExam}
                </span>
                <span className="text-xs text-[#929B9B]">
                  {nearestExamItem?.countdown.isToday
                    ? 'exam day'
                    : daysUntilExam === 1
                    ? 'day remaining'
                    : 'days remaining'}
                </span>
              </div>
              <p className="mt-2 text-xs text-[#929B9B] truncate">
                {nearestExamItem
                  ? `Exam Date: ${nearestExamItem.exam.examDate}`
                  : `Target: ${db.profile.examDate}`}
              </p>
            </button>
          </div>
        );

      case 'attendance_studyplan':
        return (
          <div
            key={sectionId}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
          >
            {/* B. Library Attendance Widget */}
            <div className="lg:col-span-6 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#00D68F]/12 border border-[#00D68F]/30 flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5 text-[#00D68F]" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-[#F5F7F7]">
                      Library Attendance
                    </h2>
                    <p className="text-xs text-[#929B9B]">
                      Status:{' '}
                      <strong
                        className={
                          attToday ? 'text-[#00D68F]' : 'text-[#929B9B]'
                        }
                      >
                        {attendanceMetrics.todayStatus}
                      </strong>
                      {attendanceMetrics.todayDurationCategory
                        ? ` · ${getDurationCategoryLabel(
                            attendanceMetrics.todayDurationCategory,
                            db.attendanceSettings
                          )}`
                        : ' · Mark attendance to start'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono tabular-nums font-semibold text-[#00D68F] shrink-0">
                  {attendanceMetrics.currentStreak}d streak
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/[0.06]">
                <div>
                  <div className="text-[11px] text-[#929B9B]">Current Duration</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#F5F7F7] mt-0.5">
                    {formatDurationSeconds(attLiveSecs)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#929B9B]">Entry Time</div>
                  <div className="text-sm font-mono tabular-nums text-[#F5F7F7] mt-0.5">
                    {formatEpochClock(attToday?.checkInTimestamp)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#929B9B]">Duration Category</div>
                  <div className="text-sm font-medium text-cyan-400 mt-0.5 truncate">
                    {attendanceMetrics.todayDurationCategory
                      ? getDurationCategoryLabel(
                          attendanceMetrics.todayDurationCategory,
                          db.attendanceSettings
                        )
                      : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#929B9B]">This Month</div>
                  <div className="text-sm font-mono tabular-nums text-[#438BFF] mt-0.5">
                    {monthlyPresentDays}d ·{' '}
                    {(monthlyLibrarySeconds / 3600).toFixed(1)}h
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {!attToday && (
                  <button
                    type="button"
                    onClick={onLibraryCheckIn}
                    className="min-h-[44px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold hover:bg-[#00C07F] whitespace-nowrap"
                  >
                    Mark Attendance
                  </button>
                )}
                {attActive && (
                  <button
                    type="button"
                    onClick={onLibraryCheckOut}
                    className="min-h-[44px] px-4 rounded-xl bg-[#171D20] border border-[#438BFF]/50 text-xs font-semibold text-[#F5F7F7] hover:border-[#438BFF] whitespace-nowrap"
                  >
                    Check Out
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('attendance')}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7] whitespace-nowrap ml-auto inline-flex items-center gap-1"
                >
                  Open Attendance <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* C. Study Plan Master Widget */}
            <div className="lg:col-span-6 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#438BFF]/12 border border-[#438BFF]/30 flex items-center justify-center shrink-0">
                    <ListChecks className="w-5 h-5 text-[#438BFF]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-[#F5F7F7] truncate">
                      Study Plan Master
                    </h2>
                    <p className="text-xs text-[#929B9B] truncate">
                      {activePlan
                        ? `${activePlan.title} · Day ${activePlanToday?.dayNumber ?? 1} of ${activePlan.totalDays}`
                        : 'No active study plan saved yet'}
                    </p>
                  </div>
                </div>
                {planAnalytics && (
                  <span className="text-xs font-mono tabular-nums font-semibold text-[#00D68F] shrink-0">
                    {planAnalytics.completionRatePercent}% overall
                  </span>
                )}
              </div>

              {activePlan && planAnalytics && activePlanToday ? (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#929B9B]">
                      <span>
                        Day {activePlanToday.dayNumber}:{' '}
                        <strong className="text-[#F5F7F7]">
                          {activePlanToday.dayTarget}
                        </strong>
                      </span>
                      <span className="font-mono tabular-nums shrink-0 ml-2">
                        {(planAnalytics.totalCompletedMinutes / 60).toFixed(1)}h
                        / {(planAnalytics.totalPlannedMinutes / 60).toFixed(1)}h
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#0D1012] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#00D68F]"
                        style={{
                          width: `${planAnalytics.completionRatePercent}%`,
                        }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#929B9B]">
                      <span className="font-mono tabular-nums text-[#00D68F]">
                        {planTodayCompleted} completed today
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {planTodayPending} pending today
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">
                        {activePlanToday.tasks
                          .slice(0, 2)
                          .map((t) => t.subjectName)
                          .join(', ') || 'No tasks for this day'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[#929B9B]">
                      {savedPlans.length} saved plan
                      {savedPlans.length === 1 ? '' : 's'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('study-plan')}
                      className="min-h-[44px] px-4 rounded-xl bg-[#438BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      Open Study Plan <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-3 pt-1">
                  <p className="text-xs text-[#929B9B]">
                    Create a 15, 30, 50, 60, 90, or custom-day study roadmap
                    with structured templates, task checklists, and PDF export.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('study-plan')}
                    className="min-h-[44px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    Create First Study Plan{' '}
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        );

      case 'timetable_alarm_focus':
        return (
          <div
            key={sectionId}
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch"
          >
            {/* D. Timetable Widget */}
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#438BFF]" />
                    <h2 className="text-sm font-semibold text-[#F5F7F7]">
                      Today&apos;s Timetable ({currentDayOfWeek})
                    </h2>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#929B9B]">
                    {completedTimetableToday}/{todaySchedule.length} done
                  </span>
                </div>

                {upcomingEntry ? (
                  <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#929B9B]">
                      <span>{upcomingSubject?.name || 'Study Block'}</span>
                      <span className="font-mono tabular-nums text-[#F5F7F7]">
                        {upcomingEntry.startTime} – {upcomingEntry.endTime}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#F5F7F7] truncate">
                      {upcomingEntry.title}
                    </p>
                    <p className="text-xs text-[#929B9B] truncate">
                      {upcomingEntry.studyTarget}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[#929B9B] pt-2 border-t border-white/[0.06]">
                    No pending timetable blocks for {currentDayOfWeek}. Add
                    study slots in Timetable.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('timetable')}
                className="min-h-[42px] w-full rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:border-[#438BFF]/50 flex items-center justify-center gap-1"
              >
                Full Timetable <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* E. Smart Alarm Widget */}
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlarmClock className="w-4 h-4 text-[#438BFF]" />
                    <h2 className="text-sm font-semibold text-[#F5F7F7]">
                      Smart Alarm
                    </h2>
                  </div>
                  <span className="text-xs text-[#929B9B] font-mono tabular-nums">
                    {enabledAlarms.length} active
                  </span>
                </div>

                {nextAlarm ? (
                  <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                          {nextAlarm.time}
                        </span>
                        {nextOccurrence && (
                          <span className="text-[11px] font-medium text-[#00D68F]">
                            {nextOccurrence.countdownLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#929B9B] truncate">
                        {nextAlarm.label} ·{' '}
                        {getRingtoneInfo(
                          nextAlarm.soundId,
                          nextAlarm.customRingtoneName
                        ).name}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleAlarm(nextAlarm.id)}
                      className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold border shrink-0 ${
                        nextAlarm.enabled
                          ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                          : 'bg-[#0D1012] border-white/[0.1] text-[#929B9B]'
                      }`}
                    >
                      {nextAlarm.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-[#929B9B] pt-2 border-t border-white/[0.06]">
                    No wake-up alarms configured yet. Set a math or QR
                    wake-up alarm.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('alarm')}
                className="min-h-[42px] w-full rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:border-[#438BFF]/50 flex items-center justify-center gap-1"
              >
                Manage Alarms <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* F. Focus Lock Widget */}
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#00D68F]" />
                    <h2 className="text-sm font-semibold text-[#F5F7F7]">
                      Focus Lock
                    </h2>
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      activeFocusState?.isRunning
                        ? 'text-[#00D68F]'
                        : 'text-[#929B9B]'
                    }`}
                  >
                    {activeFocusState?.isRunning ? 'Session Active' : 'Ready'}
                  </span>
                </div>

                <div className="pt-2 border-t border-white/[0.06] grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-[11px] text-[#929B9B]">
                      Today Focus
                    </div>
                    <div className="text-lg font-bold font-mono tabular-nums text-[#F5F7F7]">
                      {formatMinutesAsHours(todayFocusMinutes)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#929B9B]">
                      Sessions Done
                    </div>
                    <div className="text-lg font-bold font-mono tabular-nums text-[#00D68F]">
                      {completedFocusToday}{' '}
                      <span className="text-xs font-normal text-[#929B9B]">
                        ({completedFocusTotal} total)
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onQuickStartFocus}
                className="min-h-[42px] w-full rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold hover:bg-[#00C07F] flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {activeFocusState?.isRunning
                  ? 'Resume Active Lock'
                  : 'Start Focus Session'}
              </button>
            </div>
          </div>
        );

      case 'upcoming_exam':
        return (
          <UpcomingExamWidget
            key={sectionId}
            exams={db.exams || []}
            now={now}
            onViewAllExams={(initialTab) => onOpenExamTracker(initialTab)}
            onAddExam={() => {
              setEditingExam(null);
              setExamFormOpen(true);
            }}
            onEditExam={(exam) => {
              setEditingExam(exam);
              setExamFormOpen(true);
            }}
            onViewDetails={(exam) => setDetailsExam(exam)}
          />
        );

      case 'health_and_tools':
        return (
          <div key={sectionId} className="space-y-5">
            {/* G. Health Overview Widget */}
            <div className="rounded-2xl bg-[#121719] border border-cyan-500/30 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/12 border border-cyan-500/30 flex items-center justify-center shrink-0">
                    <HeartPulse className="w-5 h-5 text-cyan-400" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-[#F5F7F7]">
                      Health &amp; Wellness Overview
                    </h2>
                    <p className="text-xs text-[#929B9B]">
                      Activity, running &amp; walking, hydration, sleep &amp;
                      recovery inside LEARVEXA
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('health')}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0D1012] border border-cyan-500/40 text-cyan-400 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto hover:bg-[#171D20]"
                >
                  Open Health <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-white/[0.06]">
                <div className="p-3 rounded-xl bg-[#0D1012]">
                  <div className="text-[11px] text-[#929B9B]">
                    Today Activity
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#F5F7F7] mt-0.5">
                    {vitalToday.activeMinutes}m
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0D1012]">
                  <div className="flex items-center gap-1 text-[11px] text-[#929B9B]">
                    <Footprints className="w-3 h-3 text-cyan-400" /> Run / Walk
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#F5F7F7] mt-0.5">
                    {todayRuns.length > 0
                      ? `${todayRunKm.toFixed(1)} km`
                      : 'No logs today'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0D1012]">
                  <div className="flex items-center gap-1 text-[11px] text-[#929B9B]">
                    <Droplets className="w-3 h-3 text-[#438BFF]" /> Hydration
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#F5F7F7] mt-0.5">
                    {vitalToday.hydrationMl} ml{' '}
                    <span className="text-xs font-normal text-[#929B9B]">
                      ({hydrationPct}%)
                    </span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0D1012]">
                  <div className="flex items-center gap-1 text-[11px] text-[#929B9B]">
                    <Moon className="w-3 h-3 text-cyan-400" /> Sleep
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#F5F7F7] mt-0.5">
                    {vitalToday.sleepMinutes > 0
                      ? formatMinutesAsHours(vitalToday.sleepMinutes)
                      : 'Not logged'}
                  </div>
                </div>
              </div>
            </div>

            {/* Calculation Speed Master Card */}
            {getEnabledMainModules(db.preferences).has('calc-speed') && (
              <div className="rounded-2xl bg-[#121719] border border-[#00D68F]/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/35 flex items-center justify-center shrink-0">
                    <Zap className="w-5 h-5 text-[#00D68F]" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#929B9B]">
                      <span className="font-semibold text-[#F5F7F7]">
                        Calculation Speed Master
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>16 Topics · 4 Levels</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-[#00D68F]">
                        {calcSpeedSummary.todaySolved}/{calcSpeedSummary.dailyGoal} today
                      </span>
                      {calcSpeedSummary.streak > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-amber-300">
                            {calcSpeedSummary.streak}d streak
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#929B9B]">
                      Timed mental math drills, Daily 100 challenge, shortcuts,
                      and mistake revision notebook.
                      {calcSpeedSummary.wrongCount > 0
                        ? ` (${calcSpeedSummary.wrongCount} mistakes queued)`
                        : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('calc-speed')}
                  className="min-h-[44px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold hover:bg-[#00C07F] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  Start Drill
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Restored Government Job Utility Center Card */}
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#438BFF]/12 border border-[#438BFF]/30 flex items-center justify-center shrink-0">
                  <Briefcase className="w-5 h-5 text-[#438BFF]" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#929B9B]">
                    <span className="font-medium text-[#F5F7F7]">
                      Government Job Utility Center
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>12 Offline Tools</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-[#00D68F]">
                      {db.resumeProfiles.length} resume ·{' '}
                      {db.jobDocuments.length} doc(s)
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#929B9B]">
                    Resume Builder, Photo &amp; Signature Resizer, KB
                    Compressor, A4 Sheet Maker, DOCX-to-PDF, PDF Tools, and
                    Document Vault.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('job-utility')}
                className="min-h-[44px] px-4 rounded-xl bg-[#438BFF] text-white text-xs font-semibold hover:bg-[#3478EB] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                Open Job Utility Center
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* H. Quick Tools & App Shortcuts */}
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#F5F7F7]">
                Quick Tools &amp; Modules
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
                {(
                  [
                    { id: 'focus', label: 'Focus Lock', icon: Shield },
                    { id: 'study-plan', label: 'Study Plan', icon: ListChecks },
                    { id: 'timetable', label: 'Timetable', icon: Calendar },
                    { id: 'attendance', label: 'Attendance', icon: UserCheck },
                    { id: 'alarm', label: 'Smart Alarm', icon: AlarmClock },
                    { id: 'calc-speed', label: 'Speed Math', icon: Zap },
                    { id: 'omr', label: 'OMR Sheet', icon: CheckSquare },
                    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
                    { id: 'calculator', label: 'Calculator', icon: Calculator },
                    { id: 'pdf', label: `PDFs (${db.pdfDocuments.length})`, icon: BookOpen },
                    { id: 'scanner', label: 'Doc Scanner', icon: ScanLine },
                    { id: 'job-utility', label: 'Job Tools', icon: Briefcase },
                    { id: 'health', label: 'Health', icon: HeartPulse },
                    { id: 'settings', label: 'Settings', icon: Settings },
                  ] as Array<{
                    id: NavSection;
                    label: string;
                    icon: React.FC<{ className?: string }>;
                  }>
                ).filter((tool) => getEnabledMainModules(db.preferences).has(tool.id)).map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onNavigate(tool.id)}
                      className="min-h-[44px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] hover:border-[#00D68F]/50 text-xs font-medium text-[#F5F7F7] flex items-center gap-2 transition-colors"
                    >
                      <Icon className="w-4 h-4 text-[#00D68F] shrink-0" />
                      <span className="truncate">{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );

      case 'analytics_and_shortcuts':
        return (
          <div
            key={sectionId}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
          >
            {/* I. Daily Performance Analytics & Weekly Comparison */}
            <div className="lg:col-span-7 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-[#F5F7F7]">
                    Daily Performance &amp; Weekly Comparison
                  </h2>
                  <p className="text-xs text-[#929B9B] mt-0.5">
                    7-day recorded study (emerald) vs. library hours (blue)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('analytics')}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center gap-1 whitespace-nowrap"
                >
                  Full Analytics
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#00D68F]" />
                </button>
              </div>

              {/* 4 Mini Comparison Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#0D1012]">
                  <div className="text-[#929B9B]">Planned vs Actual</div>
                  <div className="font-mono font-bold tabular-nums text-[#F5F7F7] mt-1">
                    {formatMinutesAsHours(todayStudyMinutes)} /{' '}
                    {formatMinutesAsHours(targetMinutes)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0D1012]">
                  <div className="text-[#929B9B]">Tasks Done</div>
                  <div className="font-mono font-bold tabular-nums text-[#00D68F] mt-1">
                    {totalCombinedTasks > 0 ? `${tasksCompletedPct}%` : '—'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0D1012]">
                  <div className="text-[#929B9B]">7d Study Total</div>
                  <div className="font-mono font-bold tabular-nums text-[#F5F7F7] mt-1">
                    {(weeklyTotalStudyMins / 60).toFixed(1)}h
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0D1012]">
                  <div className="text-[#929B9B]">7d Library Total</div>
                  <div className="font-mono font-bold tabular-nums text-[#438BFF] mt-1">
                    {(weeklyTotalLibMins / 60).toFixed(1)}h
                  </div>
                </div>
              </div>

              {weeklyTotalStudyMins === 0 && weeklyTotalLibMins === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-sm text-[#929B9B]">
                    No study or library hours recorded in the last 7 days yet.
                    Start a Focus Lock or Library session to plot real progress.
                  </p>
                </div>
              ) : (
                <div className="mt-2 grid grid-cols-7 gap-2 sm:gap-3 items-end h-40 pt-2">
                  {weeklyDays.map((rec) => {
                    const studyH = Math.max(
                      rec.studyMinutes > 0 ? 8 : 2,
                      Math.round((rec.studyMinutes / maxWeeklyMinutes) * 100)
                    );
                    const libH = Math.max(
                      rec.libraryMinutes > 0 ? 8 : 2,
                      Math.round((rec.libraryMinutes / maxWeeklyMinutes) * 100)
                    );
                    const isToday = rec.date === today;
                    return (
                      <div
                        key={rec.date}
                        className="flex flex-col items-center h-full justify-end gap-1.5"
                      >
                        <span className="text-[10px] font-mono tabular-nums text-[#929B9B]">
                          {(
                            Math.max(rec.studyMinutes, rec.libraryMinutes) / 60
                          ).toFixed(1)}
                          h
                        </span>
                        <div className="w-full max-w-[40px] flex-1 flex items-end justify-center gap-1 bg-[#0D1012] rounded-lg p-1">
                          <div
                            className="w-1/2 rounded-sm bg-[#00D68F]"
                            style={{ height: `${studyH}%` }}
                            title={`${rec.date} Study: ${rec.studyMinutes}m`}
                          />
                          <div
                            className="w-1/2 rounded-sm bg-[#438BFF]"
                            style={{ height: `${libH}%` }}
                            title={`${rec.date} Library: ${rec.libraryMinutes}m`}
                          />
                        </div>
                        <span
                          className={`text-[11px] font-medium ${
                            isToday ? 'text-[#00D68F]' : 'text-[#929B9B]'
                          }`}
                        >
                          {rec.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Column: Offline PDF Summary & Daily Focus Principle */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-[#F5F7F7]">
                      Offline PDF Library
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('pdf')}
                      className="text-xs font-medium text-[#00D68F] hover:underline"
                    >
                      Open Reader
                    </button>
                  </div>
                  <p className="mt-3 text-sm text-[#929B9B]">
                    {db.pdfDocuments.length === 0
                      ? 'No local PDFs imported yet. Import study textbooks for offline reading and notes.'
                      : `${db.pdfDocuments.length} PDF${db.pdfDocuments.length === 1 ? '' : 's'} saved offline with page progress & highlights.`}
                  </p>
                </div>

                {db.pdfDocuments.length > 0 && (
                  <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                    {db.pdfDocuments.slice(0, 3).map((doc) => (
                      <div
                        key={doc.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-medium text-[#F5F7F7] truncate">
                          {doc.title}
                        </span>
                        <span className="font-mono tabular-nums text-[#929B9B] shrink-0">
                          {doc.totalPages}p
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-[#0D1012] border border-white/[0.08] p-5">
                <p className="text-xs text-[#929B9B]">Daily Focus Principle</p>
                <blockquote className="mt-2 text-sm leading-relaxed text-[#F5F7F7]">
                  &ldquo;{quote.text}&rdquo;
                </blockquote>
                <p className="mt-2 text-xs text-[#929B9B]">— {quote.author}</p>
              </div>
            </div>
          </div>
        );
    }
  };

  const isCalmMode = db.preferences.distractionLessMode !== false;

  return (
    <div className="space-y-6 pb-8">
      {/* A. Premium Calm Study Header & Primary Focus Lock CTA */}
      <div className="premium-hero-surface rounded-3xl border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#929B9B]">
            <span>{formattedDate}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums font-semibold text-[#00D68F]">
              {liveClockStr}
            </span>
          </div>
          <h1 className="text-2xl sm:text-[32px] font-bold tracking-[-0.03em] leading-tight text-[#F5F7F7]">
            {greeting}, {db.profile.fullName.split(' ')[0]}
          </h1>
          <p className="text-sm text-[#929B9B] max-w-xl">
            {db.profile.examGoal}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onToggleDistractionLess && (
            <button
              type="button"
              onClick={onToggleDistractionLess}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors active:scale-[0.98] ${
                isCalmMode
                  ? 'bg-[#00D68F]/10 border-[#00D68F]/30 text-[#00D68F]'
                  : 'bg-[#0D1012]/80 border-white/[0.1] text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{isCalmMode ? 'Pure Focus View' : 'Full Dashboard'}</span>
            </button>
          )}

          {!isCalmMode && (
            <button
              type="button"
              onClick={() => setCustomizeOpen((v) => !v)}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#0D1012]/80 border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:border-white/[0.2] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98]"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#929B9B]" />
              <span>{customizeOpen ? 'Done Layout' : 'Arrange Cards'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('pdf')}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#0D1012]/80 border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98]"
          >
            <BookOpen className="w-4 h-4 text-[#438BFF]" />
            <span>PDF Reader</span>
          </button>

          <button
            type="button"
            onClick={onQuickStartFocus}
            className="premium-cta min-h-[44px] px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {activeFocusState?.isRunning
                ? 'Resume Focus Lock'
                : 'Start Focus Lock'}
            </span>
          </button>
        </div>
      </div>

      {isCalmMode ? (
        <div className="space-y-6">
          {/* Calm 3-Metric Study Strip with Circular Target Ring */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
            <div className="min-w-0 overflow-hidden rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="text-xs font-medium text-[#929B9B] truncate">
                  Today&apos;s Study Focus
                </div>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-2xl font-bold font-mono tabular-nums text-[#F5F7F7] whitespace-nowrap">
                    {formatMinutesAsHours(todayStudyMinutes)}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#929B9B] whitespace-nowrap">
                    / {formatMinutesAsHours(targetMinutes)}
                  </span>
                </div>
                <p className="text-[11px] text-[#929B9B] tabular-nums whitespace-nowrap">
                  {targetCompletionPct}% of daily goal
                </p>
              </div>
              <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
                <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
                  <circle
                    cx="28"
                    cy="28"
                    r="23"
                    fill="none"
                    stroke="rgba(148,163,184,0.16)"
                    strokeWidth="4.5"
                  />
                  <circle
                    cx="28"
                    cy="28"
                    r="23"
                    fill="none"
                    stroke="#00D68F"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 23}
                    strokeDashoffset={
                      2 * Math.PI * 23 * (1 - Math.min(100, Math.max(0, targetCompletionPct)) / 100)
                    }
                    className="transition-all duration-500"
                  />
                </svg>
                <span className="absolute text-[11px] font-bold font-mono tabular-nums text-[#F5F7F7]">
                  {targetCompletionPct}%
                </span>
              </div>
            </div>

            <div className="min-w-0 overflow-hidden rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2 text-xs text-[#929B9B] min-w-0">
                <span className="truncate">Library Attendance</span>
                <span className="font-mono tabular-nums text-[#00D68F] whitespace-nowrap shrink-0">
                  {attendanceMetrics.currentStreak}d streak
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0">
                <div className="min-w-0">
                  <div className="text-lg font-bold font-mono tabular-nums text-[#F5F7F7] leading-tight whitespace-nowrap">
                    {attToday ? formatDurationSeconds(attLiveSecs) : 'Not Checked In'}
                  </div>
                  <div className="text-[11px] text-[#929B9B] mt-0.5 truncate">
                    {attActive ? 'In library now' : attToday ? 'Completed today' : 'Tap to check in'}
                  </div>
                </div>
                {!attToday ? (
                  <button
                    type="button"
                    onClick={onLibraryCheckIn}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Check In
                  </button>
                ) : attActive ? (
                  <button
                    type="button"
                    onClick={onLibraryCheckOut}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-semibold text-[#F5F7F7] whitespace-nowrap shrink-0"
                  >
                    Check Out
                  </button>
                ) : null}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                nearestExamItem
                  ? setDetailsExam(nearestExamItem.exam)
                  : onOpenExamTracker('upcoming')
              }
              className="min-w-0 overflow-hidden md:col-span-2 xl:col-span-1 text-left rounded-2xl bg-[#121719] border border-white/[0.08] hover:border-white/[0.16] p-5 flex flex-col justify-between gap-2 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#929B9B] min-w-0">
                <span className="truncate">
                  {nearestExamItem ? nearestExamItem.exam.examName : 'Next Exam'}
                </span>
                <CalendarClock className="w-4 h-4 text-[#438BFF] shrink-0" />
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#F5F7F7] whitespace-nowrap">
                {nearestExamItem?.countdown.isToday ? 'TODAY' : `${daysUntilExam}d left`}
              </div>
              <div className="text-[11px] text-[#929B9B] truncate">
                {nearestExamItem
                  ? `Exam: ${nearestExamItem.exam.examDate}`
                  : `Goal date: ${db.profile.examDate}`}
              </div>
            </button>
          </div>

          {/* Calm 2-Column Core Execution: Next Block + Active Study Plan */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-6 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#F5F7F7]">
                    Next Focus Block ({currentDayOfWeek})
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-[#929B9B]">
                    {completedTimetableToday}/{todaySchedule.length} done
                  </span>
                </div>
                {upcomingEntry ? (
                  <div className="pt-2 border-t border-white/[0.06] space-y-1">
                    <div className="flex items-center justify-between text-xs text-[#929B9B]">
                      <span>{upcomingSubject?.name || 'General Study'}</span>
                      <span className="font-mono tabular-nums text-[#00D68F]">
                        {upcomingEntry.startTime} – {upcomingEntry.endTime}
                      </span>
                    </div>
                    <p className="text-base font-semibold text-[#F5F7F7] truncate">
                      {upcomingEntry.title}
                    </p>
                    <p className="text-xs text-[#929B9B] truncate">
                      {upcomingEntry.studyTarget}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[#929B9B] pt-2 border-t border-white/[0.06]">
                    No pending timetable slots today. Start Focus Lock anytime or configure automatic lock windows.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onQuickStartFocus}
                  className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Shield className="w-3.5 h-3.5" />
                  Open Focus Lock
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('timetable')}
                  className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7] ml-auto"
                >
                  Timetable
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#F5F7F7]">
                    Active Study Plan
                  </h2>
                  {planAnalytics && (
                    <span className="text-xs font-mono tabular-nums text-[#00D68F]">
                      {planAnalytics.completionRatePercent}% complete
                    </span>
                  )}
                </div>
                {activePlan && activePlanToday ? (
                  <div className="pt-2 border-t border-white/[0.06] space-y-2">
                    <p className="text-xs text-[#929B9B]">
                      {activePlan.title} · Day {activePlanToday.dayNumber}
                    </p>
                    <p className="text-sm font-semibold text-[#F5F7F7]">
                      {activePlanToday.dayTarget}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-[#929B9B]">
                      {planTodayCompleted} completed · {planTodayPending} pending today
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[#929B9B] pt-2 border-t border-white/[0.06]">
                    Create a calm day-by-day study roadmap in Study Plan Master to see today&apos;s exact checklist here.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('alarm')}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
                >
                  {nextAlarm ? `Alarm ${nextAlarm.time}` : 'Smart Alarm'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('study-plan')}
                  className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:border-[#438BFF]/40"
                >
                  Open Study Plan
                </button>
              </div>
            </div>
          </div>

          {/* Quiet Toggle for Secondary Workspace Modules */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowSecondaryInCalm((v) => !v)}
              className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-4 text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7] flex items-center justify-between"
            >
              <span>
                {showSecondaryInCalm
                  ? 'Hide Secondary Modules (Health, Job Utility, Weekly Analytics)'
                  : 'Show Secondary Modules (Health, Job Utility, Weekly Analytics)'}
              </span>
              <ArrowDown
                className={`w-4 h-4 transition-transform ${
                  showSecondaryInCalm ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showSecondaryInCalm && (
              <div className="mt-5 space-y-6">
                {renderSection('health_and_tools')}
                {renderSection('analytics_and_shortcuts')}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Rearrange Dashboard Sections Panel */}
          {customizeOpen && (
            <div className="rounded-2xl bg-[#121719] border border-[#00D68F]/40 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4 text-[#00D68F]" />
                  <h2 className="text-sm font-semibold text-[#F5F7F7]">
                    Rearrange Dashboard Sections
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateCardOrder([...DEFAULT_DASHBOARD_CARD_ORDER])}
                  className="text-xs font-medium text-[#438BFF] hover:underline inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Default Order
                </button>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {cardOrder.map((cardId, idx) => (
                  <div
                    key={cardId}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <span className="text-xs font-medium text-[#F5F7F7]">
                      {idx + 1}. {SECTION_LABELS[cardId]}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveCard(idx, -1)}
                        aria-label={`Move ${SECTION_LABELS[cardId]} up`}
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#F5F7F7] disabled:opacity-35 active:scale-95 transition-transform"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === cardOrder.length - 1}
                        onClick={() => moveCard(idx, 1)}
                        aria-label={`Move ${SECTION_LABELS[cardId]} down`}
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#F5F7F7] disabled:opacity-35 active:scale-95 transition-transform"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Render Dashboard Control Center Sections in User-Configured Order */}
          {cardOrder.map((sectionId) => renderSection(sectionId))}
        </>
      )}

      {/* Quick Add / Edit Exam Modal */}
      <ExamFormModal
        open={examFormOpen}
        initialExam={editingExam}
        onClose={() => {
          setExamFormOpen(false);
          setEditingExam(null);
        }}
        onSave={onSaveExam}
      />

      {/* Quick View Exam Details Modal */}
      <ExamDetailsModal
        exam={detailsExam}
        now={now}
        onClose={() => setDetailsExam(null)}
        onEdit={(exam) => {
          setEditingExam(exam);
          setExamFormOpen(true);
        }}
        onMarkCompleted={(exam) =>
          onSaveExam({
            ...exam,
            status: 'Completed',
            updatedAt: new Date().toISOString(),
          })
        }
        onDelete={onDeleteExam}
        onOpenExamTracker={() => onOpenExamTracker('upcoming')}
      />
    </div>
  );
};
