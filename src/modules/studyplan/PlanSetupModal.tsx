import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Plus, X } from 'lucide-react';
import {
  StudyPlanDurationPreset,
  StudyPlanSubjectConfig,
} from '../../core/types';
import {
  SUBJECT_COLOR_PALETTE,
  addDaysToDateStr,
  formatShortDate,
} from '../../core/studyPlanEngine';

interface PlanSetupModalProps {
  open: boolean;
  onClose: () => void;
  hasActivePlan: boolean;
  defaultDuration: StudyPlanDurationPreset;
  defaultExamGoal: string;
  defaultStartDate: string;
  defaultDailyHours: number;
  initialSubjects: StudyPlanSubjectConfig[];
  onCreatePlan: (payload: {
    title: string;
    examGoal: string;
    durationPreset: StudyPlanDurationPreset;
    totalDays: number;
    startDate: string;
    dailyStudyHours: number;
    subjects: StudyPlanSubjectConfig[];
  }) => void;
}

const DURATION_OPTIONS: Array<{ value: StudyPlanDurationPreset; label: string }> = [
  { value: 7, label: '7d' },
  { value: 15, label: '15d' },
  { value: 30, label: '30d' },
  { value: 45, label: '45d' },
  { value: 60, label: '60d' },
  { value: 90, label: '90d' },
  { value: 'custom', label: 'Custom' },
];

const QUICK_HOURS = [2, 4, 6, 8, 10] as const;

const SUGGESTED_SUBJECTS = [
  'Maths',
  'Physics',
  'Chemistry',
  'Reasoning',
  'English',
  'GK',
  'Biology',
  'History',
];

export const PlanSetupModal: React.FC<PlanSetupModalProps> = ({
  open,
  onClose,
  hasActivePlan,
  defaultDuration,
  defaultExamGoal,
  defaultStartDate,
  defaultDailyHours,
  initialSubjects,
  onCreatePlan,
}) => {
  const [durationPreset, setDurationPreset] =
    useState<StudyPlanDurationPreset>(defaultDuration);
  const [customDays, setCustomDays] = useState<number>(30);
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [dailyHours, setDailyHours] = useState(defaultDailyHours);
  const [subjects, setSubjects] = useState<StudyPlanSubjectConfig[]>(initialSubjects);
  const [newSubject, setNewSubject] = useState('');

  // Reset form fresh whenever opened
  useEffect(() => {
    if (!open) return;
    setDurationPreset(defaultDuration);
    setCustomDays(typeof defaultDuration === 'number' ? defaultDuration : 30);
    setTitle('');
    setStartDate(defaultStartDate);
    setDailyHours(Math.max(1, Math.min(16, defaultDailyHours || 6)));
    setSubjects(initialSubjects.length > 0 ? initialSubjects : []);
    setNewSubject('');
  }, [open, defaultDuration, defaultStartDate, defaultDailyHours, initialSubjects]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const effectiveDays =
    durationPreset === 'custom'
      ? Math.max(1, Math.min(365, Math.round(customDays) || 1))
      : durationPreset;

  const endDate = useMemo(
    () => addDaysToDateStr(startDate, effectiveDays - 1),
    [startDate, effectiveDays]
  );

  const addSubjectByName = (rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed) return;
    if (subjects.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      setNewSubject('');
      return;
    }
    const nextColor =
      SUBJECT_COLOR_PALETTE[subjects.length % SUBJECT_COLOR_PALETTE.length];
    const nextList = [
      ...subjects,
      { name: trimmed, color: nextColor, weightPercent: 25 },
    ];
    const even = Math.round(100 / nextList.length);
    setSubjects(nextList.map((s) => ({ ...s, weightPercent: even })));
    setNewSubject('');
  };

  const removeSubject = (name: string) => {
    setSubjects((prev) => prev.filter((s) => s.name !== name));
  };

  const availableSuggestions = useMemo(
    () =>
      SUGGESTED_SUBJECTS.filter(
        (sug) => !subjects.some((s) => s.name.toLowerCase() === sug.toLowerCase())
      ),
    [subjects]
  );

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalSubjects =
      subjects.length > 0
        ? subjects
        : [{ name: 'General Study', color: SUBJECT_COLOR_PALETTE[0], weightPercent: 100 }];

    onCreatePlan({
      title: title.trim() || `${effectiveDays}-Day Study Plan`,
      examGoal: defaultExamGoal || 'Exam Preparation',
      durationPreset,
      totalDays: effectiveDays,
      startDate,
      dailyStudyHours: dailyHours,
      subjects: finalSubjects,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-setup-title"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="mobile-sheet-enter w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#121719] border border-white/[0.1] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3.5 border-b border-white/[0.08] shrink-0">
          <div className="min-w-0">
            <h2
              id="plan-setup-title"
              className="font-display text-lg font-bold text-[#F5F7F7] leading-tight"
            >
              {hasActivePlan ? 'Replace Study Plan' : 'New Study Plan'}
            </h2>
            <p className="text-xs text-[#929B9B] mt-1">
              Choose duration and subjects. Next, Day 1 popup opens to assign them.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-lg bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* 1. Duration */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F5F7F7]">
                Plan duration
              </span>
              <span className="text-xs font-mono tabular-nums text-[#929B9B]">
                {formatShortDate(startDate)} – {formatShortDate(endDate)}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DURATION_OPTIONS.map((opt) => {
                const active = durationPreset === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setDurationPreset(opt.value)}
                    className={`h-10 px-3.5 rounded-lg text-xs font-semibold font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#00D68F] text-[#050607]'
                        : 'bg-[#0D1012] border border-white/[0.08] text-[#F5F7F7] hover:border-white/[0.22]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {durationPreset === 'custom' && (
              <div className="flex items-center gap-2 pt-1">
                <label className="text-xs text-[#929B9B]">Total days:</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={customDays}
                  onChange={(e) => setCustomDays(Number(e.target.value))}
                  className="w-24 h-10 px-3 rounded-lg bg-[#0D1012] border border-white/[0.12] text-sm font-mono tabular-nums text-[#F5F7F7]"
                />
              </div>
            )}
          </div>

          {/* 2. Name & Start Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="plan-title-input"
                className="block text-xs font-semibold text-[#F5F7F7]"
              >
                Plan name <span className="font-normal text-[#929B9B]">(optional)</span>
              </label>
              <input
                id="plan-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`${effectiveDays}-Day Study Plan`}
                className="w-full h-10 px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-sm text-[#F5F7F7] placeholder:text-[#929B9B]/60"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="plan-start-date"
                className="block text-xs font-semibold text-[#F5F7F7]"
              >
                Start date
              </label>
              <input
                id="plan-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-sm font-mono text-[#F5F7F7]"
              />
            </div>
          </div>

          {/* 3. Daily Hours Target */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F5F7F7]">
                Daily study target
              </span>
              <span className="text-xs font-mono tabular-nums text-[#00D68F] font-semibold">
                {dailyHours}h / day
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_HOURS.map((hr) => {
                const active = dailyHours === hr;
                return (
                  <button
                    key={hr}
                    type="button"
                    onClick={() => setDailyHours(hr)}
                    className={`h-9 px-3.5 rounded-lg text-xs font-mono font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#438BFF] text-white'
                        : 'bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                    }`}
                  >
                    {hr}h
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Subjects Library */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F5F7F7]">
                Your subjects
              </span>
              <span className="text-xs font-mono tabular-nums text-[#929B9B]">
                {subjects.length} added
              </span>
            </div>

            {subjects.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {subjects.map((sub) => (
                  <div
                    key={sub.name}
                    className="inline-flex items-center gap-1.5 h-8 pl-2.5 pr-1.5 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7]"
                  >
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: sub.color }}
                    />
                    <span>{sub.name}</span>
                    <button
                      type="button"
                      onClick={() => removeSubject(sub.name)}
                      aria-label={`Remove ${sub.name}`}
                      className="w-5 h-5 rounded flex items-center justify-center text-[#929B9B] hover:text-red-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSubjectByName(newSubject);
                  }
                }}
                placeholder="Add subject (e.g. Maths, History)"
                className="flex-1 h-10 px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-sm text-[#F5F7F7] placeholder:text-[#929B9B]/60"
              />
              <button
                type="button"
                onClick={() => addSubjectByName(newSubject)}
                disabled={!newSubject.trim()}
                className="h-10 px-3.5 rounded-lg bg-[#0D1012] border border-white/[0.14] text-xs font-semibold text-[#F5F7F7] hover:border-[#00D68F]/50 inline-flex items-center gap-1 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>

            {availableSuggestions.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] text-[#929B9B]">Quick add:</div>
                <div className="flex flex-wrap gap-1.5">
                  {availableSuggestions.slice(0, 6).map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => addSubjectByName(sug)}
                      className="h-7 px-2.5 rounded-md bg-white/[0.04] border border-white/[0.08] text-[11px] text-[#929B9B] hover:text-[#F5F7F7] hover:border-[#00D68F]/40 transition-colors"
                    >
                      + {sug}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-4 border-t border-white/[0.08] bg-[#121719] space-y-2.5 shrink-0">
          {hasActivePlan && (
            <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
              Creating a new plan replaces your current active plan.
            </p>
          )}
          <div className="flex items-center justify-between gap-2 text-xs text-[#929B9B] font-mono tabular-nums">
            <span>
              {effectiveDays} days · {dailyHours}h/day · {effectiveDays * dailyHours}h total
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-semibold text-[#929B9B] hover:text-[#F5F7F7] whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 h-11 px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs sm:text-sm font-bold hover:opacity-95 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <span>Create &amp; Set Day 1</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
