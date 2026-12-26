import React, { useEffect, useRef, useState } from 'react';
import {
  Apple,
  CheckCircle2,
  Edit3,
  Eye,
  Monitor,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  AppDatabaseState,
  NutritionEntry,
  NutritionMealType,
  PhysicalActivityLog,
  PhysicalActivityType,
  VitalProSettings,
} from '../../core/types';
import { getTodayDateStr } from '../../core/storage';
import { triggerNativeHaptic } from '../../core/nativeAndroid';

type BreakSessionStatus = 'idle' | 'running' | 'paused' | 'completed';
const MIN_BREAK_ELAPSED_SECS = 15;

interface PostureAndNutritionViewProps {
  db: AppDatabaseState;
  initialTab?: 'posture' | 'nutrition';
  onSaveActivityLog: (log: PhysicalActivityLog) => void;
  onAddNutritionLog: (entry: NutritionEntry) => void;
  onUpdateNutritionLog: (entry: NutritionEntry) => void;
  onDeleteNutritionLog: (id: string) => void;
  onUpdateVitalSettings: (settings: VitalProSettings) => void;
}

const POSTURE_GUIDES: Array<{
  id: string;
  title: string;
  hindi: string;
  minutes: string;
  durationMins: number;
  breakType: PhysicalActivityType;
  steps: string[];
}> = [
  {
    id: 'neck',
    title: 'Neck Mobility & Chin Tucks',
    hindi: 'गर्दन की जकड़न के लिए हल्का अभ्यास',
    minutes: '2 mins',
    durationMins: 2,
    breakType: 'posture_break',
    steps: [
      'Sit or stand upright and gently draw your chin backward as if creating a double chin (hold 5 seconds × 5).',
      'Slowly tilt right ear toward right shoulder for 15 seconds, then left side—never force or roll neck backward fast.',
    ],
  },
  {
    id: 'shoulders',
    title: 'Shoulder Rolls & Chest Opener',
    hindi: 'कंधों और छाती के खिंचाव का अभ्यास',
    minutes: '3 mins',
    durationMins: 3,
    breakType: 'posture_break',
    steps: [
      'Roll both shoulders smoothly forward 6 times, then backward 8 times while breathing naturally.',
      'Clasp hands comfortably behind your lower back and gently draw shoulder blades together for 15 seconds.',
    ],
  },
  {
    id: 'back',
    title: 'Seated Spinal Twist & Back Extension',
    hindi: 'पीठ और रीढ़ की सहज गतिशीलता',
    minutes: '3 mins',
    durationMins: 3,
    breakType: 'posture_break',
    steps: [
      'Sit tall at the edge of your chair, feet flat. Place right hand on left knee and gently rotate torso left for 3 slow breaths, then switch.',
      'Stand up, place palms on lower hips, and gently lengthen upward toward the ceiling for 10 seconds.',
    ],
  },
  {
    id: 'eye_20_20_20',
    title: '20-20-20 Eye-Rest & Desk Ergonomics',
    hindi: 'आंखों और बैठने की सही मुद्रा',
    minutes: '2 mins',
    durationMins: 2,
    breakType: 'eye_rest',
    steps: [
      'Every 20 minutes of screen or PDF reading, look at an object 20 feet (~6 meters) away for at least 20 seconds and blink slowly.',
      'Keep screen top at or slightly below eye level, elbows near 90°, and feet resting flat on the floor or footrest.',
    ],
  },
];

const MEAL_LABELS: Record<NutritionMealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Healthy Snack',
};

export const PostureAndNutritionView: React.FC<PostureAndNutritionViewProps> = ({
  db,
  initialTab = 'posture',
  onSaveActivityLog,
  onAddNutritionLog,
  onUpdateNutritionLog,
  onDeleteNutritionLog,
  onUpdateVitalSettings,
}) => {
  const [tab, setTab] = useState<'posture' | 'nutrition'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const today = getTodayDateStr();
  const vital = db.vitalPro;

  // Movement break timer state (strict state machine)
  const [breakType, setBreakType] = useState<PhysicalActivityType>('posture_break');
  const [breakDurationMins, setBreakDurationMins] = useState(4);
  const [breakSecondsLeft, setBreakSecondsLeft] = useState(4 * 60);
  const [breakElapsedSecs, setBreakElapsedSecs] = useState(0);
  const [breakStatus, setBreakStatus] = useState<BreakSessionStatus>('idle');
  const [breakSavedNotice, setBreakSavedNotice] = useState('');
  const [breakValidationMsg, setBreakValidationMsg] = useState('');
  const [confirmManualBreak, setConfirmManualBreak] = useState(false);
  const breakAutoLoggedRef = useRef(false);
  const breakTimerCardRef = useRef<HTMLDivElement | null>(null);

  const breakRunning = breakStatus === 'running';
  const canLogTimedBreak =
    breakStatus === 'completed' || breakElapsedSecs >= MIN_BREAK_ELAPSED_SECS;

  const breakTitles: Record<string, string> = {
    posture_break: 'Desk Posture & Mobility Break',
    eye_rest: '20-20-20 Eye-Rest Break',
    relaxation_break: 'Screen-Free Study Relaxation Break',
  };
  const activeBreakTitle = breakTitles[breakType] || 'Study Wellness Break';

  // Nutrition form state
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [mealDate, setMealDate] = useState(today);
  const [mealType, setMealType] = useState<NutritionMealType>('breakfast');
  const [mealTime, setMealTime] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [foodSummary, setFoodSummary] = useState('');
  const [mealNotes, setMealNotes] = useState('');
  const [confirmDeleteMealId, setConfirmDeleteMealId] = useState<string | null>(null);

  useEffect(() => {
    if (breakStatus !== 'running') return;
    const timer = window.setInterval(() => {
      setBreakElapsedSecs((el) => el + 1);
      setBreakSecondsLeft((prev) => {
        if (prev <= 1) {
          setBreakStatus('completed');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [breakStatus]);

  const logBreakActivity = (completedDurationMins: number, mode: 'timed_complete' | 'timed_partial' | 'manual') => {
    const noteMap: Record<typeof mode, string> = {
      timed_complete: 'Completed timed Posture & Study Break session',
      timed_partial: `Partial timed break (${Math.floor(breakElapsedSecs / 60)}m ${breakElapsedSecs % 60}s elapsed)`,
      manual: '[Manual — No Timer] Logged without running break timer',
    };
    onSaveActivityLog({
      id: `act_${Date.now()}`,
      activityType: breakType,
      title: activeBreakTitle,
      date: getTodayDateStr(),
      durationMinutes: Math.max(1, completedDurationMins),
      completedAt: new Date().toISOString(),
      notes: noteMap[mode],
    });
    setBreakSavedNotice(
      mode === 'manual' ? 'Manual break recorded (No Timer).' : 'Timed break recorded.'
    );
    setBreakValidationMsg('');
    setConfirmManualBreak(false);
    setTimeout(() => setBreakSavedNotice(''), 3000);
  };

  useEffect(() => {
    if (breakStatus === 'completed' && !breakAutoLoggedRef.current) {
      breakAutoLoggedRef.current = true;
      void triggerNativeHaptic('MEDIUM');
      logBreakActivity(breakDurationMins, 'timed_complete');
    }
  }, [breakStatus, breakDurationMins]);

  const handleToggleBreakTimer = () => {
    void triggerNativeHaptic('LIGHT');
    setBreakValidationMsg('');
    setConfirmManualBreak(false);
    if (breakStatus === 'running') {
      setBreakStatus('paused');
    } else if (breakStatus === 'paused') {
      setBreakStatus('running');
    } else {
      breakAutoLoggedRef.current = false;
      setBreakSecondsLeft(breakDurationMins * 60);
      setBreakElapsedSecs(0);
      setBreakStatus('running');
    }
  };

  const handleResetBreakTimer = () => {
    setBreakStatus('idle');
    setBreakSecondsLeft(breakDurationMins * 60);
    setBreakElapsedSecs(0);
    setBreakValidationMsg('');
    setConfirmManualBreak(false);
    breakAutoLoggedRef.current = false;
  };

  const handleCompleteTimedBreak = () => {
    if (!canLogTimedBreak) {
      setBreakValidationMsg(
        `Start the timer for at least ${MIN_BREAK_ELAPSED_SECS}s to log a timed break, or use Manual (No Timer).`
      );
      return;
    }
    const mode = breakStatus === 'completed' ? 'timed_complete' : 'timed_partial';
    const loggedMins =
      mode === 'timed_complete'
        ? breakDurationMins
        : Math.max(1, Math.round(breakElapsedSecs / 60));
    if (mode === 'timed_partial' || !breakAutoLoggedRef.current) {
      breakAutoLoggedRef.current = true;
      logBreakActivity(loggedMins, mode);
    }
    handleResetBreakTimer();
  };

  const handleQuickStartPostureGuide = (guide: (typeof POSTURE_GUIDES)[number]) => {
    void triggerNativeHaptic('LIGHT');
    breakAutoLoggedRef.current = false;
    setBreakType(guide.breakType);
    setBreakDurationMins(guide.durationMins);
    setBreakSecondsLeft(guide.durationMins * 60);
    setBreakElapsedSecs(0);
    setBreakStatus('running');
    setBreakValidationMsg('');
    setConfirmManualBreak(false);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.setTimeout(() => {
        breakTimerCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleSaveMeal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedFood = foodSummary.trim();
    if (!trimmedFood) return;

    if (editingMealId) {
      const existing = vital.nutritionLogs.find((n) => n.id === editingMealId);
      onUpdateNutritionLog({
        id: editingMealId,
        date: mealDate || today,
        mealType,
        timeHHMM: mealTime || '12:00',
        foodSummary: trimmedFood,
        notes: mealNotes.trim() || undefined,
        createdAt: existing?.createdAt || new Date().toISOString(),
      });
      setEditingMealId(null);
    } else {
      onAddNutritionLog({
        id: `nut_${Date.now()}`,
        date: mealDate || today,
        mealType,
        timeHHMM: mealTime || '12:00',
        foodSummary: trimmedFood,
        notes: mealNotes.trim() || undefined,
        createdAt: new Date().toISOString(),
      });
    }
    setFoodSummary('');
    setMealNotes('');
  };

  const handleEditMeal = (entry: NutritionEntry) => {
    setEditingMealId(entry.id);
    setMealDate(entry.date);
    setMealType(entry.mealType);
    setMealTime(entry.timeHHMM);
    setFoodSummary(entry.foodSummary);
    setMealNotes(entry.notes || '');
  };

  const recentStudyBreaks = vital.activityLogs.filter((a) =>
    ['posture_break', 'eye_rest', 'relaxation_break', 'stretching', 'mobility'].includes(
      a.activityType
    )
  );
  const todayMeals = (vital.nutritionLogs || []).filter((n) => n.date === today);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800/80 pb-4">
        <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100">
          Posture &amp; Meals
        </h2>

        <div className="inline-flex p-1 rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('posture')}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-medium transition-colors ${
              tab === 'posture'
                ? 'bg-blue-600 text-white'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Posture &amp; Eye Care
          </button>
          <button
            type="button"
            onClick={() => setTab('nutrition')}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-medium transition-colors ${
              tab === 'nutrition'
                ? 'bg-cyan-600 text-white'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Nutrition Journal
          </button>
        </div>
      </div>

      {/* POSTURE & STUDY WELLNESS */}
      {tab === 'posture' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Movement & Eye Break Timer */}
            <div
              ref={breakTimerCardRef}
              className="lg:col-span-6 scroll-mt-20 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Eye className="w-5 h-5 text-cyan-500" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Movement &amp; Screen Break Timer
                  </h2>
                </div>
                {breakSavedNotice && (
                  <span className="text-xs font-medium text-emerald-500">
                    {breakSavedNotice}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'posture_break', label: 'Desk Posture', defaultMins: 4 },
                    { id: 'eye_rest', label: '20-20-20 Eye Rest', defaultMins: 2 },
                    { id: 'relaxation_break', label: 'Screen-Free Rest', defaultMins: 5 },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={breakRunning}
                    onClick={() => {
                      setBreakType(item.id);
                      setBreakDurationMins(item.defaultMins);
                      setBreakSecondsLeft(item.defaultMins * 60);
                      setBreakElapsedSecs(0);
                      setBreakStatus('idle');
                      setBreakValidationMsg('');
                      setConfirmManualBreak(false);
                      breakAutoLoggedRef.current = false;
                    }}
                    className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-medium transition-colors disabled:opacity-50 ${
                      breakType === item.id
                        ? 'bg-cyan-500/15 border-cyan-500 text-cyan-600 dark:text-cyan-300'
                        : 'bg-slate-50 dark:bg-[#0B111E] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col items-center space-y-4">
                <div className="text-center">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                    {breakStatus === 'running'
                      ? 'In Progress'
                      : breakStatus === 'paused'
                      ? 'Paused'
                      : breakStatus === 'completed'
                      ? 'Completed'
                      : 'Ready'}
                  </span>
                  <div className="text-4xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                    {String(Math.floor(breakSecondsLeft / 60)).padStart(2, '0')}:
                    {String(breakSecondsLeft % 60).padStart(2, '0')}
                  </div>
                  {breakElapsedSecs > 0 && breakStatus !== 'completed' && (
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                      Elapsed: {Math.floor(breakElapsedSecs / 60)}m {breakElapsedSecs % 60}s
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap justify-center gap-2">
                  {[2, 4, 5, 10].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      disabled={breakRunning}
                      onClick={() => {
                        setBreakDurationMins(mins);
                        setBreakSecondsLeft(mins * 60);
                        setBreakElapsedSecs(0);
                        setBreakStatus('idle');
                        setBreakValidationMsg('');
                        breakAutoLoggedRef.current = false;
                      }}
                      className={`min-h-[40px] sm:min-h-[34px] px-3.5 rounded-lg text-xs font-mono border disabled:opacity-40 ${
                        breakDurationMins === mins
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white dark:bg-[#101726] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap justify-center gap-2.5 w-full">
                  <button
                    type="button"
                    onClick={handleToggleBreakTimer}
                    className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-semibold inline-flex items-center gap-2 active:scale-95"
                  >
                    {breakRunning ? (
                      <>
                        <Pause className="w-4 h-4" /> Pause
                      </>
                    ) : breakStatus === 'paused' ? (
                      <>
                        <Play className="w-4 h-4 fill-current" /> Resume
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" /> Start Break
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetBreakTimer}
                    className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset
                  </button>
                  <button
                    type="button"
                    disabled={!canLogTimedBreak}
                    onClick={handleCompleteTimedBreak}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Complete &amp; Log
                  </button>
                </div>

                {!canLogTimedBreak && (
                  <div className="w-full pt-2 border-t border-slate-200 dark:border-slate-800/80 flex flex-col items-center gap-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                      {breakValidationMsg ||
                        `Run timer for at least ${MIN_BREAK_ELAPSED_SECS}s to complete, or log separately:`}
                    </p>
                    {!confirmManualBreak ? (
                      <button
                        type="button"
                        onClick={() => setConfirmManualBreak(true)}
                        className="min-h-[40px] px-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-medium active:scale-95"
                      >
                        Manual Log (No Timer)
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                        <span>Log without running timer?</span>
                        <button
                          type="button"
                          onClick={() => {
                            logBreakActivity(breakDurationMins, 'manual');
                            handleResetBreakTimer();
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-amber-600 text-white font-semibold"
                        >
                          Save Manual
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmManualBreak(false)}
                          className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#101726] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Study Ergonomics & Sitting Reminder Settings */}
            <div className="lg:col-span-6 space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Monitor className="w-5 h-5 text-blue-500" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Sitting &amp; Screen-Break Reminder Cadence
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">
                      Sitting Alert Interval (mins)
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={120}
                      step={5}
                      value={vital.settings.sittingReminderMinutes}
                      onChange={(e) =>
                        onUpdateVitalSettings({
                          ...vital.settings,
                          sittingReminderMinutes: Math.max(15, Number(e.target.value)),
                        })
                      }
                      className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">
                      Eye-Rest Reminder Interval (mins)
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={90}
                      step={5}
                      value={vital.settings.screenBreakMinutes}
                      onChange={(e) =>
                        onUpdateVitalSettings({
                          ...vital.settings,
                          screenBreakMinutes: Math.max(15, Number(e.target.value)),
                        })
                      }
                      className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between text-xs pt-1">
                  <span className="text-slate-700 dark:text-slate-300">
                    Show post-Focus Lock eye-rest &amp; posture prompt
                  </span>
                  <input
                    type="checkbox"
                    checked={vital.settings.focusEyeRestPromptEnabled}
                    onChange={(e) =>
                      onUpdateVitalSettings({
                        ...vital.settings,
                        focusEyeRestPromptEnabled: e.target.checked,
                      })
                    }
                    className="accent-cyan-500"
                  />
                </label>

                <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 p-3.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <strong className="text-slate-900 dark:text-slate-100">
                    Study Desk Ergonomics Checklist:
                  </strong>{' '}
                  Keep knees level with hips, shoulders relaxed (not shrugged toward ears), textbook propped slightly upward to avoid forward neck strain, and stand for 2 minutes every {vital.settings.sittingReminderMinutes} minutes.
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Recent Posture &amp; Mobility Breaks
                </h3>
                {recentStudyBreaks.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No posture or eye-rest breaks logged yet. Complete a quick break on the left to record it.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800/80 max-h-40 overflow-y-auto text-xs">
                    {recentStudyBreaks.slice(0, 8).map((item) => {
                      const isManual = item.notes?.includes('[Manual');
                      return (
                        <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-medium text-slate-900 dark:text-slate-100">
                              {item.title}
                            </span>
                            {isManual && (
                              <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-medium">
                                Manual
                              </span>
                            )}
                            <span className="ml-2 font-mono text-slate-500 dark:text-slate-400">
                              {item.date}
                            </span>
                          </div>
                          <span className="font-mono text-cyan-600 dark:text-cyan-400 shrink-0">
                            {item.durationMinutes}m
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bilingual Neck, Shoulder, Back & Eye Care Guides with Quick-Start */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {POSTURE_GUIDES.map((g) => (
              <div
                key={g.id}
                className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {g.title}
                    </h3>
                    <p className="text-xs text-cyan-600 dark:text-cyan-400 mt-0.5">{g.hindi}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickStartPostureGuide(g)}
                    aria-label={`Quick start ${g.title}`}
                    className="min-h-[42px] px-3 rounded-xl bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 active:scale-95"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {g.minutes}
                  </button>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                  {g.steps.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* NUTRITION JOURNAL */}
      {tab === 'nutrition' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Meal Logger Form */}
          <form
            onSubmit={handleSaveMeal}
            className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Utensils className="w-5 h-5 text-cyan-500" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {editingMealId ? 'Edit Meal Entry' : 'Log Meal or Healthy Snack'}
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Today: {todayMeals.length} logged
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={mealDate}
                  onChange={(e) => setMealDate(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Meal Type
                </label>
                <select
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value as NutritionMealType)}
                  className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="dinner">Dinner</option>
                  <option value="snack">Healthy Snack</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Time
                </label>
                <input
                  type="time"
                  value={mealTime}
                  onChange={(e) => setMealTime(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                What did you eat?
              </label>
              <input
                type="text"
                required
                value={foodSummary}
                onChange={(e) => setFoodSummary(e.target.value)}
                placeholder="e.g., Dal, 2 chapatis, seasonal sabzi, curd, and salad"
                className="w-full min-h-[42px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Energy / Digestion / Portion Notes (optional)
              </label>
              <textarea
                rows={2}
                value={mealNotes}
                onChange={(e) => setMealNotes(e.target.value)}
                placeholder="e.g., Felt steady energy during afternoon revision; included seasonal fruit."
                className="w-full rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[42px] rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {editingMealId ? 'Update Meal Log' : 'Save Meal Log'}
              </button>
              {editingMealId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMealId(null);
                    setFoodSummary('');
                    setMealNotes('');
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
              )}
            </div>

            <label className="flex items-center justify-between text-xs pt-2 border-t border-slate-200 dark:border-slate-800/80">
              <span className="text-slate-700 dark:text-slate-300">
                Optional gentle meal-timing reminder alerts
              </span>
              <input
                type="checkbox"
                checked={vital.settings.nutritionReminderEnabled}
                onChange={(e) =>
                  onUpdateVitalSettings({
                    ...vital.settings,
                    nutritionReminderEnabled: e.target.checked,
                  })
                }
                className="accent-cyan-500"
              />
            </label>
          </form>

          {/* Balanced Meal Education + History */}
          <div className="lg:col-span-6 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Apple className="w-5 h-5 text-emerald-500" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Balanced Student Nutrition Principles
                </h2>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                This journal supports regular, nourishing study meals without calorie limits, weight-loss targets, or restrictive rules.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] p-3.5 space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Steady Brain Fuel
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    Pair whole grains (roti, brown/parboiled rice, oats) with protein (dal, chana, curd, paneer, eggs, nuts) to avoid afternoon study crashes.
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] p-3.5 space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Fruits, Vegetables &amp; Hydration
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    Include colorful seasonal vegetables and 1–2 whole fruits daily, plus water between meals instead of relying solely on caffeine.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                <Sparkles className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                <span>
                  संतुलित आहार: ताज़े फल, सब्ज़ियाँ, दाल-रोटी और नियमित समय पर भोजन पढ़ाई की एकाग्रता को सहारा देते हैं।
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Meal History
                </h3>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {(vital.nutritionLogs || []).length} total entries
                </span>
              </div>
              {(vital.nutritionLogs || []).length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  No meals recorded yet. Log your breakfast, lunch, dinner, or study snack to track steady eating patterns.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800/80 max-h-64 overflow-y-auto text-xs">
                  {(vital.nutritionLogs || []).map((n) => (
                    <div key={n.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-slate-500 dark:text-slate-400">
                          {n.date} · {n.timeHHMM} · {MEAL_LABELS[n.mealType]}
                        </div>
                        <div className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                          {n.foodSummary}
                        </div>
                        {n.notes && (
                          <p className="mt-0.5 text-slate-500 dark:text-slate-400">{n.notes}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditMeal(n)}
                          className="p-1.5 text-slate-400 hover:text-cyan-500"
                          aria-label="Edit meal"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteMealId === n.id ? (
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteNutritionLog(n.id);
                                setConfirmDeleteMealId(null);
                              }}
                              className="px-2 py-1 rounded bg-red-600 text-white text-[11px]"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteMealId(null)}
                              className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 text-[11px]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMealId(n.id)}
                            className="p-1.5 text-slate-400 hover:text-red-500"
                            aria-label="Delete meal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
