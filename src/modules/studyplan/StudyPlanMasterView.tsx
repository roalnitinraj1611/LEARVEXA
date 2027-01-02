import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileDown,
  FolderKanban,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppDatabaseState,
  StudyPlan,
  StudyPlanDurationPreset,
  StudyPlanSubjectConfig,
  StudyPlanTask,
  StudyPlanTaskType,
} from '../../core/types';
import { getTodayDateStr } from '../../core/storage';
import { saveOrShareBlob } from '../../core/nativeAndroid';
import {
  SUBJECT_COLOR_PALETTE,
  autoRescheduleAllMissedTasks,
  computeStudyPlanAnalytics,
  exportStudyPlanToPdf,
  formatDayHeaderDate,
  formatShortDate,
  generateStructuredStudyPlan,
  getOverdueOrMissedTasks,
  rescheduleSingleTask,
  summarizeDayTarget,
} from '../../core/studyPlanEngine';
import { PlanSetupModal } from './PlanSetupModal';
import { DaySubjectModal } from './DaySubjectModal';
import { ProBadge } from '../../components/ProBadge';

interface StudyPlanMasterViewProps {
  db: AppDatabaseState;
  onSaveStudyPlan: (plan: StudyPlan, setActive?: boolean) => void;
  onDeleteStudyPlan: (planId: string) => void;
  onSelectActiveStudyPlan?: (planId: string | null) => void;
  onStartFocusTask?: (config: {
    subjectName: string;
    taskTitle: string;
    estimatedMinutes: number;
  }) => void;
}

type PlanTabId = 'plan' | 'missed' | 'progress';

function displayTaskType(t: StudyPlanTaskType): string {
  if (t === 'Concept') return 'Study';
  if (t === 'Mock Test') return 'Mock';
  return t;
}

function formatHoursCompact(minutes: number): string {
  const hrs = minutes / 60;
  return `${hrs.toFixed(minutes % 60 === 0 ? 0 : 1)}h`;
}

function resolveInitialDay(plan: StudyPlan | null, todayStr: string): number {
  if (!plan || plan.days.length === 0) return 1;
  const todayMatch = plan.days.find((d) => d.date === todayStr);
  return todayMatch ? todayMatch.dayNumber : plan.days[0].dayNumber;
}

export const StudyPlanMasterView: React.FC<StudyPlanMasterViewProps> = ({
  db,
  onSaveStudyPlan,
  onDeleteStudyPlan,
  onStartFocusTask,
}) => {
  const todayStr = getTodayDateStr();
  const plans = db.studyPlans || [];
  const activePlan =
    plans.find((p) => p.id === db.activeStudyPlanId) || plans[0] || null;

  const [activeTab, setActiveTab] = useState<PlanTabId>('plan');
  const [selectedDayNum, setSelectedDayNum] = useState<number>(() =>
    resolveInitialDay(activePlan, todayStr)
  );
  const [pdfExporting, setPdfExporting] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string>('');

  // Two-step popup flow:
  // 1) PlanSetupModal (pick duration + subjects)
  // 2) DaySubjectModal (assign subjects for Day 1, Day 2, ... Day N)
  const [showPlanSetupModal, setShowPlanSetupModal] = useState(false);
  const [setupDefaultDuration, setSetupDefaultDuration] =
    useState<StudyPlanDurationPreset>(30);
  const [dayModalOpen, setDayModalOpen] = useState(false);
  const [dayModalTargetNum, setDayModalTargetNum] = useState<number>(1);

  // Rename & inline delete confirmation
  const [renamingPlan, setRenamingPlan] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeletePlan, setConfirmDeletePlan] = useState(false);

  // Weekly review accordion
  const [expandedWeek, setExpandedWeek] = useState<number | null>(null);

  // Reschedule destination day per missed task
  const [targetDayMap, setTargetDayMap] = useState<Record<string, number>>({});

  // Sync selected day when plan changes
  useEffect(() => {
    setRenamingPlan(false);
    setConfirmDeletePlan(false);
    if (!activePlan) {
      setExpandedWeek(null);
      return;
    }
    const resolved = resolveInitialDay(activePlan, todayStr);
    setSelectedDayNum((prev) =>
      prev >= 1 && prev <= activePlan.totalDays ? prev : resolved
    );
    setExpandedWeek(Math.ceil(resolved / 7));
  }, [activePlan?.id]);

  const initialBuilderSubjects = useMemo<StudyPlanSubjectConfig[]>(() => {
    if (db.subjects.length > 0) {
      return db.subjects.map((s, idx) => ({
        name: s.name,
        color:
          s.accentColor ||
          SUBJECT_COLOR_PALETTE[idx % SUBJECT_COLOR_PALETTE.length],
        weightPercent: Math.round(100 / db.subjects.length),
      }));
    }
    return [];
  }, [db.subjects]);

  const analytics = useMemo(
    () => (activePlan ? computeStudyPlanAnalytics(activePlan, todayStr) : null),
    [activePlan, todayStr]
  );

  const missedEntries = useMemo(
    () => (activePlan ? getOverdueOrMissedTasks(activePlan, todayStr) : []),
    [activePlan, todayStr]
  );

  const currentDay = useMemo(() => {
    if (!activePlan) return null;
    return (
      activePlan.days.find((d) => d.dayNumber === selectedDayNum) ||
      activePlan.days[0] ||
      null
    );
  }, [activePlan, selectedDayNum]);

  const upcomingDays = useMemo(() => {
    if (!activePlan) return [];
    const future = activePlan.days.filter((d) => d.date >= todayStr);
    return future.length > 0 ? future : activePlan.days;
  }, [activePlan, todayStr]);

  const unplannedDays = useMemo(() => {
    if (!activePlan) return [];
    return activePlan.days.filter((d) => d.tasks.length === 0);
  }, [activePlan]);

  const firstUnplannedDay = unplannedDays[0]?.dayNumber ?? null;
  const todayPlanDay = activePlan?.days.find((d) => d.date === todayStr) || null;
  const tomorrowPlanDay = activePlan?.days.find(
    (d) =>
      d.dayNumber ===
      (todayPlanDay?.dayNumber ?? currentDay?.dayNumber ?? 1) + 1
  );

  const showNotice = (msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  const openNewPlanModal = (preset: StudyPlanDurationPreset = 30) => {
    setSetupDefaultDuration(preset);
    setShowPlanSetupModal(true);
  };

  const openDayPopup = (dayNum: number) => {
    setSelectedDayNum(dayNum);
    setDayModalTargetNum(dayNum);
    setDayModalOpen(true);
  };

  const handleCreatePlan = (payload: {
    title: string;
    examGoal: string;
    durationPreset: StudyPlanDurationPreset;
    totalDays: number;
    startDate: string;
    dailyStudyHours: number;
    subjects: StudyPlanSubjectConfig[];
  }) => {
    // Always create a clean blank plan and immediately launch the Day 1 Subject Popup
    const newPlan = generateStructuredStudyPlan(
      {
        ...payload,
        syllabusTopics: '',
      },
      'manual'
    );
    onSaveStudyPlan(newPlan, true);
    setShowPlanSetupModal(false);
    setActiveTab('plan');
    setSelectedDayNum(1);
    setDayModalTargetNum(1);
    setDayModalOpen(true);
  };

  const handleSaveDaySubjects = (
    dayNumber: number,
    tasks: StudyPlanTask[],
    dayTarget: string,
    newSubjectsToAdd?: StudyPlanSubjectConfig[]
  ) => {
    if (!activePlan) return;
    let nextSubjects = activePlan.subjects;
    if (newSubjectsToAdd && newSubjectsToAdd.length > 0) {
      const seen = new Set(nextSubjects.map((s) => s.name.toLowerCase()));
      const merged = [...nextSubjects];
      for (const s of newSubjectsToAdd) {
        if (!seen.has(s.name.toLowerCase())) {
          seen.add(s.name.toLowerCase());
          merged.push(s);
        }
      }
      const even = Math.round(100 / Math.max(1, merged.length));
      nextSubjects = merged.map((s) => ({ ...s, weightPercent: even }));
    }

    const updated: StudyPlan = {
      ...activePlan,
      subjects: nextSubjects,
      updatedAt: new Date().toISOString(),
      days: activePlan.days.map((d) =>
        d.dayNumber === dayNumber ? { ...d, tasks, dayTarget } : d
      ),
    };
    onSaveStudyPlan(updated, false);
  };

  const handleRepeatDayToTargets = (
    sourceDayNumber: number,
    sourceTasks: StudyPlanTask[],
    mode: 'next6' | 'remaining_empty' | 'all_remaining',
    newSubjectsToAdd?: StudyPlanSubjectConfig[]
  ) => {
    if (!activePlan || sourceTasks.length === 0) return;

    let nextSubjects = activePlan.subjects;
    if (newSubjectsToAdd && newSubjectsToAdd.length > 0) {
      const seen = new Set(nextSubjects.map((s) => s.name.toLowerCase()));
      const merged = [...nextSubjects];
      for (const s of newSubjectsToAdd) {
        if (!seen.has(s.name.toLowerCase())) {
          seen.add(s.name.toLowerCase());
          merged.push(s);
        }
      }
      const even = Math.round(100 / Math.max(1, merged.length));
      nextSubjects = merged.map((s) => ({ ...s, weightPercent: even }));
    }

    const nowTs = Date.now();
    const updatedDays = activePlan.days.map((day) => {
      if (day.dayNumber === sourceDayNumber) {
        return {
          ...day,
          tasks: sourceTasks,
          dayTarget: summarizeDayTarget(sourceTasks),
        };
      }
      if (day.dayNumber < sourceDayNumber) return day;

      const shouldApply =
        mode === 'next6'
          ? day.dayNumber <= sourceDayNumber + 6
          : mode === 'remaining_empty'
            ? day.tasks.length === 0
            : true;

      if (!shouldApply) return day;

      const freshTasks: StudyPlanTask[] = sourceTasks.map((t, idx) => ({
        ...t,
        id: `spt_${nowTs}_d${day.dayNumber}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        completedMinutes: 0,
        status: 'pending',
        completedAt: undefined,
        rescheduledFromDay: undefined,
      }));

      return {
        ...day,
        tasks: freshTasks,
        dayTarget: summarizeDayTarget(freshTasks),
      };
    });

    onSaveStudyPlan(
      {
        ...activePlan,
        subjects: nextSubjects,
        days: updatedDays,
        updatedAt: new Date().toISOString(),
      },
      false
    );
  };

  const handleToggleTaskStatus = (
    dayNumber: number,
    taskId: string,
    targetStatus?: 'completed' | 'missed' | 'pending'
  ) => {
    if (!activePlan) return;
    const updated: StudyPlan = {
      ...activePlan,
      updatedAt: new Date().toISOString(),
      days: activePlan.days.map((d) => {
        if (d.dayNumber !== dayNumber) return d;
        return {
          ...d,
          tasks: d.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const nextStatus =
              targetStatus ||
              (t.status === 'completed' ? 'pending' : 'completed');
            return {
              ...t,
              status: nextStatus,
              completedMinutes:
                nextStatus === 'completed'
                  ? t.completedMinutes > 0
                    ? t.completedMinutes
                    : t.estimatedMinutes
                  : 0,
              completedAt:
                nextStatus === 'completed'
                  ? new Date().toISOString()
                  : undefined,
            };
          }),
        };
      }),
    };
    onSaveStudyPlan(updated, false);
  };

  const handleDeleteTask = (dayNumber: number, taskId: string) => {
    if (!activePlan) return;
    onSaveStudyPlan(
      {
        ...activePlan,
        updatedAt: new Date().toISOString(),
        days: activePlan.days.map((d) => {
          if (d.dayNumber !== dayNumber) return d;
          const nextTasks = d.tasks.filter((t) => t.id !== taskId);
          return {
            ...d,
            tasks: nextTasks,
            dayTarget: summarizeDayTarget(nextTasks),
          };
        }),
      },
      false
    );
  };

  const handleRescheduleToDay = (
    fromDayNumber: number,
    taskId: string,
    toDayNumber: number
  ) => {
    if (!activePlan) return;
    onSaveStudyPlan(
      rescheduleSingleTask(activePlan, fromDayNumber, taskId, toDayNumber),
      false
    );
    showNotice(`Moved to Day ${toDayNumber}.`);
  };

  const handleAutoDistributeMissed = () => {
    if (!activePlan) return;
    const { updatedPlan, movedCount } = autoRescheduleAllMissedTasks(
      activePlan,
      todayStr
    );
    if (movedCount === 0) return;
    onSaveStudyPlan(updatedPlan, false);
    showNotice(
      `Moved ${movedCount} missed task${movedCount === 1 ? '' : 's'} across upcoming days.`
    );
  };

  const handleUpdateWeeklyReview = (
    weekNumber: number,
    patch: Partial<{
      confidenceRating: number;
      keyWins: string;
      bottlenecks: string;
      nextWeekFocus: string;
    }>
  ) => {
    if (!activePlan) return;
    const exists = activePlan.weeklyReviews.some(
      (r) => r.weekNumber === weekNumber
    );
    const nowIso = new Date().toISOString();
    const updatedReviews = exists
      ? activePlan.weeklyReviews.map((r) =>
          r.weekNumber === weekNumber
            ? { ...r, ...patch, updatedAt: nowIso }
            : r
        )
      : [
          ...activePlan.weeklyReviews,
          {
            weekNumber,
            confidenceRating: patch.confidenceRating ?? 3,
            keyWins: patch.keyWins ?? '',
            bottlenecks: patch.bottlenecks ?? '',
            nextWeekFocus: patch.nextWeekFocus ?? '',
            updatedAt: nowIso,
          },
        ];

    onSaveStudyPlan(
      { ...activePlan, weeklyReviews: updatedReviews, updatedAt: nowIso },
      false
    );
  };

  const handleExportPdf = async () => {
    if (!activePlan || pdfExporting) return;
    setPdfExporting(true);
    try {
      const bytes = await exportStudyPlanToPdf(activePlan, todayStr);
      const safeBytes = new Uint8Array(bytes.byteLength);
      safeBytes.set(bytes);
      const blob = new Blob([safeBytes], { type: 'application/pdf' });
      const safeTitle = activePlan.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      await saveOrShareBlob(
        blob,
        `${safeTitle || 'study-plan'}-${activePlan.totalDays}d.pdf`,
        { title: `${activePlan.title} Study Plan`, share: true }
      );
      showNotice('PDF exported.');
    } catch {
      showNotice('Could not export PDF.');
    } finally {
      setPdfExporting(false);
    }
  };

  const currentDayDoneCount = currentDay
    ? currentDay.tasks.filter((t) => t.status === 'completed').length
    : 0;
  const currentDayTotalCount = currentDay ? currentDay.tasks.length : 0;
  const currentDayPct =
    currentDayTotalCount > 0
      ? Math.round((currentDayDoneCount / currentDayTotalCount) * 100)
      : 0;
  const currentDayScheduledMinutes = currentDay
    ? currentDay.tasks.reduce((a, t) => a + t.estimatedMinutes, 0)
    : 0;

  return (
    <div className="space-y-5">
      {/* Clean Single-Line Header */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#F5F7F7] whitespace-nowrap shrink-0 flex items-center gap-2">
            <span>Study Plan</span>
            <ProBadge />
          </h1>

          <div className="flex items-center gap-2 shrink-0">
            {activePlan && (
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={pdfExporting}
                className="h-9 px-3 rounded-lg bg-[#121719] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:border-[#438BFF]/60 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {pdfExporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileDown className="w-3.5 h-3.5 text-[#438BFF]" />
                )}
                <span>PDF</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openNewPlanModal(30)}
              className="h-9 px-3.5 rounded-lg bg-[#00D68F] text-[#050607] text-xs font-semibold hover:opacity-90 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{activePlan ? 'Replace Plan' : 'New Plan'}</span>
            </button>
          </div>
        </div>

        {activePlan && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#929B9B] min-w-0">
            <span className="font-semibold text-[#F5F7F7] truncate max-w-full sm:max-w-[380px]">
              {activePlan.title}
            </span>
            <span className="font-mono tabular-nums whitespace-nowrap">
              <span aria-hidden="true">· </span>
              {activePlan.totalDays}d <span aria-hidden="true">·</span>{' '}
              {activePlan.dailyStudyHours}h/day
            </span>
          </div>
        )}
      </div>

      {/* Transient Feedback Notice */}
      {statusBanner && (
        <div className="rounded-xl bg-[#00D68F]/12 border border-[#00D68F]/35 px-4 py-2.5 text-xs font-medium text-[#00D68F] flex items-center justify-between gap-3">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner('')}
            aria-label="Dismiss notice"
            className="text-[#00D68F]/80 hover:text-[#00D68F] shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Editorial Underline Tabs */}
      {activePlan && (
        <div className="flex items-center gap-6 border-b border-white/[0.08]">
          {(
            [
              { id: 'plan', label: 'Plan' },
              {
                id: 'missed',
                label:
                  missedEntries.length > 0
                    ? `Missed (${missedEntries.length})`
                    : 'Missed',
              },
              { id: 'progress', label: 'Progress' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative pb-2.5 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-[#F5F7F7] font-semibold'
                    : 'text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                {tab.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-[-1px] left-0 right-0 h-[2px] rounded-full bg-[#00D68F]"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* EMPTY STATE: Pick a duration to start Day 1 -> Day 2 popup setup */}
      {!activePlan && (
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-7 sm:p-10 text-center space-y-5">
          <FolderKanban className="w-10 h-10 text-[#00D68F] mx-auto" />
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F5F7F7]">
              Create your study plan
            </h2>
            <p className="text-sm text-[#929B9B]">
              Select your duration first. Then set subjects for Day 1, Day 2, and
              every day right inside a simple step-by-step popup.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {([7, 15, 30, 60, 90] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => openNewPlanModal(days)}
                className={`h-10 px-4 rounded-xl text-xs font-semibold font-mono tabular-nums transition-colors whitespace-nowrap ${
                  days === 30
                    ? 'bg-[#00D68F] text-[#050607] font-bold hover:opacity-95'
                    : 'bg-[#0D1012] border border-white/[0.1] text-[#F5F7F7] hover:border-[#00D68F]/50'
                }`}
              >
                {days} Days
              </button>
            ))}
            <button
              type="button"
              onClick={() => openNewPlanModal('custom')}
              className="h-10 px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-semibold text-[#F5F7F7] hover:border-[#438BFF]/50 whitespace-nowrap"
            >
              Custom
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: PLAN (Overview Bar + Selected Day Checklist + Full Day Grid) */}
      {activeTab === 'plan' && activePlan && analytics && currentDay && (
        <div className="space-y-5">
          {/* Unified Compact 4-Metric Strip */}
          <div className="relative overflow-hidden rounded-xl bg-[#121719] border border-white/[0.08]">
            <div className="grid grid-cols-4 divide-x divide-white/[0.07]">
              <div className="px-3 py-2.5 sm:px-4 sm:py-3 min-w-0">
                <div className="text-[11px] text-[#929B9B] truncate">Done</div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#00D68F] leading-tight mt-0.5">
                  {analytics.completionRatePercent}%
                </div>
                <div className="hidden sm:block text-[10px] text-[#929B9B] font-mono tabular-nums mt-0.5">
                  {analytics.completedTasks}/{analytics.totalTasks} tasks
                </div>
              </div>

              <div className="px-3 py-2.5 sm:px-4 sm:py-3 min-w-0">
                <div className="text-[11px] text-[#929B9B] truncate">Hours</div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#F5F7F7] leading-tight mt-0.5">
                  {(analytics.totalCompletedMinutes / 60).toFixed(1)}h
                </div>
                <div className="hidden sm:block text-[10px] text-[#929B9B] font-mono tabular-nums mt-0.5">
                  of {(analytics.totalPlannedMinutes / 60).toFixed(0)}h
                </div>
              </div>

              <div className="px-3 py-2.5 sm:px-4 sm:py-3 min-w-0">
                <div className="text-[11px] text-[#929B9B] truncate">Streak</div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#438BFF] leading-tight mt-0.5">
                  {analytics.currentStreakDays}d
                </div>
                <div className="hidden sm:block text-[10px] text-[#929B9B] font-mono tabular-nums mt-0.5">
                  {analytics.daysWithCompletedWork} active
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('missed')}
                className="px-3 py-2.5 sm:px-4 sm:py-3 min-w-0 text-left hover:bg-white/[0.02] transition-colors"
              >
                <div className="text-[11px] text-[#929B9B] truncate">Missed</div>
                <div
                  className={`text-base sm:text-lg font-bold font-mono tabular-nums leading-tight mt-0.5 ${
                    missedEntries.length > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-[#F5F7F7]'
                  }`}
                >
                  {missedEntries.length}
                </div>
                <div className="hidden sm:block text-[10px] text-[#929B9B] mt-0.5 truncate">
                  {missedEntries.length > 0 ? 'Reschedule' : 'On track'}
                </div>
              </button>
            </div>
            <div aria-hidden="true" className="h-[2px] w-full bg-white/[0.06]">
              <div
                className="h-full bg-[#00D68F] transition-all duration-300"
                style={{ width: `${analytics.completionRatePercent}%` }}
              />
            </div>
          </div>

          {/* Setup Progress Bar (only when some days don't have subjects yet) */}
          {unplannedDays.length > 0 && firstUnplannedDay !== null && (
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="text-xs text-[#929B9B]">
                <span className="font-semibold text-[#F5F7F7] font-mono tabular-nums">
                  {activePlan.totalDays - unplannedDays.length}/
                  {activePlan.totalDays}
                </span>{' '}
                days have subjects assigned.{' '}
                <span className="font-mono tabular-nums">
                  {unplannedDays.length} left.
                </span>
              </div>
              <button
                type="button"
                onClick={() => openDayPopup(firstUnplannedDay)}
                className="h-8 px-3 rounded-lg bg-[#00D68F]/14 border border-[#00D68F]/35 text-xs font-semibold text-[#00D68F] hover:bg-[#00D68F]/20 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Set Day {firstUnplannedDay}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Selected Day Focus Panel */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-[#929B9B]">
                  <button
                    type="button"
                    disabled={currentDay.dayNumber <= 1}
                    onClick={() =>
                      setSelectedDayNum(Math.max(1, currentDay.dayNumber - 1))
                    }
                    aria-label="Previous day"
                    className="w-7 h-7 rounded-md bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#F5F7F7] disabled:opacity-30 shrink-0"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1 font-mono tabular-nums whitespace-nowrap">
                    Day {currentDay.dayNumber} of {activePlan.totalDays}
                  </span>
                  <button
                    type="button"
                    disabled={currentDay.dayNumber >= activePlan.totalDays}
                    onClick={() =>
                      setSelectedDayNum(
                        Math.min(activePlan.totalDays, currentDay.dayNumber + 1)
                      )
                    }
                    aria-label="Next day"
                    className="w-7 h-7 rounded-md bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#F5F7F7] disabled:opacity-30 shrink-0"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <span aria-hidden="true" className="px-0.5">
                    ·
                  </span>
                  <span className="truncate">
                    {formatDayHeaderDate(currentDay.date)}
                  </span>
                  {currentDay.date === todayStr && (
                    <span className="text-[#00D68F] font-semibold whitespace-nowrap">
                      · Today
                    </span>
                  )}
                </div>

                <h2 className="font-display text-lg font-bold text-[#F5F7F7] leading-snug">
                  {currentDay.tasks.length > 0
                    ? summarizeDayTarget(currentDay.tasks)
                    : `Day ${currentDay.dayNumber} is empty`}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => openDayPopup(currentDay.dayNumber)}
                className="h-9 px-3.5 rounded-lg bg-[#0D1012] border border-white/[0.12] text-xs font-semibold text-[#F5F7F7] hover:border-[#00D68F]/50 inline-flex items-center gap-1.5 self-start shrink-0 whitespace-nowrap"
              >
                {currentDay.tasks.length > 0 ? (
                  <>
                    <Pencil className="w-3.5 h-3.5 text-[#00D68F]" />
                    <span>Edit Subjects</span>
                  </>
                ) : (
                  <>
                    <CalendarPlus className="w-3.5 h-3.5 text-[#00D68F]" />
                    <span>Add Subjects</span>
                  </>
                )}
              </button>
            </div>

            {currentDay.tasks.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#929B9B] font-mono tabular-nums">
                  <span>
                    {currentDayDoneCount}/{currentDayTotalCount} done (
                    {currentDayPct}%)
                  </span>
                  <span>
                    {formatHoursCompact(currentDayScheduledMinutes)} /{' '}
                    {currentDay.targetHours}h target
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#0D1012] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#00D68F] transition-all duration-300"
                    style={{ width: `${currentDayPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Day Tasks Checklist */}
            {currentDay.tasks.length === 0 ? (
              <div className="py-7 text-center border-t border-white/[0.06] space-y-3">
                <p className="text-sm text-[#929B9B]">
                  No subjects selected for Day {currentDay.dayNumber} yet.
                </p>
                <button
                  type="button"
                  onClick={() => openDayPopup(currentDay.dayNumber)}
                  className="h-10 px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold hover:opacity-95 inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Choose Subjects for Day {currentDay.dayNumber}</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {currentDay.tasks.map((task) => {
                  const isCompleted = task.status === 'completed';
                  const isMissed =
                    task.status === 'missed' ||
                    (task.status === 'pending' && currentDay.date < todayStr);

                  return (
                    <div
                      key={task.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleTaskStatus(
                              currentDay.dayNumber,
                              task.id
                            )
                          }
                          aria-label={`Mark ${task.title} ${isCompleted ? 'incomplete' : 'complete'}`}
                          className={`mt-0.5 w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                            isCompleted
                              ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                              : 'bg-[#0D1012] border-white/[0.22] hover:border-[#00D68F]'
                          }`}
                        >
                          {isCompleted && (
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          )}
                        </button>

                        <div className="min-w-0 space-y-0.5">
                          <div
                            className={`text-sm font-medium leading-snug ${
                              isCompleted
                                ? 'line-through text-[#929B9B]'
                                : 'text-[#F5F7F7]'
                            }`}
                          >
                            {task.title}
                          </div>
                          <div className="text-xs text-[#929B9B] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span
                              className="font-semibold"
                              style={{ color: task.subjectColor }}
                            >
                              {task.subjectName}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatHoursCompact(task.estimatedMinutes)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{displayTaskType(task.taskType)}</span>
                            {task.rescheduledFromDay && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#438BFF]">
                                  from Day {task.rescheduledFromDay}
                                </span>
                              </>
                            )}
                            {isMissed && !isCompleted && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                  Overdue
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 pl-9 sm:pl-0">
                        {!isCompleted && onStartFocusTask && (
                          <button
                            type="button"
                            onClick={() =>
                              onStartFocusTask({
                                subjectName: task.subjectName,
                                taskTitle: task.title,
                                estimatedMinutes: task.estimatedMinutes,
                              })
                            }
                            className="h-8 px-2.5 rounded-lg bg-[#00D68F]/12 border border-[#00D68F]/35 text-[11px] font-semibold text-[#00D68F] hover:bg-[#00D68F]/20 inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Focus</span>
                          </button>
                        )}

                        {currentDay.dayNumber < activePlan.totalDays &&
                          !isCompleted && (
                            <button
                              type="button"
                              onClick={() =>
                                handleRescheduleToDay(
                                  currentDay.dayNumber,
                                  task.id,
                                  currentDay.dayNumber + 1
                                )
                              }
                              title="Move to next day"
                              className="h-8 px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] font-medium text-[#929B9B] hover:text-[#438BFF] hover:border-[#438BFF]/40 whitespace-nowrap"
                            >
                              Day {currentDay.dayNumber + 1} →
                            </button>
                          )}

                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteTask(currentDay.dayNumber, task.id)
                          }
                          aria-label={`Delete ${task.title}`}
                          className="h-8 w-8 rounded-lg text-[#929B9B] hover:text-red-400 flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Full Day-by-Day Roadmap Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <h3 className="text-sm font-semibold text-[#F5F7F7]">
                  All Days
                </h3>
                <span className="text-xs text-[#929B9B] font-mono tabular-nums">
                  {activePlan.totalDays} days · Tap any day to set subjects
                </span>
              </div>
              {todayPlanDay &&
                currentDay.dayNumber !== todayPlanDay.dayNumber && (
                  <button
                    type="button"
                    onClick={() => setSelectedDayNum(todayPlanDay.dayNumber)}
                    className="text-xs font-semibold text-[#00D68F] hover:underline whitespace-nowrap shrink-0"
                  >
                    Jump to Today
                  </button>
                )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
              {activePlan.days.map((day) => {
                const totalTasks = day.tasks.length;
                const doneTasks = day.tasks.filter(
                  (t) => t.status === 'completed'
                ).length;
                const isSelected = day.dayNumber === currentDay.dayNumber;
                const isToday = day.date === todayStr;
                const isAllDone = totalTasks > 0 && doneTasks === totalTasks;
                const hasOverdue =
                  day.date < todayStr &&
                  day.tasks.some((t) => t.status !== 'completed');
                const dayMinutes = day.tasks.reduce(
                  (a, t) => a + t.estimatedMinutes,
                  0
                );
                const uniqueSubjects = Array.from(
                  new Map(
                    day.tasks.map((t) => [t.subjectName, t.subjectColor])
                  ).entries()
                );

                return (
                  <div
                    key={day.dayNumber}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (totalTasks === 0) {
                        openDayPopup(day.dayNumber);
                      } else {
                        setSelectedDayNum(day.dayNumber);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (totalTasks === 0) {
                          openDayPopup(day.dayNumber);
                        } else {
                          setSelectedDayNum(day.dayNumber);
                        }
                      }
                    }}
                    className={`group rounded-xl border p-3 text-left flex flex-col justify-between gap-2 min-h-[96px] cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#00D68F]/10 border-[#00D68F]/55'
                        : isToday
                          ? 'bg-[#121719] border-[#438BFF]/45 hover:border-[#438BFF]/70'
                          : 'bg-[#121719] border-white/[0.08] hover:border-white/[0.22]'
                    }`}
                  >
                    {/* Card Top Row */}
                    <div className="flex items-start justify-between gap-1">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#F5F7F7] font-mono tabular-nums leading-tight">
                          Day {day.dayNumber}
                        </div>
                        <div className="text-[11px] text-[#929B9B] leading-tight mt-0.5 truncate">
                          {formatShortDate(day.date)}
                          {isToday && (
                            <span className="text-[#00D68F] font-semibold">
                              {' '}
                              · Today
                            </span>
                          )}
                        </div>
                      </div>

                      {totalTasks > 0 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDayPopup(day.dayNumber);
                          }}
                          aria-label={`Edit Day ${day.dayNumber} subjects`}
                          className="w-7 h-7 -mt-1 -mr-1 rounded-md text-[#929B9B] hover:text-[#00D68F] hover:bg-white/[0.05] flex items-center justify-center shrink-0"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      ) : (
                        <Plus className="w-3.5 h-3.5 text-[#929B9B] group-hover:text-[#00D68F] shrink-0" />
                      )}
                    </div>

                    {/* Subject Color Bar + List */}
                    {totalTasks === 0 ? (
                      <div className="text-[11px] text-[#929B9B] group-hover:text-[#00D68F] transition-colors">
                        Add subjects
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1">
                          {uniqueSubjects.slice(0, 5).map(([name, color]) => (
                            <span
                              key={name}
                              title={name}
                              className="h-1 flex-1 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                          ))}
                        </div>
                        <div className="text-[11px] font-medium text-[#F5F7F7] truncate">
                          {uniqueSubjects
                            .slice(0, 2)
                            .map(([name]) => name)
                            .join(', ')}
                          {uniqueSubjects.length > 2
                            ? ` +${uniqueSubjects.length - 2}`
                            : ''}
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#929B9B]">
                          <span>{formatHoursCompact(dayMinutes)}</span>
                          <span
                            className={
                              hasOverdue
                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                : isAllDone
                                  ? 'text-[#00D68F] font-semibold'
                                  : ''
                            }
                          >
                            {isAllDone ? 'Done' : `${doneTasks}/${totalTasks}`}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MISSED TASKS */}
      {activeTab === 'missed' && activePlan && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-base font-bold text-[#F5F7F7]">
                Missed &amp; Overdue ({missedEntries.length})
              </h2>
              <p className="text-xs text-[#929B9B]">
                Move unfinished tasks to today, tomorrow, or spread them evenly
                across upcoming days.
              </p>
            </div>
            {missedEntries.length > 0 && (
              <button
                type="button"
                onClick={handleAutoDistributeMissed}
                className="h-10 px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Spread Across Upcoming Days
              </button>
            )}
          </div>

          {missedEntries.length === 0 ? (
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-10 text-center space-y-2">
              <CheckCircle2 className="w-9 h-9 text-[#00D68F] mx-auto" />
              <div className="font-display text-base font-bold text-[#F5F7F7]">
                Nothing missed — you are on track
              </div>
              <p className="text-xs text-[#929B9B]">
                Every scheduled task before today is complete.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06] rounded-2xl bg-[#121719] border border-white/[0.08] px-4 sm:px-5">
              {missedEntries.map((entry) => {
                const defaultDest =
                  todayPlanDay?.dayNumber ??
                  upcomingDays[0]?.dayNumber ??
                  activePlan.totalDays;
                const chosenDest = targetDayMap[entry.task.id] ?? defaultDest;

                return (
                  <div
                    key={entry.task.id}
                    className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-xs text-[#929B9B]">
                        <span className="text-amber-600 dark:text-amber-400 font-semibold">
                          Day {entry.dayNumber}
                        </span>{' '}
                        · {formatShortDate(entry.date)} ·{' '}
                        <span
                          className="font-semibold"
                          style={{ color: entry.task.subjectColor }}
                        >
                          {entry.task.subjectName}
                        </span>{' '}
                        · {formatHoursCompact(entry.task.estimatedMinutes)}
                      </div>
                      <div className="text-sm font-medium text-[#F5F7F7]">
                        {entry.task.title}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {todayPlanDay &&
                        todayPlanDay.dayNumber !== entry.dayNumber && (
                          <button
                            type="button"
                            onClick={() =>
                              handleRescheduleToDay(
                                entry.dayNumber,
                                entry.task.id,
                                todayPlanDay.dayNumber
                              )
                            }
                            className="h-9 px-3 rounded-lg bg-[#00D68F]/14 border border-[#00D68F]/35 text-xs font-semibold text-[#00D68F]"
                          >
                            Today
                          </button>
                        )}
                      {tomorrowPlanDay &&
                        tomorrowPlanDay.dayNumber !== entry.dayNumber && (
                          <button
                            type="button"
                            onClick={() =>
                              handleRescheduleToDay(
                                entry.dayNumber,
                                entry.task.id,
                                tomorrowPlanDay.dayNumber
                              )
                            }
                            className="h-9 px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7] hover:border-[#438BFF]/40"
                          >
                            Tomorrow
                          </button>
                        )}

                      <select
                        value={chosenDest}
                        onChange={(e) =>
                          setTargetDayMap((prev) => ({
                            ...prev,
                            [entry.task.id]: Number(e.target.value),
                          }))
                        }
                        aria-label="Pick day to move task"
                        className="h-9 px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.12] text-xs text-[#F5F7F7]"
                      >
                        {upcomingDays.map((d) => (
                          <option key={d.dayNumber} value={d.dayNumber}>
                            Day {d.dayNumber} ({formatShortDate(d.date)})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          handleRescheduleToDay(
                            entry.dayNumber,
                            entry.task.id,
                            chosenDest
                          )
                        }
                        className="h-9 px-3 rounded-lg bg-[#438BFF] text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Move
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleToggleTaskStatus(
                            entry.dayNumber,
                            entry.task.id,
                            'completed'
                          )
                        }
                        aria-label="Mark done"
                        className="h-9 px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs text-[#00D68F]"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PROGRESS, WEEKLY REVIEWS & PLAN MANAGEMENT */}
      {activeTab === 'progress' && activePlan && analytics && (
        <div className="space-y-5">
          {/* Subject Progress */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-[#F5F7F7]">
              Subject Progress
            </h2>
            {analytics.subjectBreakdown.length === 0 ? (
              <p className="text-sm text-[#929B9B]">
                Assign subjects to days to see your progress breakdown.
              </p>
            ) : (
              <div className="space-y-3.5">
                {analytics.subjectBreakdown.map((sub) => (
                  <div key={sub.subjectName} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#F5F7F7] flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: sub.color }}
                        />
                        {sub.subjectName}
                      </span>
                      <span className="font-mono tabular-nums text-[#929B9B]">
                        {sub.completedTasks}/{sub.totalTasks} ·{' '}
                        {formatHoursCompact(sub.completedMinutes)}/
                        {formatHoursCompact(sub.plannedMinutes)} ·{' '}
                        <span className="text-[#F5F7F7] font-semibold">
                          {sub.percent}%
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0D1012] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${sub.percent}%`,
                          backgroundColor: sub.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Weekly Reviews Accordion */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#F5F7F7]">
              Weekly Summary &amp; Notes
            </h2>
            <div className="divide-y divide-white/[0.06]">
              {analytics.weeklyBreakdown.map((wk) => {
                const review = activePlan.weeklyReviews.find(
                  (r) => r.weekNumber === wk.weekNumber
                ) || {
                  weekNumber: wk.weekNumber,
                  confidenceRating: 3,
                  keyWins: '',
                  bottlenecks: '',
                  nextWeekFocus: '',
                  updatedAt: '',
                };
                const isExpanded = expandedWeek === wk.weekNumber;

                return (
                  <div key={wk.weekNumber} className="py-3 first:pt-1 last:pb-1">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedWeek(isExpanded ? null : wk.weekNumber)
                      }
                      className="w-full flex items-center justify-between gap-3 text-left"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#F5F7F7]">
                          Week {wk.weekNumber}{' '}
                          <span className="font-normal text-xs text-[#929B9B]">
                            (Days {wk.startDay}–{wk.endDay})
                          </span>
                        </div>
                        <div className="text-xs font-mono tabular-nums text-[#929B9B]">
                          {wk.completedTasks}/{wk.totalTasks} done ({wk.percent}
                          %) · {(wk.completedMinutes / 60).toFixed(1)}h /{' '}
                          {(wk.plannedMinutes / 60).toFixed(1)}h
                          {wk.missedTasks > 0 && (
                            <span className="text-amber-600 dark:text-amber-400">
                              {' '}
                              · {wk.missedTasks} missed
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold text-[#00D68F]">
                          {wk.percent}%
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-[#929B9B]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#929B9B]" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="pt-3.5 space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-[#929B9B]">
                            Confidence:
                          </span>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((rating) => (
                              <button
                                key={rating}
                                type="button"
                                onClick={() =>
                                  handleUpdateWeeklyReview(wk.weekNumber, {
                                    confidenceRating: rating,
                                  })
                                }
                                className={`w-8 h-8 rounded-lg text-xs font-mono font-bold transition-colors ${
                                  review.confidenceRating >= rating
                                    ? 'bg-[#00D68F] text-[#050607]'
                                    : 'bg-[#0D1012] border border-white/[0.1] text-[#929B9B]'
                                }`}
                              >
                                {rating}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[#929B9B]">
                              What went well
                            </label>
                            <textarea
                              rows={2}
                              value={review.keyWins}
                              onChange={(e) =>
                                handleUpdateWeeklyReview(wk.weekNumber, {
                                  keyWins: e.target.value,
                                })
                              }
                              placeholder="Completed chapters, strong accuracy..."
                              className="w-full px-3 py-2 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[#929B9B]">
                              Next week focus
                            </label>
                            <textarea
                              rows={2}
                              value={review.nextWeekFocus}
                              onChange={(e) =>
                                handleUpdateWeeklyReview(wk.weekNumber, {
                                  nextWeekFocus: e.target.value,
                                })
                              }
                              placeholder="Topics to revise or practice..."
                              className="w-full px-3 py-2 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7]"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Plan Settings (Single Plan: Rename or Delete) */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#F5F7F7]">
              Active Plan
            </h2>
            {renamingPlan ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-[#0D1012] border border-white/[0.15] text-xs text-[#F5F7F7]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (renameDraft.trim()) {
                      onSaveStudyPlan(
                        {
                          ...activePlan,
                          title: renameDraft.trim(),
                          updatedAt: new Date().toISOString(),
                        },
                        false
                      );
                    }
                    setRenamingPlan(false);
                  }}
                  className="h-9 px-3.5 rounded-lg bg-[#00D68F] text-[#050607] text-xs font-bold"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setRenamingPlan(false)}
                  className="h-9 px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs text-[#929B9B]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#F5F7F7] truncate">
                    {activePlan.title}
                  </div>
                  <div className="text-xs text-[#929B9B] font-mono tabular-nums mt-0.5">
                    {activePlan.totalDays}d · {activePlan.dailyStudyHours}h/day ·{' '}
                    {formatShortDate(activePlan.startDate)} start
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingPlan(true);
                      setRenameDraft(activePlan.title);
                      setConfirmDeletePlan(false);
                    }}
                    className="h-9 px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:border-white/[0.25]"
                  >
                    Rename
                  </button>

                  {confirmDeletePlan ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteStudyPlan(activePlan.id);
                          setConfirmDeletePlan(false);
                        }}
                        className="h-9 px-3 rounded-lg bg-red-500 text-white text-xs font-semibold"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePlan(false)}
                        className="h-9 px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs text-[#929B9B]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePlan(true)}
                      aria-label="Delete active plan"
                      className="h-9 px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-red-400 hover:border-red-500/40 inline-flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Step 1 Popup: Choose Plan Duration & Subject Library */}
      <PlanSetupModal
        open={showPlanSetupModal}
        onClose={() => setShowPlanSetupModal(false)}
        hasActivePlan={Boolean(activePlan)}
        defaultDuration={setupDefaultDuration}
        defaultExamGoal={
          db.profile.examGoal !== 'Set Your Exam Goal in Settings'
            ? db.profile.examGoal
            : 'Exam Preparation'
        }
        defaultStartDate={todayStr}
        defaultDailyHours={Math.max(
          2,
          Math.round((db.profile.dailyStudyTargetMinutes || 360) / 60)
        )}
        initialSubjects={initialBuilderSubjects}
        onCreatePlan={handleCreatePlan}
      />

      {/* Step 2 Popup: Day-by-Day Subject Assignment */}
      <DaySubjectModal
        open={dayModalOpen}
        plan={activePlan}
        dayNumber={dayModalTargetNum}
        todayStr={todayStr}
        onClose={() => setDayModalOpen(false)}
        onChangeDay={(nextNum) => {
          setDayModalTargetNum(nextNum);
          setSelectedDayNum(nextNum);
        }}
        onSaveDay={handleSaveDaySubjects}
        onRepeatDayToTargets={handleRepeatDayToTargets}
      />
    </div>
  );
};
