import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileDown,
  FolderKanban,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  AppDatabaseState,
  StudyPlan,
  StudyPlanDurationPreset,
  StudyPlanSubjectConfig,
  StudyPlanTask,
  StudyPlanTaskPriority,
  StudyPlanTaskType,
} from '../../core/types';
import { getTodayDateStr } from '../../core/storage';
import {
  SUBJECT_COLOR_PALETTE,
  autoRescheduleAllMissedTasks,
  computeStudyPlanAnalytics,
  exportStudyPlanToPdf,
  formatShortDate,
  generateStructuredStudyPlan,
  getOverdueOrMissedTasks,
  rescheduleSingleTask,
} from '../../core/studyPlanEngine';

interface StudyPlanMasterViewProps {
  db: AppDatabaseState;
  onSaveStudyPlan: (plan: StudyPlan, setActive?: boolean) => void;
  onDeleteStudyPlan: (planId: string) => void;
  onSelectActiveStudyPlan: (planId: string | null) => void;
}

type PlanTabId = 'planner' | 'builder' | 'reschedule' | 'reviews' | 'analytics';

const DURATION_PRESETS: Array<{ value: StudyPlanDurationPreset; label: string }> = [
  { value: 15, label: '15 Days' },
  { value: 30, label: '30 Days' },
  { value: 50, label: '50 Days' },
  { value: 60, label: '60 Days' },
  { value: 90, label: '90 Days' },
  { value: 'custom', label: 'Custom Days' },
];

export const StudyPlanMasterView: React.FC<StudyPlanMasterViewProps> = ({
  db,
  onSaveStudyPlan,
  onDeleteStudyPlan,
  onSelectActiveStudyPlan,
}) => {
  const todayStr = getTodayDateStr();
  const plans = db.studyPlans || [];
  const activePlan =
    plans.find((p) => p.id === db.activeStudyPlanId) || plans[0] || null;

  const [activeTab, setActiveTab] = useState<PlanTabId>(
    activePlan ? 'planner' : 'builder'
  );
  const [selectedDayNum, setSelectedDayNum] = useState<number>(() => {
    if (!activePlan) return 1;
    const todayMatch = activePlan.days.find((d) => d.date === todayStr);
    return todayMatch ? todayMatch.dayNumber : 1;
  });
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [pdfExporting, setPdfExporting] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string>('');

  // Builder state
  const [builderTitle, setBuilderTitle] = useState('');
  const [builderGoal, setBuilderGoal] = useState(
    db.profile.examGoal !== 'Set Your Exam Goal in Settings'
      ? db.profile.examGoal
      : 'Competitive Exam Preparation'
  );
  const [durationPreset, setDurationPreset] =
    useState<StudyPlanDurationPreset>(30);
  const [customDays, setCustomDays] = useState<number>(45);
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [dailyHours, setDailyHours] = useState<number>(
    Math.max(2, Math.round((db.profile.dailyStudyTargetMinutes || 360) / 60))
  );
  const [syllabusTopics, setSyllabusTopics] = useState('');
  const [builderSubjects, setBuilderSubjects] = useState<
    StudyPlanSubjectConfig[]
  >(() =>
    db.subjects.length > 0
      ? db.subjects.map((s, idx) => ({
          name: s.name,
          color:
            s.accentColor ||
            SUBJECT_COLOR_PALETTE[idx % SUBJECT_COLOR_PALETTE.length],
          weightPercent: Math.round(100 / db.subjects.length),
        }))
      : [
          { name: 'Subject 1', color: '#00D68F', weightPercent: 100 },
        ]
  );
  const [newSubjectName, setNewSubjectName] = useState('');

  // Quick Add Task modal/inline state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskSubject, setNewTaskSubject] = useState('');
  const [newTaskType, setNewTaskType] =
    useState<StudyPlanTaskType>('Concept');
  const [newTaskPriority, setNewTaskPriority] =
    useState<StudyPlanTaskPriority>('High');
  const [newTaskMinutes, setNewTaskMinutes] = useState<number>(60);

  // Day target inline editing
  const [editingDayTarget, setEditingDayTarget] = useState(false);
  const [dayTargetDraft, setDayTargetDraft] = useState('');
  const [dayHoursDraft, setDayHoursDraft] = useState<number>(6);

  // Saved plan rename
  const [renamingPlanId, setRenamingPlanId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Reschedule dropdown selection per task
  const [targetDayMap, setTargetDayMap] = useState<Record<string, number>>({});

  const effectiveTotalDays =
    durationPreset === 'custom'
      ? Math.max(1, Math.min(365, Math.round(customDays) || 1))
      : durationPreset;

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

  const showNotice = (msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? '' : prev));
    }, 4000);
  };

  const handleAddBuilderSubject = () => {
    const trimmed = newSubjectName.trim();
    if (!trimmed) return;
    if (
      builderSubjects.some(
        (s) => s.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setNewSubjectName('');
      return;
    }
    const nextColor =
      SUBJECT_COLOR_PALETTE[
        builderSubjects.length % SUBJECT_COLOR_PALETTE.length
      ];
    const nextList = [
      ...builderSubjects,
      { name: trimmed, color: nextColor, weightPercent: 25 },
    ];
    const evenWeight = Math.round(100 / nextList.length);
    setBuilderSubjects(
      nextList.map((s) => ({ ...s, weightPercent: evenWeight }))
    );
    setNewSubjectName('');
  };

  const handleRemoveBuilderSubject = (name: string) => {
    if (builderSubjects.length <= 1) return;
    setBuilderSubjects((prev) => prev.filter((s) => s.name !== name));
  };

  const handleCreateLocalPlan = (mode: 'template' | 'manual') => {
    const plan = generateStructuredStudyPlan(
      {
        title: builderTitle,
        examGoal: builderGoal,
        durationPreset,
        totalDays: effectiveTotalDays,
        startDate,
        dailyStudyHours: dailyHours,
        subjects: builderSubjects,
        syllabusTopics,
      },
      mode
    );
    onSaveStudyPlan(plan, true);
    setSelectedDayNum(1);
    setActiveTab('planner');
    showNotice(
      mode === 'template'
        ? `Created ${plan.totalDays}-day structured study plan.`
        : `Created blank ${plan.totalDays}-day custom plan.`
    );
  };

  const handleExportPdf = async () => {
    if (!activePlan || pdfExporting) return;
    setPdfExporting(true);
    try {
      const bytes = await exportStudyPlanToPdf(activePlan, todayStr);
      const blob = new Blob([bytes.buffer as ArrayBuffer], {
        type: 'application/pdf',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeTitle = activePlan.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      a.href = url;
      a.download = `${safeTitle || 'study-plan'}-${activePlan.totalDays}d.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      showNotice('Study plan PDF exported.');
    } catch {
      showNotice('Could not generate PDF export.');
    } finally {
      setPdfExporting(false);
    }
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

  const handleAddTaskToCurrentDay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || !currentDay || !newTaskTitle.trim()) return;
    const chosenSubjectName =
      newTaskSubject || activePlan.subjects[0]?.name || 'General Study';
    const subColor =
      activePlan.subjects.find((s) => s.name === chosenSubjectName)?.color ||
      '#00D68F';

    const newTask: StudyPlanTask = {
      id: `spt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      subjectName: chosenSubjectName,
      subjectColor: subColor,
      title: newTaskTitle.trim(),
      taskType: newTaskType,
      priority: newTaskPriority,
      estimatedMinutes: Math.max(15, Math.min(480, Number(newTaskMinutes) || 60)),
      completedMinutes: 0,
      status: 'pending',
    };

    const updated: StudyPlan = {
      ...activePlan,
      updatedAt: new Date().toISOString(),
      days: activePlan.days.map((d) =>
        d.dayNumber === currentDay.dayNumber
          ? { ...d, tasks: [...d.tasks, newTask] }
          : d
      ),
    };
    onSaveStudyPlan(updated, false);
    setNewTaskTitle('');
  };

  const handleDeleteTask = (dayNumber: number, taskId: string) => {
    if (!activePlan) return;
    const updated: StudyPlan = {
      ...activePlan,
      updatedAt: new Date().toISOString(),
      days: activePlan.days.map((d) =>
        d.dayNumber === dayNumber
          ? { ...d, tasks: d.tasks.filter((t) => t.id !== taskId) }
          : d
      ),
    };
    onSaveStudyPlan(updated, false);
  };

  const handleSaveDayTarget = () => {
    if (!activePlan || !currentDay) return;
    const updated: StudyPlan = {
      ...activePlan,
      updatedAt: new Date().toISOString(),
      days: activePlan.days.map((d) =>
        d.dayNumber === currentDay.dayNumber
          ? {
              ...d,
              dayTarget: dayTargetDraft.trim() || d.dayTarget,
              targetHours: Math.max(
                0.5,
                Math.min(18, Number(dayHoursDraft) || d.targetHours)
              ),
            }
          : d
      ),
    };
    onSaveStudyPlan(updated, false);
    setEditingDayTarget(false);
    showNotice(`Updated Day ${currentDay.dayNumber} target.`);
  };

  const handleRescheduleToDay = (
    fromDayNumber: number,
    taskId: string,
    toDayNumber: number
  ) => {
    if (!activePlan) return;
    const nextPlan = rescheduleSingleTask(
      activePlan,
      fromDayNumber,
      taskId,
      toDayNumber
    );
    onSaveStudyPlan(nextPlan, false);
    showNotice(`Task rescheduled to Day ${toDayNumber}.`);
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
      `Balanced and rescheduled ${movedCount} missed/overdue task${movedCount === 1 ? '' : 's'} across upcoming days.`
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
      {
        ...activePlan,
        weeklyReviews: updatedReviews,
        updatedAt: nowIso,
      },
      false
    );
  };

  const handleDuplicatePlan = (plan: StudyPlan) => {
    const nowIso = new Date().toISOString();
    const copy: StudyPlan = {
      ...plan,
      id: `plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: `${plan.title} (Copy)`,
      createdAt: nowIso,
      updatedAt: nowIso,
      days: plan.days.map((d) => ({
        ...d,
        tasks: d.tasks.map((t, idx) => ({
          ...t,
          id: `spt_cp_${Date.now()}_${d.dayNumber}_${idx}`,
        })),
      })),
    };
    onSaveStudyPlan(copy, true);
    showNotice('Saved plan duplicated.');
  };

  const todayPlanDay = activePlan?.days.find((d) => d.date === todayStr);
  const tomorrowPlanDay = activePlan?.days.find(
    (d) =>
      d.dayNumber ===
      ((todayPlanDay?.dayNumber ?? currentDay?.dayNumber ?? 1) + 1)
  );

  const visibleTasks = useMemo(() => {
    if (!currentDay) return [];
    if (subjectFilter === 'ALL') return currentDay.tasks;
    return currentDay.tasks.filter((t) => t.subjectName === subjectFilter);
  }, [currentDay, subjectFilter]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div className="space-y-1 min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-[#F5F7F7]">
            Study Plan Master
          </h1>
          {activePlan ? (
            <p className="text-xs sm:text-sm text-[#929B9B] truncate">
              {activePlan.title} <span aria-hidden="true">·</span>{' '}
              {activePlan.totalDays} Days <span aria-hidden="true">·</span>{' '}
              {activePlan.dailyStudyHours}h/day{' '}
              <span aria-hidden="true">·</span> {activePlan.examGoal}
            </p>
          ) : (
            <p className="text-xs sm:text-sm text-[#929B9B]">
              15, 30, 50, 60, 90 &amp; custom-day study roadmaps with structured
              templates, checklists, rescheduling &amp; PDF export.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {plans.length > 0 && (
            <select
              aria-label="Select saved study plan"
              value={activePlan?.id || ''}
              onChange={(e) => {
                onSelectActiveStudyPlan(e.target.value);
                setSelectedDayNum(1);
              }}
              className="h-10 px-3 rounded-xl bg-[#121719] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] max-w-[220px]"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.totalDays}d)
                </option>
              ))}
            </select>
          )}

          {activePlan && (
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={pdfExporting}
              className="h-10 px-3.5 rounded-xl bg-[#121719] border border-white/[0.1] text-xs font-semibold text-[#F5F7F7] hover:border-[#438BFF]/60 flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {pdfExporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4 text-[#438BFF]" />
              )}
              <span>Export PDF</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('builder')}
            className="h-10 px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Plan</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {statusBanner && (
        <div className="rounded-xl bg-[#00D68F]/12 border border-[#00D68F]/35 px-4 py-2.5 text-xs font-medium text-[#00D68F] flex items-center justify-between">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner('')}
            className="text-xs underline ml-3"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            {
              id: 'planner',
              label: 'Planner & Checklists',
              icon: ClipboardCheck,
            },
            {
              id: 'builder',
              label: 'Create Plan',
              icon: Plus,
            },
            {
              id: 'reschedule',
              label: `Missed & Reschedule${missedEntries.length > 0 ? ` (${missedEntries.length})` : ''}`,
              icon: CalendarClock,
            },
            {
              id: 'reviews',
              label: 'Weekly Reviews',
              icon: BookOpen,
            },
            {
              id: 'analytics',
              label: `Analytics & Saved (${plans.length})`,
              icon: BarChart3,
            },
          ] as Array<{
            id: PlanTabId;
            label: string;
            icon: React.FC<{ className?: string }>;
          }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`h-10 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-[#00D68F]/15 border-[#00D68F]/40 text-[#00D68F]'
                  : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PLANNER & CHECKLISTS */}
      {activeTab === 'planner' && (
        <>
          {!activePlan || !analytics || !currentDay ? (
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-8 text-center space-y-4">
              <FolderKanban className="w-10 h-10 text-[#00D68F] mx-auto" />
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="font-display text-lg font-bold text-[#F5F7F7]">
                  No Study Plan Selected Yet
                </h2>
                <p className="text-sm text-[#929B9B]">
                  Create a 15, 30, 50, 60, 90, or custom-day roadmap using AI
                  generation or structured syllabus templates.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                {([15, 30, 50, 60, 90] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => {
                      setDurationPreset(days);
                      setActiveTab('builder');
                    }}
                    className="h-10 px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-semibold text-[#F5F7F7] hover:border-[#00D68F]/50"
                  >
                    Start {days}-Day Plan
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setActiveTab('builder')}
                  className="h-10 px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold"
                >
                  Open Plan Builder
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Top 4 KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-1">
                  <div className="text-xs text-[#929B9B]">Plan Completion</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#00D68F]">
                    {analytics.completionRatePercent}%
                  </div>
                  <div className="text-xs text-[#929B9B] tabular-nums">
                    {analytics.completedTasks} / {analytics.totalTasks} tasks
                    done
                  </div>
                </div>

                <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-1">
                  <div className="text-xs text-[#929B9B]">Study Hours</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                    {(analytics.totalCompletedMinutes / 60).toFixed(1)}h
                  </div>
                  <div className="text-xs text-[#929B9B] tabular-nums">
                    of {(analytics.totalPlannedMinutes / 60).toFixed(1)}h
                    planned
                  </div>
                </div>

                <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-1">
                  <div className="text-xs text-[#929B9B]">Active Streak</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#438BFF]">
                    {analytics.currentStreakDays}d
                  </div>
                  <div className="text-xs text-[#929B9B] tabular-nums">
                    {analytics.daysWithCompletedWork} active days logged
                  </div>
                </div>

                <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-1">
                  <div className="text-xs text-[#929B9B]">Missed / Overdue</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                    {missedEntries.length}
                  </div>
                  <div className="text-xs text-[#929B9B]">
                    {missedEntries.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setActiveTab('reschedule')}
                        className="text-amber-600 dark:text-amber-400 hover:underline font-medium"
                      >
                        Reschedule missed tasks
                      </button>
                    ) : (
                      'All scheduled tasks on track'
                    )}
                  </div>
                </div>
              </div>

              {/* 2-Column Workspace: Day Timeline Sidebar + Day Checklist Stage */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Day Navigator */}
                <div className="lg:col-span-4 rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#F5F7F7]">
                      Day-Wise Schedule ({activePlan.totalDays}d)
                    </h2>
                    {todayPlanDay && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedDayNum(todayPlanDay.dayNumber)
                        }
                        className="text-xs font-semibold text-[#00D68F] hover:underline"
                      >
                        Jump to Today
                      </button>
                    )}
                  </div>

                  <div className="max-h-[540px] overflow-y-auto space-y-1.5 pr-1">
                    {activePlan.days.map((day) => {
                      const doneCount = day.tasks.filter(
                        (t) => t.status === 'completed'
                      ).length;
                      const totalCount = day.tasks.length;
                      const isToday = day.date === todayStr;
                      const isSelected = day.dayNumber === currentDay.dayNumber;
                      const hasOverdue =
                        day.date < todayStr &&
                        day.tasks.some((t) => t.status !== 'completed');

                      return (
                        <button
                          key={day.dayNumber}
                          type="button"
                          onClick={() => {
                            setSelectedDayNum(day.dayNumber);
                            setEditingDayTarget(false);
                          }}
                          className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors ${
                            isSelected
                              ? 'bg-[#00D68F]/12 border-[#00D68F]/45'
                              : 'bg-[#0D1012] border-white/[0.06] hover:border-slate-300 dark:hover:border-white/[0.16]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#F5F7F7] tabular-nums">
                              Day {day.dayNumber}{' '}
                              <span className="font-normal text-[#929B9B]">
                                · {formatShortDate(day.date)}
                              </span>
                              {isToday && (
                                <span className="ml-1.5 text-[#00D68F] font-semibold">
                                  Today
                                </span>
                              )}
                            </span>
                            <span
                              className={`text-xs font-mono tabular-nums ${
                                hasOverdue
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : totalCount > 0 && doneCount === totalCount
                                    ? 'text-[#00D68F]'
                                    : 'text-[#929B9B]'
                              }`}
                            >
                              {doneCount}/{totalCount}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#929B9B] truncate mt-0.5">
                            {day.dayTarget}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right Day Target & Task Checklist */}
                <div className="lg:col-span-8 space-y-5">
                  {/* Day Header & Editable Target */}
                  <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div className="space-y-1">
                        <div className="text-xs text-[#929B9B] font-medium">
                          Day {currentDay.dayNumber} of {activePlan.totalDays}{' '}
                          <span aria-hidden="true">·</span> {currentDay.date}{' '}
                          <span aria-hidden="true">·</span> {currentDay.phase}
                        </div>
                        {!editingDayTarget ? (
                          <h2 className="font-display text-lg font-bold text-[#F5F7F7]">
                            {currentDay.dayTarget}
                          </h2>
                        ) : (
                          <div className="space-y-2 pt-1">
                            <input
                              type="text"
                              value={dayTargetDraft}
                              onChange={(e) =>
                                setDayTargetDraft(e.target.value)
                              }
                              className="w-full h-10 px-3 rounded-xl bg-[#0D1012] border border-slate-300 dark:border-white/[0.15] text-sm text-[#F5F7F7]"
                              placeholder="Day study target"
                            />
                            <div className="flex items-center gap-2">
                              <label className="text-xs text-[#929B9B]">
                                Target Hours:
                              </label>
                              <input
                                type="number"
                                min={0.5}
                                max={18}
                                step={0.5}
                                value={dayHoursDraft}
                                onChange={(e) =>
                                  setDayHoursDraft(Number(e.target.value))
                                }
                                className="w-24 h-9 px-2.5 rounded-lg bg-[#0D1012] border border-slate-300 dark:border-white/[0.15] text-xs font-mono text-[#F5F7F7]"
                              />
                              <button
                                type="button"
                                onClick={handleSaveDayTarget}
                                className="h-9 px-3 rounded-lg bg-[#00D68F] text-[#050607] text-xs font-bold"
                              >
                                Save Target
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingDayTarget(false)}
                                className="h-9 px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs text-[#929B9B]"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {!editingDayTarget && (
                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <div className="text-sm font-mono font-bold tabular-nums text-[#F5F7F7]">
                              {currentDay.targetHours}h target
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-[#929B9B]">
                              {(
                                currentDay.tasks.reduce(
                                  (a, t) => a + t.estimatedMinutes,
                                  0
                                ) / 60
                              ).toFixed(1)}
                              h scheduled
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setDayTargetDraft(currentDay.dayTarget);
                              setDayHoursDraft(currentDay.targetHours);
                              setEditingDayTarget(true);
                            }}
                            className="h-9 px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:border-white/[0.25]"
                          >
                            Edit Day
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Subject Filter Bar */}
                    <div className="flex items-center gap-1.5 flex-wrap border-t border-white/[0.06] pt-3">
                      <button
                        type="button"
                        onClick={() => setSubjectFilter('ALL')}
                        className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors ${
                          subjectFilter === 'ALL'
                            ? 'bg-[#00D68F] text-[#050607] font-bold'
                            : 'bg-[#0D1012] text-[#929B9B] hover:text-[#F5F7F7]'
                        }`}
                      >
                        All Subjects
                      </button>
                      {activePlan.subjects.map((sub) => (
                        <button
                          key={sub.name}
                          type="button"
                          onClick={() => setSubjectFilter(sub.name)}
                          className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                            subjectFilter === sub.name
                              ? 'bg-[#438BFF] text-white font-semibold'
                              : 'bg-[#0D1012] text-[#929B9B] hover:text-[#F5F7F7]'
                          }`}
                        >
                          <span>{sub.name}</span>
                        </button>
                      ))}
                    </div>

                    {/* Task Checklist */}
                    <div className="divide-y divide-white/[0.06]">
                      {visibleTasks.length === 0 ? (
                        <div className="py-8 text-center text-sm text-[#929B9B]">
                          No tasks scheduled for this filter yet. Add a
                          subject-wise task below.
                        </div>
                      ) : (
                        visibleTasks.map((task) => {
                          const isCompleted = task.status === 'completed';
                          const isMissed =
                            task.status === 'missed' ||
                            (task.status === 'pending' &&
                              currentDay.date < todayStr);
                          return (
                            <div
                              key={task.id}
                              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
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
                                  aria-label={`Toggle task ${task.title}`}
                                  className={`mt-0.5 w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                                    isCompleted
                                      ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                                      : 'bg-[#0D1012] border-slate-300 dark:border-white/[0.2] hover:border-[#00D68F]'
                                  }`}
                                >
                                  {isCompleted && (
                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                  )}
                                </button>

                                <div className="min-w-0 space-y-0.5">
                                  <div
                                    className={`text-sm font-medium ${
                                      isCompleted
                                        ? 'line-through text-[#929B9B]'
                                        : 'text-[#F5F7F7]'
                                    }`}
                                  >
                                    {task.title}
                                  </div>
                                  <div className="text-xs text-[#929B9B] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span
                                      className="font-semibold"
                                      style={{ color: task.subjectColor }}
                                    >
                                      {task.subjectName}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">
                                      {task.estimatedMinutes}m
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{task.taskType}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{task.priority}</span>
                                    {task.rescheduledFromDay && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="text-[#438BFF]">
                                          Moved from Day{' '}
                                          {task.rescheduledFromDay}
                                        </span>
                                      </>
                                    )}
                                    {isMissed && !isCompleted && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                          Needs Reschedule
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0 pl-9 sm:pl-0">
                                {!isCompleted && task.status !== 'missed' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleTaskStatus(
                                        currentDay.dayNumber,
                                        task.id,
                                        'missed'
                                      )
                                    }
                                    className="h-8 px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:border-amber-500/50"
                                  >
                                    Mark Missed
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
                                      className="h-8 px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] font-medium text-[#438BFF] hover:border-[#438BFF]/50"
                                    >
                                      Next Day
                                    </button>
                                  )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteTask(
                                      currentDay.dayNumber,
                                      task.id
                                    )
                                  }
                                  aria-label={`Delete task ${task.title}`}
                                  className="h-8 w-8 rounded-lg bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#929B9B] hover:text-rose-400"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Quick Add Subject Task to Selected Day */}
                  <form
                    onSubmit={handleAddTaskToCurrentDay}
                    className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-3"
                  >
                    <div className="text-xs font-semibold text-[#F5F7F7]">
                      Add Task to Day {currentDay.dayNumber}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="text"
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder="Task description (e.g., Solve 30 Calculus PYQs)"
                        className="sm:col-span-4 h-10 px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7]"
                      />
                      <select
                        value={
                          newTaskSubject || activePlan.subjects[0]?.name || ''
                        }
                        onChange={(e) => setNewTaskSubject(e.target.value)}
                        className="sm:col-span-2 h-10 px-2.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7]"
                      >
                        {activePlan.subjects.map((s) => (
                          <option key={s.name} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={newTaskType}
                        onChange={(e) =>
                          setNewTaskType(e.target.value as StudyPlanTaskType)
                        }
                        className="sm:col-span-2 h-10 px-2.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7]"
                      >
                        <option value="Concept">Concept</option>
                        <option value="Practice">Practice</option>
                        <option value="Revision">Revision</option>
                        <option value="Mock Test">Mock Test</option>
                      </select>
                      <select
                        value={newTaskPriority}
                        onChange={(e) =>
                          setNewTaskPriority(
                            e.target.value as StudyPlanTaskPriority
                          )
                        }
                        aria-label="Task priority"
                        className="sm:col-span-1 h-10 px-2 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7]"
                      >
                        <option value="High">High</option>
                        <option value="Medium">Med</option>
                        <option value="Normal">Norm</option>
                      </select>
                      <input
                        type="number"
                        min={15}
                        max={480}
                        step={15}
                        value={newTaskMinutes}
                        onChange={(e) =>
                          setNewTaskMinutes(Number(e.target.value))
                        }
                        aria-label="Estimated minutes"
                        className="sm:col-span-1 h-10 px-2 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-mono text-[#F5F7F7]"
                      />
                      <button
                        type="submit"
                        className="sm:col-span-2 h-10 px-3 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold hover:opacity-90 flex items-center justify-center gap-1"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Task</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: CREATE PLAN */}
      {activeTab === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[#F5F7F7]">
                Build a 15 / 30 / 50 / 60 / 90 or Custom-Day Plan
              </h2>
              <p className="text-xs text-[#929B9B]">
                Configure duration, daily study hours, subject mix, and syllabus
                topics—then build a structured offline template or custom plan.
              </p>
            </div>

            {/* Duration Presets */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#F5F7F7]">
                Plan Duration
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={String(preset.value)}
                    type="button"
                    onClick={() => setDurationPreset(preset.value)}
                    className={`h-10 px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      durationPreset === preset.value
                        ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              {durationPreset === 'custom' && (
                <div className="pt-2 flex items-center gap-3">
                  <label className="text-xs text-[#929B9B]">
                    Custom Day Count (1–365):
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={customDays}
                    onChange={(e) => setCustomDays(Number(e.target.value))}
                    className="w-28 h-10 px-3 rounded-xl bg-[#0D1012] border border-white/[0.12] text-sm font-mono text-[#F5F7F7]"
                  />
                </div>
              )}
            </div>

            {/* Title & Goal */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#F5F7F7]">
                  Plan Title (optional)
                </label>
                <input
                  type="text"
                  value={builderTitle}
                  onChange={(e) => setBuilderTitle(e.target.value)}
                  placeholder={`${effectiveTotalDays}-Day Target Roadmap`}
                  className="w-full h-10 px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-sm text-[#F5F7F7]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#F5F7F7]">
                  Target Exam or Academic Goal
                </label>
                <input
                  type="text"
                  value={builderGoal}
                  onChange={(e) => setBuilderGoal(e.target.value)}
                  placeholder="e.g., SSC CGL Tier-1, GATE CS, UPSC Prelims"
                  className="w-full h-10 px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-sm text-[#F5F7F7]"
                />
              </div>
            </div>

            {/* Start Date & Daily Study Hours */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#F5F7F7]">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-sm font-mono text-[#F5F7F7]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#F5F7F7]">
                  Daily Study Hours:{' '}
                  <span className="font-mono text-[#00D68F]">
                    {dailyHours}h / day
                  </span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={14}
                  step={0.5}
                  value={dailyHours}
                  onChange={(e) => setDailyHours(Number(e.target.value))}
                  className="w-full accent-[#00D68F] mt-2"
                />
              </div>
            </div>

            {/* Subjects Config */}
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-[#F5F7F7]">
                Subjects Included ({builderSubjects.length})
              </label>
              <div className="flex flex-wrap gap-2">
                {builderSubjects.map((sub) => (
                  <div
                    key={sub.name}
                    className="h-9 px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] flex items-center gap-2 text-xs text-[#F5F7F7]"
                  >
                    <span
                      className="font-semibold"
                      style={{ color: sub.color }}
                    >
                      {sub.name}
                    </span>
                    {builderSubjects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveBuilderSubject(sub.name)}
                        aria-label={`Remove ${sub.name}`}
                        className="text-[#929B9B] hover:text-rose-400"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddBuilderSubject();
                    }
                  }}
                  placeholder="Add subject (e.g., Quantitative Aptitude, Polity)"
                  className="flex-1 h-10 px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7]"
                />
                <button
                  type="button"
                  onClick={handleAddBuilderSubject}
                  className="h-10 px-4 rounded-xl bg-[#0D1012] border border-white/[0.12] text-xs font-semibold text-[#F5F7F7] hover:border-[#00D68F]"
                >
                  Add Subject
                </button>
              </div>
            </div>

            {/* Syllabus Topics */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#F5F7F7]">
                Key Syllabus Topics / Chapters (comma or line separated)
              </label>
              <textarea
                rows={3}
                value={syllabusTopics}
                onChange={(e) => setSyllabusTopics(e.target.value)}
                placeholder="e.g., Percentages & Profit Loss, Constitutional Framework, Linear Algebra, Data Interpretation, Full Mock Analysis"
                className="w-full p-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7]"
              />
            </div>

            {/* Generation Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/[0.08]">

              <button
                type="button"
                onClick={() => handleCreateLocalPlan('template')}
                className="h-11 px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold hover:opacity-90"
              >
                Build Structured Template Plan
              </button>

              <button
                type="button"
                onClick={() => handleCreateLocalPlan('manual')}
                className="h-11 px-4 rounded-xl bg-[#0D1012] border border-white/[0.12] text-xs font-semibold text-[#F5F7F7] hover:border-white/[0.25]"
              >
                Create Blank Manual Plan
              </button>
            </div>
          </div>

          {/* Right Summary Card */}
          <div className="lg:col-span-4 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
            <h3 className="font-display text-sm font-bold text-[#F5F7F7]">
              Plan Blueprint Summary
            </h3>
            <div className="divide-y divide-white/[0.06] text-xs">
              <div className="py-2.5 flex justify-between">
                <span className="text-[#929B9B]">Duration</span>
                <span className="font-mono font-semibold text-[#F5F7F7] tabular-nums">
                  {effectiveTotalDays} Days (
                  {Math.ceil(effectiveTotalDays / 7)} Weeks)
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[#929B9B]">Daily Commitment</span>
                <span className="font-mono font-semibold text-[#F5F7F7] tabular-nums">
                  {dailyHours}h / day
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[#929B9B]">Total Planned Hours</span>
                <span className="font-mono font-semibold text-[#00D68F] tabular-nums">
                  {(effectiveTotalDays * dailyHours).toFixed(0)}h
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[#929B9B]">Subjects</span>
                <span className="font-mono font-semibold text-[#F5F7F7] tabular-nums">
                  {builderSubjects.length}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[#929B9B]">Weekly Review Cycles</span>
                <span className="font-mono font-semibold text-[#438BFF] tabular-nums">
                  {Math.ceil(effectiveTotalDays / 7)} Checkpoints
                </span>
              </div>
            </div>
            <p className="text-xs text-[#929B9B] leading-relaxed">
              Plans support day-by-day checklist editing, automatic missed-task
              balancing, weekly self-reviews, and printable multi-page A4 PDF
              export.
            </p>
          </div>
        </div>
      )}

      {/* TAB 3: MISSED-TASK RESCHEDULING */}
      {activeTab === 'reschedule' && (
        <div className="space-y-5">
          {!activePlan ? (
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-8 text-center text-sm text-[#929B9B]">
              Create or select a study plan first to manage missed-task
              rescheduling.
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-[#F5F7F7]">
                    Missed &amp; Overdue Task Rescheduler
                  </h2>
                  <p className="text-xs text-[#929B9B]">
                    {missedEntries.length} overdue or marked-missed task
                    {missedEntries.length === 1 ? '' : 's'} detected in{' '}
                    {activePlan.title}.
                  </p>
                </div>

                {missedEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={handleAutoDistributeMissed}
                    className="h-10 px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Auto-Distribute All Missed Tasks</span>
                  </button>
                )}
              </div>

              {missedEntries.length === 0 ? (
                <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-10 text-center space-y-2">
                  <CheckCircle2 className="w-9 h-9 text-[#00D68F] mx-auto" />
                  <div className="font-display text-base font-bold text-[#F5F7F7]">
                    Zero Missed Tasks
                  </div>
                  <p className="text-xs text-[#929B9B]">
                    All scheduled tasks prior to {todayStr} are completed or
                    cleanly planned ahead.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#121719] border border-white/[0.08] divide-y divide-white/[0.06]">
                  {missedEntries.map((entry) => {
                    const defaultDest =
                      todayPlanDay?.dayNumber ??
                      tomorrowPlanDay?.dayNumber ??
                      activePlan.totalDays;
                    const chosenDay =
                      targetDayMap[entry.task.id] ?? defaultDest;
                    return (
                      <div
                        key={entry.task.id}
                        className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="text-sm font-semibold text-[#F5F7F7]">
                            {entry.task.title}
                          </div>
                          <div className="text-xs text-[#929B9B] flex flex-wrap items-center gap-2">
                            <span
                              className="font-semibold"
                              style={{ color: entry.task.subjectColor }}
                            >
                              {entry.task.subjectName}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Original: Day {entry.dayNumber} ({entry.date})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {entry.task.estimatedMinutes}m
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-600 dark:text-amber-400 font-medium">
                              {entry.reason === 'explicit_missed'
                                ? 'Marked Missed'
                                : 'Past Scheduled Date'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {todayPlanDay && (
                            <button
                              type="button"
                              onClick={() =>
                                handleRescheduleToDay(
                                  entry.dayNumber,
                                  entry.task.id,
                                  todayPlanDay.dayNumber
                                )
                              }
                              className="h-9 px-3 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/40 text-xs font-semibold text-[#00D68F]"
                            >
                              Move to Today (Day {todayPlanDay.dayNumber})
                            </button>
                          )}

                          <select
                            aria-label="Target reschedule day"
                            value={chosenDay}
                            onChange={(e) =>
                              setTargetDayMap((prev) => ({
                                ...prev,
                                [entry.task.id]: Number(e.target.value),
                              }))
                            }
                            className="h-9 px-2.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7]"
                          >
                            {activePlan.days.map((d) => (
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
                                chosenDay
                              )
                            }
                            className="h-9 px-3 rounded-xl bg-[#438BFF] text-white text-xs font-semibold flex items-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Move</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: WEEKLY REVIEWS */}
      {activeTab === 'reviews' && (
        <div className="space-y-4">
          {!activePlan || !analytics ? (
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-8 text-center text-sm text-[#929B9B]">
              Create or select a study plan to track weekly reviews.
            </div>
          ) : (
            analytics.weeklyBreakdown.map((wk) => {
              const review = activePlan.weeklyReviews.find(
                (r) => r.weekNumber === wk.weekNumber
              ) || {
                weekNumber: wk.weekNumber,
                confidenceRating: 3,
                keyWins: '',
                bottlenecks: '',
                nextWeekFocus: '',
                updatedAt: activePlan.updatedAt,
              };

              return (
                <div
                  key={wk.weekNumber}
                  className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-[#F5F7F7]">
                        Week {wk.weekNumber} Review{' '}
                        <span className="text-xs font-normal text-[#929B9B]">
                          · Days {wk.startDay}–{wk.endDay}
                        </span>
                      </h3>
                      <p className="text-xs text-[#929B9B] font-mono tabular-nums mt-0.5">
                        {wk.completedTasks}/{wk.totalTasks} tasks ({wk.percent}%)
                        · {(wk.completedMinutes / 60).toFixed(1)}h /{' '}
                        {(wk.plannedMinutes / 60).toFixed(1)}h ·{' '}
                        {wk.missedTasks} missed/overdue
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-[#929B9B] mr-1">
                        Confidence:
                      </span>
                      {[1, 2, 3, 4, 5].map((rating) => (
                        <button
                          key={rating}
                          type="button"
                          onClick={() =>
                            handleUpdateWeeklyReview(wk.weekNumber, {
                              confidenceRating: rating,
                            })
                          }
                          className={`w-7 h-7 rounded-lg text-xs font-mono font-bold border ${
                            review.confidenceRating >= rating
                              ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                              : 'bg-[#0D1012] border-white/[0.1] text-[#929B9B]'
                          }`}
                        >
                          {rating}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#F5F7F7]">
                        Key Wins &amp; Completed Chapters
                      </label>
                      <textarea
                        rows={2}
                        value={review.keyWins}
                        onChange={(e) =>
                          handleUpdateWeeklyReview(wk.weekNumber, {
                            keyWins: e.target.value,
                          })
                        }
                        placeholder="Topics mastered this week..."
                        className="w-full p-2.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#F5F7F7]">
                        Bottlenecks / Weak Areas
                      </label>
                      <textarea
                        rows={2}
                        value={review.bottlenecks}
                        onChange={(e) =>
                          handleUpdateWeeklyReview(wk.weekNumber, {
                            bottlenecks: e.target.value,
                          })
                        }
                        placeholder="Concepts needing extra practice..."
                        className="w-full p-2.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#F5F7F7]">
                        Next Week Adjustment Focus
                      </label>
                      <textarea
                        rows={2}
                        value={review.nextWeekFocus}
                        onChange={(e) =>
                          handleUpdateWeeklyReview(wk.weekNumber, {
                            nextWeekFocus: e.target.value,
                          })
                        }
                        placeholder="Priority shift or mock test plan..."
                        className="w-full p-2.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7]"
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 5: PROGRESS ANALYTICS & SAVED PLANS */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {activePlan && analytics && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Subject Progress Breakdown */}
              <div className="lg:col-span-6 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
                <h2 className="font-display text-base font-bold text-[#F5F7F7]">
                  Subject-Wise Progress Breakdown
                </h2>
                <div className="space-y-3.5">
                  {analytics.subjectBreakdown.map((sub) => (
                    <div key={sub.subjectName} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F5F7F7]">
                          {sub.subjectName}
                        </span>
                        <span className="font-mono tabular-nums text-[#929B9B]">
                          {sub.completedTasks}/{sub.totalTasks} tasks (
                          {sub.percent}%) ·{' '}
                          {(sub.completedMinutes / 60).toFixed(1)}h /{' '}
                          {(sub.plannedMinutes / 60).toFixed(1)}h
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#0D1012] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${sub.percent}%`,
                            backgroundColor: sub.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Weekly Hours Bar Chart */}
              <div className="lg:col-span-6 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
                <h2 className="font-display text-base font-bold text-[#F5F7F7]">
                  Weekly Hours: Completed vs. Planned
                </h2>
                <div className="space-y-3">
                  {analytics.weeklyBreakdown.map((wk) => {
                    const plannedHrs = wk.plannedMinutes / 60;
                    const completedHrs = wk.completedMinutes / 60;
                    const pct =
                      plannedHrs > 0
                        ? Math.min(
                            100,
                            Math.round((completedHrs / plannedHrs) * 100)
                          )
                        : 0;
                    return (
                      <div key={wk.weekNumber} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-[#F5F7F7] font-medium">
                            Week {wk.weekNumber} (Days {wk.startDay}–{wk.endDay}
                            )
                          </span>
                          <span className="font-mono tabular-nums text-[#929B9B]">
                            {completedHrs.toFixed(1)}h / {plannedHrs.toFixed(1)}
                            h ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-[#0D1012] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#438BFF]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Saved Plans Library */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#F5F7F7]">
                Saved Study Plans ({plans.length})
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('builder')}
                className="h-9 px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Create Plan</span>
              </button>
            </div>

            {plans.length === 0 ? (
              <p className="text-sm text-[#929B9B]">
                No saved plans yet. Use Create Plan to save your first
                study plan.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {plans.map((p) => {
                  const pAnalytics = computeStudyPlanAnalytics(p, todayStr);
                  const isActive = activePlan?.id === p.id;
                  const isRenaming = renamingPlanId === p.id;

                  return (
                    <div
                      key={p.id}
                      className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        {isRenaming ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              className="h-9 px-3 rounded-lg bg-[#0D1012] border border-slate-300 dark:border-white/[0.15] text-sm text-[#F5F7F7]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (renameDraft.trim()) {
                                  onSaveStudyPlan(
                                    {
                                      ...p,
                                      title: renameDraft.trim(),
                                      updatedAt: new Date().toISOString(),
                                    },
                                    false
                                  );
                                }
                                setRenamingPlanId(null);
                              }}
                              className="h-9 px-3 rounded-lg bg-[#00D68F] text-[#050607] text-xs font-bold"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <div className="text-sm font-bold text-[#F5F7F7] flex items-center gap-2">
                            <span>{p.title}</span>
                            {isActive && (
                              <span className="text-xs font-semibold text-[#00D68F]">
                                · Active
                              </span>
                            )}
                          </div>
                        )}
                        <div className="text-xs text-[#929B9B] font-mono tabular-nums">
                          {p.totalDays} Days · {p.dailyStudyHours}h/day ·{' '}
                          {pAnalytics.completionRatePercent}% complete (
                          {pAnalytics.completedTasks}/{pAnalytics.totalTasks}{' '}
                          tasks) · {p.generationSource.toUpperCase()} · Starts{' '}
                          {p.startDate}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectActiveStudyPlan(p.id);
                              setSelectedDayNum(1);
                              setActiveTab('planner');
                            }}
                            className="h-9 px-3 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/40 text-xs font-semibold text-[#00D68F]"
                          >
                            Open Plan
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingPlanId(p.id);
                            setRenameDraft(p.title);
                          }}
                          className="h-9 px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7]"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicatePlan(p)}
                          className="h-9 px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] flex items-center gap-1"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Duplicate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteStudyPlan(p.id)}
                          aria-label={`Delete plan ${p.title}`}
                          className="h-9 w-9 rounded-xl bg-[#0D1012] border border-white/[0.1] flex items-center justify-center text-[#929B9B] hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
