import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import {
  StudyPlan,
  StudyPlanSubjectConfig,
  StudyPlanTask,
  StudyPlanTaskStatus,
  StudyPlanTaskType,
} from '../../core/types';
import {
  SUBJECT_COLOR_PALETTE,
  formatDayHeaderDate,
  summarizeDayTarget,
} from '../../core/studyPlanEngine';

interface DayDraftItem {
  localId: string;
  originalTaskId?: string;
  subjectName: string;
  subjectColor: string;
  topic: string;
  estimatedMinutes: number;
  taskType: StudyPlanTaskType;
  status: StudyPlanTaskStatus;
  completedMinutes: number;
  completedAt?: string;
  rescheduledFromDay?: number;
}

interface DaySubjectModalProps {
  open: boolean;
  plan: StudyPlan | null;
  dayNumber: number;
  todayStr: string;
  onClose: () => void;
  onChangeDay: (nextDayNumber: number) => void;
  onSaveDay: (
    dayNumber: number,
    tasks: StudyPlanTask[],
    dayTarget: string,
    newSubjectsToAdd?: StudyPlanSubjectConfig[]
  ) => void;
  onRepeatDayToTargets: (
    sourceDayNumber: number,
    sourceTasks: StudyPlanTask[],
    mode: 'next6' | 'remaining_empty' | 'all_remaining',
    newSubjectsToAdd?: StudyPlanSubjectConfig[]
  ) => void;
}

const QUICK_DURATION_OPTIONS = [
  { minutes: 30, label: '30m' },
  { minutes: 60, label: '1h' },
  { minutes: 90, label: '1.5h' },
  { minutes: 120, label: '2h' },
  { minutes: 180, label: '3h' },
] as const;

const TASK_TYPE_OPTIONS: Array<{ value: StudyPlanTaskType; label: string }> = [
  { value: 'Concept', label: 'Study' },
  { value: 'Practice', label: 'Practice' },
  { value: 'Revision', label: 'Revision' },
  { value: 'Mock Test', label: 'Mock' },
];

function taskTypeLabel(t: StudyPlanTaskType): string {
  if (t === 'Concept') return 'Study';
  if (t === 'Mock Test') return 'Mock';
  return t;
}

function isAutoTitle(title: string, subjectName: string): boolean {
  const lower = title.trim().toLowerCase();
  const subLower = subjectName.trim().toLowerCase();
  return (
    !lower ||
    lower === subLower ||
    lower === `${subLower} study` ||
    lower === `${subLower} concept` ||
    lower === `${subLower} practice` ||
    lower === `${subLower} revision` ||
    lower === `${subLower} mock` ||
    lower === `${subLower} mock test`
  );
}

function tasksToDraft(tasks: StudyPlanTask[]): DayDraftItem[] {
  return tasks.map((t) => ({
    localId: t.id,
    originalTaskId: t.id,
    subjectName: t.subjectName,
    subjectColor: t.subjectColor,
    topic: isAutoTitle(t.title, t.subjectName) ? '' : t.title,
    estimatedMinutes: t.estimatedMinutes || 60,
    taskType: t.taskType || 'Concept',
    status: t.status,
    completedMinutes: t.completedMinutes,
    completedAt: t.completedAt,
    rescheduledFromDay: t.rescheduledFromDay,
  }));
}

function draftToTasks(items: DayDraftItem[]): StudyPlanTask[] {
  return items.map((item, idx) => {
    const cleanTopic = item.topic.trim();
    const title = cleanTopic || `${item.subjectName} ${taskTypeLabel(item.taskType)}`;
    return {
      id:
        item.originalTaskId ||
        `spt_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      subjectName: item.subjectName,
      subjectColor: item.subjectColor,
      title,
      taskType: item.taskType,
      priority: idx === 0 ? 'High' : idx === 1 ? 'Medium' : 'Normal',
      estimatedMinutes: Math.max(15, Math.min(480, item.estimatedMinutes || 60)),
      completedMinutes: item.completedMinutes,
      status: item.status,
      completedAt: item.completedAt,
      rescheduledFromDay: item.rescheduledFromDay,
    };
  });
}

export const DaySubjectModal: React.FC<DaySubjectModalProps> = ({
  open,
  plan,
  dayNumber,
  todayStr,
  onClose,
  onChangeDay,
  onSaveDay,
  onRepeatDayToTargets,
}) => {
  const [draftItems, setDraftItems] = useState<DayDraftItem[]>([]);
  const [addedSubjects, setAddedSubjects] = useState<StudyPlanSubjectConfig[]>([]);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [showRepeatMenu, setShowRepeatMenu] = useState(false);
  const [inlineFeedback, setInlineFeedback] = useState('');

  const currentDay = useMemo(() => {
    if (!plan) return null;
    return (
      plan.days.find((d) => d.dayNumber === dayNumber) || plan.days[0] || null
    );
  }, [plan, dayNumber]);

  const previousDay = useMemo(() => {
    if (!plan || !currentDay || currentDay.dayNumber <= 1) return null;
    return plan.days.find((d) => d.dayNumber === currentDay.dayNumber - 1) || null;
  }, [plan, currentDay]);

  // Sync draft whenever modal opens or user switches day
  useEffect(() => {
    if (!open || !currentDay) return;
    setDraftItems(tasksToDraft(currentDay.tasks));
    setAddedSubjects([]);
    setNewSubjectName('');
    setShowRepeatMenu(false);
    setInlineFeedback('');
  }, [open, currentDay?.dayNumber, plan?.id]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Combined subjects available inside the popup (plan subjects + newly added inline)
  const subjectCatalog = useMemo(() => {
    const base = plan?.subjects || [];
    const seen = new Set(base.map((s) => s.name.toLowerCase()));
    const combined = [...base];
    for (const s of addedSubjects) {
      if (!seen.has(s.name.toLowerCase())) {
        seen.add(s.name.toLowerCase());
        combined.push(s);
      }
    }
    // Also ensure any subject present on current day tasks appears
    for (const item of draftItems) {
      if (!seen.has(item.subjectName.toLowerCase())) {
        seen.add(item.subjectName.toLowerCase());
        combined.push({
          name: item.subjectName,
          color: item.subjectColor || SUBJECT_COLOR_PALETTE[0],
          weightPercent: 25,
        });
      }
    }
    return combined;
  }, [plan?.subjects, addedSubjects, draftItems]);

  if (!open || !plan || !currentDay) return null;

  const flashFeedback = (msg: string) => {
    setInlineFeedback(msg);
    window.setTimeout(() => {
      setInlineFeedback((prev) => (prev === msg ? '' : prev));
    }, 2200);
  };

  const totalDraftMinutes = draftItems.reduce(
    (sum, item) => sum + item.estimatedMinutes,
    0
  );
  const totalDraftHours = totalDraftMinutes / 60;
  const targetHours = currentDay.targetHours || plan.dailyStudyHours;
  const selectedSubjectCount = new Set(
    draftItems.map((i) => i.subjectName.toLowerCase())
  ).size;

  const plannedDaysCount = plan.days.filter((d) =>
    d.dayNumber === currentDay.dayNumber
      ? draftItems.length > 0
      : d.tasks.length > 0
  ).length;

  const commitCurrentDay = () => {
    const nextTasks = draftToTasks(draftItems);
    onSaveDay(
      currentDay.dayNumber,
      nextTasks,
      summarizeDayTarget(nextTasks),
      addedSubjects.length > 0 ? addedSubjects : undefined
    );
  };

  const handleToggleSubject = (sub: StudyPlanSubjectConfig) => {
    const exists = draftItems.some(
      (i) => i.subjectName.toLowerCase() === sub.name.toLowerCase()
    );
    if (exists) {
      setDraftItems((prev) =>
        prev.filter((i) => i.subjectName.toLowerCase() !== sub.name.toLowerCase())
      );
    } else {
      setDraftItems((prev) => [
        ...prev,
        {
          localId: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          subjectName: sub.name,
          subjectColor: sub.color,
          topic: '',
          estimatedMinutes: 60,
          taskType: 'Concept',
          status: 'pending',
          completedMinutes: 0,
        },
      ]);
    }
  };

  const handleAddExtraTopic = (sub: StudyPlanSubjectConfig) => {
    setDraftItems((prev) => [
      ...prev,
      {
        localId: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        subjectName: sub.name,
        subjectColor: sub.color,
        topic: '',
        estimatedMinutes: 60,
        taskType: 'Practice',
        status: 'pending',
        completedMinutes: 0,
      },
    ]);
  };

  const handleUpdateDraftItem = (
    localId: string,
    patch: Partial<Pick<DayDraftItem, 'topic' | 'estimatedMinutes' | 'taskType'>>
  ) => {
    setDraftItems((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveDraftItem = (localId: string) => {
    setDraftItems((prev) => prev.filter((item) => item.localId !== localId));
  };

  const handleAddNewSubject = () => {
    const trimmed = newSubjectName.trim();
    if (!trimmed) return;
    const existing = subjectCatalog.find(
      (s) => s.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      if (
        !draftItems.some(
          (i) => i.subjectName.toLowerCase() === existing.name.toLowerCase()
        )
      ) {
        handleToggleSubject(existing);
      }
      setNewSubjectName('');
      return;
    }

    const newSub: StudyPlanSubjectConfig = {
      name: trimmed,
      color: SUBJECT_COLOR_PALETTE[subjectCatalog.length % SUBJECT_COLOR_PALETTE.length],
      weightPercent: 25,
    };
    setAddedSubjects((prev) => [...prev, newSub]);
    setDraftItems((prev) => [
      ...prev,
      {
        localId: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        subjectName: newSub.name,
        subjectColor: newSub.color,
        topic: '',
        estimatedMinutes: 60,
        taskType: 'Concept',
        status: 'pending',
        completedMinutes: 0,
      },
    ]);
    setNewSubjectName('');
  };

  const handleCopyPreviousDay = () => {
    if (!previousDay || previousDay.tasks.length === 0) {
      flashFeedback(`Day ${currentDay.dayNumber - 1} has no subjects yet.`);
      return;
    }
    setDraftItems(
      previousDay.tasks.map((t, idx) => ({
        localId: `draft_cp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        subjectName: t.subjectName,
        subjectColor: t.subjectColor,
        topic: isAutoTitle(t.title, t.subjectName) ? '' : t.title,
        estimatedMinutes: t.estimatedMinutes,
        taskType: t.taskType,
        status: 'pending',
        completedMinutes: 0,
      }))
    );
    flashFeedback(`Copied ${previousDay.tasks.length} from Day ${previousDay.dayNumber}.`);
  };

  const handleRepeat = (mode: 'next6' | 'remaining_empty' | 'all_remaining') => {
    if (draftItems.length === 0) return;
    const sourceTasks = draftToTasks(draftItems);
    onRepeatDayToTargets(
      currentDay.dayNumber,
      sourceTasks,
      mode,
      addedSubjects.length > 0 ? addedSubjects : undefined
    );
    setAddedSubjects([]);
    setShowRepeatMenu(false);
    flashFeedback(
      mode === 'next6'
        ? 'Copied to next 6 days.'
        : mode === 'remaining_empty'
          ? 'Filled empty upcoming days.'
          : 'Copied to all remaining days.'
    );
  };

  const handleSaveAndGo = (targetDay: number) => {
    commitCurrentDay();
    onChangeDay(targetDay);
  };

  const handleSaveAndClose = () => {
    commitCurrentDay();
    onClose();
  };

  const isLastDay = currentDay.dayNumber >= plan.totalDays;
  const remainingDaysCount = plan.totalDays - currentDay.dayNumber;
  const emptyRemainingCount = plan.days.filter(
    (d) => d.dayNumber > currentDay.dayNumber && d.tasks.length === 0
  ).length;
  const progressPct = Math.round(
    (plannedDaysCount / Math.max(1, plan.totalDays)) * 100
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm sm:p-4"
      onClick={handleSaveAndClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-subject-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mobile-sheet-enter w-full sm:max-w-xl max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#121719] border border-white/[0.1] shadow-2xl overflow-hidden"
      >
        {/* Header with Prev / Next Day Navigation */}
        <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-white/[0.08] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                disabled={currentDay.dayNumber <= 1}
                onClick={() => handleSaveAndGo(currentDay.dayNumber - 1)}
                aria-label="Previous day"
                className="w-9 h-9 rounded-lg bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#F5F7F7] hover:border-white/[0.22] disabled:opacity-30 shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <div className="px-1.5 min-w-0">
                <h2
                  id="day-subject-modal-title"
                  className="font-display text-base sm:text-lg font-bold text-[#F5F7F7] leading-tight whitespace-nowrap"
                >
                  Day {currentDay.dayNumber}{' '}
                  <span className="font-normal text-xs sm:text-sm text-[#929B9B] font-mono tabular-nums">
                    of {plan.totalDays}
                  </span>
                </h2>
                <div className="text-[11px] text-[#929B9B] truncate">
                  {formatDayHeaderDate(currentDay.date)}
                  {currentDay.date === todayStr && (
                    <span className="text-[#00D68F] font-semibold"> · Today</span>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={isLastDay}
                onClick={() => handleSaveAndGo(currentDay.dayNumber + 1)}
                aria-label="Next day"
                className="w-9 h-9 rounded-lg bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#F5F7F7] hover:border-white/[0.22] disabled:opacity-30 shrink-0"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleSaveAndClose}
              aria-label="Save and close"
              className="w-9 h-9 rounded-lg bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Setup Progress */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[#929B9B]">
              <span>Pick subjects for Day {currentDay.dayNumber}</span>
              <span className="font-mono tabular-nums">
                {plannedDaysCount}/{plan.totalDays} days set
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[#0D1012] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#00D68F] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Fast Helpers Row */}
          <div className="flex flex-wrap items-center gap-2">
            {previousDay && previousDay.tasks.length > 0 && (
              <button
                type="button"
                onClick={handleCopyPreviousDay}
                className="h-8 px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] font-medium text-[#F5F7F7] hover:border-[#438BFF]/50 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Copy className="w-3 h-3 text-[#438BFF]" />
                <span>Copy Day {previousDay.dayNumber}</span>
              </button>
            )}

            {draftItems.length > 0 && remainingDaysCount > 0 && (
              <button
                type="button"
                onClick={() => setShowRepeatMenu((v) => !v)}
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  showRepeatMenu
                    ? 'bg-[#438BFF]/15 border-[#438BFF]/50 text-[#438BFF]'
                    : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7] hover:border-[#438BFF]/50'
                }`}
              >
                <Repeat className="w-3 h-3 text-[#438BFF]" />
                <span>Repeat to next days</span>
              </button>
            )}

            {draftItems.length > 0 && (
              <button
                type="button"
                onClick={() => setDraftItems([])}
                className="h-8 px-2 text-[11px] font-medium text-[#929B9B] hover:text-red-400 ml-auto whitespace-nowrap"
              >
                Clear day
              </button>
            )}
          </div>

          {/* Repeat Menu */}
          {showRepeatMenu && draftItems.length > 0 && (
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.1] p-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#929B9B] mr-1">
                Apply Day {currentDay.dayNumber} subjects to:
              </span>
              <button
                type="button"
                onClick={() => handleRepeat('next6')}
                className="h-7 px-2.5 rounded-md bg-[#438BFF] text-white text-[11px] font-semibold whitespace-nowrap"
              >
                Next {Math.min(6, remainingDaysCount)} days
              </button>
              {emptyRemainingCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleRepeat('remaining_empty')}
                  className="h-7 px-2.5 rounded-md bg-[#00D68F]/15 border border-[#00D68F]/40 text-[#00D68F] text-[11px] font-semibold whitespace-nowrap"
                >
                  All empty ({emptyRemainingCount}d)
                </button>
              )}
              <button
                type="button"
                onClick={() => handleRepeat('all_remaining')}
                className="h-7 px-2.5 rounded-md bg-white/[0.05] text-[#F5F7F7] text-[11px] font-medium whitespace-nowrap"
              >
                All remaining ({remainingDaysCount}d)
              </button>
            </div>
          )}

          {inlineFeedback && (
            <div className="text-[11px] font-medium text-[#00D68F]">
              {inlineFeedback}
            </div>
          )}
        </div>

        {/* Scrollable Subject Selection List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3.5 space-y-2.5">
          {subjectCatalog.map((sub) => {
            const subItems = draftItems.filter(
              (i) => i.subjectName.toLowerCase() === sub.name.toLowerCase()
            );
            const isSelected = subItems.length > 0;
            const subMinutes = subItems.reduce(
              (acc, item) => acc + item.estimatedMinutes,
              0
            );

            return (
              <div
                key={sub.name}
                className={`rounded-xl border transition-colors ${
                  isSelected
                    ? 'bg-[#0D1012] border-[#00D68F]/45'
                    : 'bg-[#0D1012]/60 border-white/[0.07] hover:border-white/[0.18]'
                }`}
              >
                {/* Main Toggle Row */}
                <button
                  type="button"
                  onClick={() => handleToggleSubject(sub)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                          : 'border-white/[0.22]'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </span>
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: sub.color }}
                    />
                    <span
                      className={`text-sm font-semibold truncate ${
                        isSelected ? 'text-[#F5F7F7]' : 'text-[#929B9B]'
                      }`}
                    >
                      {sub.name}
                    </span>
                  </div>

                  <span
                    className={`text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${
                      isSelected ? 'text-[#00D68F] font-semibold' : 'text-[#929B9B]'
                    }`}
                  >
                    {isSelected
                      ? `${(subMinutes / 60).toFixed(subMinutes % 60 === 0 ? 0 : 1)}h`
                      : '+ Add'}
                  </span>
                </button>

                {/* Inline Configuration when selected */}
                {isSelected && (
                  <div className="px-3.5 pb-3 pt-1 space-y-3 border-t border-white/[0.06]">
                    {subItems.map((item, idx) => (
                      <div
                        key={item.localId}
                        className={`space-y-2 ${
                          idx > 0 ? 'pt-2.5 border-t border-white/[0.06]' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={item.topic}
                            onChange={(e) =>
                              handleUpdateDraftItem(item.localId, {
                                topic: e.target.value,
                              })
                            }
                            placeholder={
                              subItems.length > 1
                                ? `Topic ${idx + 1} (optional)`
                                : 'Chapter or topic (optional)'
                            }
                            className="flex-1 h-9 px-3 rounded-lg bg-[#121719] border border-white/[0.1] text-xs sm:text-sm text-[#F5F7F7] placeholder:text-[#929B9B]/60"
                          />
                          {subItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveDraftItem(item.localId)}
                              aria-label="Remove topic"
                              className="w-9 h-9 rounded-lg text-[#929B9B] hover:text-red-400 flex items-center justify-center shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {/* Quick Duration Chips */}
                          <div className="flex items-center gap-1">
                            {QUICK_DURATION_OPTIONS.map((opt) => {
                              const active = item.estimatedMinutes === opt.minutes;
                              return (
                                <button
                                  key={opt.minutes}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateDraftItem(item.localId, {
                                      estimatedMinutes: opt.minutes,
                                    })
                                  }
                                  className={`h-7 px-2 rounded-md text-[11px] font-mono tabular-nums font-medium transition-colors whitespace-nowrap ${
                                    active
                                      ? 'bg-[#00D68F] text-[#050607] font-bold'
                                      : 'bg-[#121719] border border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>

                          {/* Study Type */}
                          <div className="flex items-center gap-1">
                            {TASK_TYPE_OPTIONS.map((opt) => {
                              const active = item.taskType === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateDraftItem(item.localId, {
                                      taskType: opt.value,
                                    })
                                  }
                                  className={`h-7 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                                    active
                                      ? 'bg-[#438BFF] text-white font-semibold'
                                      : 'bg-[#121719] border border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() => handleAddExtraTopic(sub)}
                      className="text-[11px] font-semibold text-[#438BFF] hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      Add another {sub.name} topic
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* Inline Add New Subject */}
          <div className="pt-1 flex items-center gap-2">
            <input
              type="text"
              value={newSubjectName}
              onChange={(e) => setNewSubjectName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddNewSubject();
                }
              }}
              placeholder="Add new subject to this plan..."
              className="flex-1 h-10 px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs sm:text-sm text-[#F5F7F7] placeholder:text-[#929B9B]/60"
            />
            <button
              type="button"
              onClick={handleAddNewSubject}
              disabled={!newSubjectName.trim()}
              className="h-10 px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.14] text-xs font-semibold text-[#F5F7F7] hover:border-[#00D68F]/50 inline-flex items-center gap-1 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-white/[0.08] bg-[#121719] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="text-[#929B9B]">
              {selectedSubjectCount} subject{selectedSubjectCount === 1 ? '' : 's'}
              {draftItems.length > selectedSubjectCount
                ? ` · ${draftItems.length} sessions`
                : ''}
            </span>
            <span
              className={`font-semibold ${
                totalDraftHours > targetHours + 0.01
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-[#F5F7F7]'
              }`}
            >
              {totalDraftHours.toFixed(1)}h / {targetHours}h target
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveAndClose}
              className="h-11 px-4 rounded-xl bg-[#0D1012] border border-white/[0.12] text-xs sm:text-sm font-semibold text-[#F5F7F7] hover:border-white/[0.25] whitespace-nowrap shrink-0"
            >
              Done
            </button>
            {!isLastDay ? (
              <button
                type="button"
                onClick={() => handleSaveAndGo(currentDay.dayNumber + 1)}
                className="flex-1 h-11 px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs sm:text-sm font-bold hover:opacity-95 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <span>Save &amp; Day {currentDay.dayNumber + 1}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSaveAndClose}
                className="flex-1 h-11 px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs sm:text-sm font-bold hover:opacity-95 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>Save &amp; Finish</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
