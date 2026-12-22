import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlarmClock,
  ArrowUpRight,
  CalendarDays,
  CheckSquare,
  Droplets,
  Edit3,
  HeartPulse,
  Moon,
  Plus,
  Square,
  Sun,
  Trash2,
} from 'lucide-react';
import {
  AppDatabaseState,
  HydrationLog,
  NavSection,
  SleepLog,
  VitalProSettings,
  WellnessJournalEntry,
} from '../../core/types';
import { formatMinutesAsHours, getTodayDateStr } from '../../core/storage';
import {
  buildVitalWindowSeries,
  computeSleepDurationMinutes,
  summarizeVitalDay,
} from '../../core/vitalEngine';

interface HealthTrackersViewProps {
  db: AppDatabaseState;
  initialTab?: 'sleep' | 'hydration' | 'activity' | 'journal';
  onAddSleepLog: (log: SleepLog) => void;
  onDeleteSleepLog: (id: string) => void;
  onAddHydrationLog: (log: HydrationLog) => void;
  onUpdateHydrationLog: (log: HydrationLog) => void;
  onDeleteHydrationLog: (id: string) => void;
  onAddJournalEntry: (entry: WellnessJournalEntry) => void;
  onDeleteJournalEntry: (id: string) => void;
  onUpdateVitalSettings: (settings: VitalProSettings) => void;
  onToggleMorningRoutineToday: (itemId: string, date: string) => void;
  onAddMorningRoutineItem: (title: string, durationMinutes: number) => void;
  onDeleteMorningRoutineItem: (itemId: string) => void;
  onNavigate: (section: NavSection) => void;
}

export const HealthTrackersView: React.FC<HealthTrackersViewProps> = ({
  db,
  initialTab = 'sleep',
  onAddSleepLog,
  onDeleteSleepLog,
  onAddHydrationLog,
  onUpdateHydrationLog,
  onDeleteHydrationLog,
  onAddJournalEntry,
  onDeleteJournalEntry,
  onUpdateVitalSettings,
  onToggleMorningRoutineToday,
  onAddMorningRoutineItem,
  onDeleteMorningRoutineItem,
  onNavigate,
}) => {
  const [tab, setTab] = useState<'sleep' | 'hydration' | 'activity' | 'journal'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const today = getTodayDateStr();
  const vital = db.vitalPro;
  const todaySummary = summarizeVitalDay(vital, today);
  const weekSeries = buildVitalWindowSeries(vital, 7);
  const monthSeries = buildVitalWindowSeries(vital, 30);

  // Sleep state
  const [sleepDate, setSleepDate] = useState(today);
  const [bedtime, setBedtime] = useState('23:00');
  const [wakeTime, setWakeTime] = useState('06:30');
  const [sleepQuality, setSleepQuality] = useState(4);
  const [sleepNotes, setSleepNotes] = useState('');

  // Morning routine new item state
  const [routineTitle, setRoutineTitle] = useState('');
  const [routineMins, setRoutineMins] = useState(10);

  // Hydration state
  const [customMl, setCustomMl] = useState('300');
  const [beverage, setBeverage] = useState('Water');
  const [hydrationChartWindow, setHydrationChartWindow] = useState<7 | 30>(7);
  const [editingHydrationId, setEditingHydrationId] = useState<string | null>(null);
  const [editHydrationMl, setEditHydrationMl] = useState('250');
  const [editHydrationBev, setEditHydrationBev] = useState('Water');
  const [editHydrationTime, setEditHydrationTime] = useState('08:00');

  // Wellness journal & recovery state
  const [journalDate, setJournalDate] = useState(today);
  const [moodScore, setMoodScore] = useState(4);
  const [energyScore, setEnergyScore] = useState(4);
  const [fatigueLevel, setFatigueLevel] = useState<number | undefined>(undefined);
  const [isRestDay, setIsRestDay] = useState(false);
  const [relaxationMinutes, setRelaxationMinutes] = useState(15);
  const [journalNotes, setJournalNotes] = useState('');

  // Two-step delete confirmations
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const previewSleepMins = computeSleepDurationMinutes(bedtime, wakeTime);
  const loggedSleepDays = weekSeries.filter((d) => d.sleepMinutes > 0);
  const avgSleep7dMins =
    loggedSleepDays.length > 0
      ? Math.round(
          loggedSleepDays.reduce((a, d) => a + d.sleepMinutes, 0) /
            loggedSleepDays.length
        )
      : 0;
  const sleepGoalMinutes = Math.round((vital.settings.sleepGoalHours || 7.5) * 60);

  const hydrationTarget = vital.settings.dailyHydrationTargetMl || 2500;
  const hydrationPct = Math.min(
    100,
    Math.round((todaySummary.hydrationMl / Math.max(1, hydrationTarget)) * 100)
  );
  const activeHydrationSeries = hydrationChartWindow === 7 ? weekSeries : monthSeries;
  const maxHydrationBar = Math.max(
    hydrationTarget,
    ...activeHydrationSeries.map((d) => d.hydrationMl)
  );

  // Build current calendar month cells for sleep calendar
  const nowDate = new Date();
  const calYear = nowDate.getFullYear();
  const calMonth = nowDate.getMonth();
  const monthDaysCount = new Date(calYear, calMonth + 1, 0).getDate();
  const monthLabel = nowDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const sleepMonthCells = Array.from({ length: monthDaysCount }, (_, idx) => {
    const dayNum = idx + 1;
    const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(
      dayNum
    ).padStart(2, '0')}`;
    const summary = summarizeVitalDay(vital, dateStr);
    return { dayNum, dateStr, sleepMinutes: summary.sleepMinutes };
  });

  const enabledAlarms = db.alarms.filter((a) => a.enabled);

  const handleSaveSleep = (e: React.FormEvent) => {
    e.preventDefault();
    if (previewSleepMins <= 0) return;
    onAddSleepLog({
      id: `slp_${Date.now()}`,
      date: sleepDate || today,
      bedtimeHHMM: bedtime,
      wakeTimeHHMM: wakeTime,
      durationMinutes: previewSleepMins,
      qualityRating: sleepQuality,
      notes: sleepNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setSleepNotes('');
  };

  const quickAddHydration = (amountMl: number, label = 'Water') => {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    onAddHydrationLog({
      id: `hyd_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      date: today,
      amountMl,
      timeHHMM: hhmm,
      beverage: label,
      createdAt: now.toISOString(),
    });
  };

  const handleStartEditHydration = (h: HydrationLog) => {
    setEditingHydrationId(h.id);
    setEditHydrationMl(String(h.amountMl));
    setEditHydrationBev(h.beverage);
    setEditHydrationTime(h.timeHHMM);
  };

  const handleCommitHydrationEdit = (original: HydrationLog) => {
    const parsedMl = Math.max(50, Math.min(3000, Number(editHydrationMl) || original.amountMl));
    onUpdateHydrationLog({
      ...original,
      amountMl: parsedMl,
      beverage: editHydrationBev.trim() || 'Water',
      timeHHMM: editHydrationTime || original.timeHHMM,
    });
    setEditingHydrationId(null);
  };

  const handleSaveJournal = (e: React.FormEvent) => {
    e.preventDefault();
    onAddJournalEntry({
      id: `jrn_${Date.now()}`,
      date: journalDate || today,
      moodScore,
      energyScore,
      fatigueLevel,
      isRestDay,
      relaxationMinutes: Math.max(0, relaxationMinutes),
      notes:
        journalNotes.trim() ||
        (isRestDay ? 'Planned active recovery / rest day' : 'Daily check-in'),
      createdAt: new Date().toISOString(),
    });
    setJournalNotes('');
    setIsRestDay(false);
    setFatigueLevel(undefined);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800/80 pb-5">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100">
            Sleep Intelligence, Hydration &amp; Recovery
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manual sleep logs, morning routine planner, hydration trends, and supportive rest-day recovery tracking.
          </p>
        </div>

        <div className="inline-flex flex-wrap p-1 rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
          {(
            [
              { id: 'sleep', label: 'Sleep & Morning' },
              { id: 'hydration', label: 'Hydration' },
              { id: 'activity', label: 'Activity' },
              { id: 'journal', label: 'Recovery & Rest' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors ${
                tab === item.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* SLEEP INTELLIGENCE & MORNING ROUTINE */}
      {tab === 'sleep' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveSleep}
              className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Moon className="w-5 h-5 text-blue-500" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Log Sleep Schedule
                  </h2>
                </div>
                <span className="font-mono text-xs text-cyan-600 dark:text-cyan-400">
                  Computed: {formatMinutesAsHours(previewSleepMins)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    Wake Date
                  </label>
                  <input
                    type="date"
                    value={sleepDate}
                    onChange={(e) => setSleepDate(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    Bedtime
                  </label>
                  <input
                    type="time"
                    value={bedtime}
                    onChange={(e) => setBedtime(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    Wake-Up Time
                  </label>
                  <input
                    type="time"
                    value={wakeTime}
                    onChange={(e) => setWakeTime(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    Rested Feeling (1–5 self-rating)
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={sleepQuality}
                    onChange={(e) => setSleepQuality(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {sleepQuality} / 5
                  </span>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    Notes (optional)
                  </label>
                  <input
                    type="text"
                    value={sleepNotes}
                    onChange={(e) => setSleepNotes(e.target.value)}
                    placeholder="e.g., No screens 30m before bed"
                    className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[42px] rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                Save Sleep Entry
              </button>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Measurement Transparency: Sleep duration and consistency are computed strictly from your manually entered bedtime and wake-up logs—no automated sleep-stage sensing is claimed.
              </p>
            </form>

            <div className="lg:col-span-6 space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Sleep Target, Wind-Down &amp; Smart Alarm Link
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('alarm')}
                    className="text-xs font-medium text-cyan-600 dark:text-cyan-400 inline-flex items-center gap-1"
                  >
                    Smart Alarm <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">
                      Target Sleep (hours)
                    </label>
                    <input
                      type="number"
                      min={4}
                      max={12}
                      step={0.5}
                      value={vital.settings.sleepGoalHours}
                      onChange={(e) =>
                        onUpdateVitalSettings({
                          ...vital.settings,
                          sleepGoalHours: Math.max(4, Number(e.target.value)),
                        })
                      }
                      className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">
                      Wind-Down Reminder
                    </label>
                    <input
                      type="time"
                      value={vital.settings.windDownTimeHHMM}
                      onChange={(e) =>
                        onUpdateVitalSettings({
                          ...vital.settings,
                          windDownTimeHHMM: e.target.value,
                        })
                      }
                      className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlarmClock className="w-4 h-4 text-blue-500 shrink-0" />
                    <span className="truncate text-slate-700 dark:text-slate-300">
                      {enabledAlarms.length > 0
                        ? `Active Wake Alarm: ${enabledAlarms[0].time} (${enabledAlarms[0].label})`
                        : 'No active Smart Alarm set'}
                    </span>
                  </div>
                  <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                    {avgSleep7dMins > 0 ? formatMinutesAsHours(avgSleep7dMins) : '0 logs'} 7d avg
                  </span>
                </div>
              </div>

              {/* 7-Day Sleep Consistency Chart */}
              <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    7-Day Sleep Consistency
                  </h3>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    Goal: {vital.settings.sleepGoalHours}h
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-2 h-28 items-end pt-2">
                  {weekSeries.map((day) => {
                    const maxM = Math.max(600, sleepGoalMinutes);
                    const pct =
                      day.sleepMinutes > 0
                        ? Math.max(10, Math.round((day.sleepMinutes / maxM) * 100))
                        : 6;
                    const metGoal = day.sleepMinutes >= sleepGoalMinutes;
                    return (
                      <div key={day.date} className="flex flex-col items-center gap-1 h-full">
                        <div className="w-full flex-1 flex items-end bg-slate-100 dark:bg-[#0B111E] rounded-md overflow-hidden">
                          <div
                            className={`w-full transition-all ${
                              day.sleepMinutes === 0
                                ? 'bg-slate-300/35 dark:bg-slate-700/30'
                                : metGoal
                                ? 'bg-emerald-500'
                                : 'bg-blue-500'
                            }`}
                            style={{ height: `${pct}%` }}
                            title={`${day.date}: ${formatMinutesAsHours(day.sleepMinutes)}`}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          {day.date.slice(8)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Monthly Sleep Calendar + Editable Morning Routine Planner + History */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Monthly Sleep Calendar */}
            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-cyan-500" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Monthly Sleep Calendar
                  </h3>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {monthLabel}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1.5 text-center">
                {sleepMonthCells.map((cell) => {
                  const hasLog = cell.sleepMinutes > 0;
                  const met = cell.sleepMinutes >= sleepGoalMinutes;
                  return (
                    <div
                      key={cell.dateStr}
                      title={`${cell.dateStr}: ${
                        hasLog ? formatMinutesAsHours(cell.sleepMinutes) : 'No sleep entry'
                      }`}
                      className={`py-1.5 rounded-lg border text-[11px] font-mono ${
                        cell.dateStr === today
                          ? 'border-cyan-500'
                          : 'border-slate-200 dark:border-slate-800'
                      } ${
                        met
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : hasLog
                          ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                          : 'bg-slate-50 dark:bg-[#0B111E] text-slate-400'
                      }`}
                    >
                      <div>{cell.dayNum}</div>
                      <div className="text-[9px]">
                        {hasLog ? `${(cell.sleepMinutes / 60).toFixed(1)}h` : '·'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Editable Morning Routine Planner */}
            <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sun className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Morning Routine Planner
                  </h3>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {
                    (vital.morningRoutine || []).filter((item) =>
                      item.completedDates.includes(today)
                    ).length
                  }
                  /{(vital.morningRoutine || []).length} today
                </span>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {(vital.morningRoutine || []).map((item) => {
                  const doneToday = item.completedDates.includes(today);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleMorningRoutineToday(item.id, today)}
                        className="flex items-center gap-2 text-left min-w-0 flex-1"
                      >
                        {doneToday ? (
                          <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span
                          className={`truncate ${
                            doneToday
                              ? 'line-through text-slate-400'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {item.title}
                        </span>
                      </button>
                      <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {item.durationMinutes}m
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteMorningRoutineItem(item.id)}
                        className="p-1 text-slate-400 hover:text-red-500 shrink-0"
                        aria-label="Remove routine step"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                <input
                  type="text"
                  value={routineTitle}
                  onChange={(e) => setRoutineTitle(e.target.value)}
                  placeholder="Add morning step..."
                  className="flex-1 min-h-[36px] rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={routineMins}
                  onChange={(e) => setRoutineMins(Math.max(1, Number(e.target.value)))}
                  className="w-14 min-h-[36px] rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!routineTitle.trim()) return;
                    onAddMorningRoutineItem(routineTitle.trim(), routineMins);
                    setRoutineTitle('');
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Sleep History */}
            <div className="lg:col-span-3 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Sleep History
              </h3>
              {vital.sleepLogs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No sleep entries logged yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800/80 max-h-64 overflow-y-auto text-xs">
                  {vital.sleepLogs.map((s) => (
                    <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-slate-900 dark:text-slate-100 font-medium">
                          {s.date} · {formatMinutesAsHours(s.durationMinutes)}
                        </span>
                        <p className="text-slate-500 dark:text-slate-400">
                          {s.bedtimeHHMM} → {s.wakeTimeHHMM} · Rested {s.qualityRating}/5
                        </p>
                      </div>
                      {confirmDeleteKey === s.id ? (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteSleepLog(s.id);
                              setConfirmDeleteKey(null);
                            }}
                            className="px-2 py-1 rounded bg-red-600 text-white text-[11px]"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 text-[11px]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(s.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500"
                          aria-label="Delete sleep log"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* HYDRATION TRACKER */}
      {tab === 'hydration' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Droplets className="w-5 h-5 text-cyan-500" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Daily Water Intake
                  </h2>
                </div>
                <span className="font-mono tabular-nums text-xs text-cyan-600 dark:text-cyan-400">
                  {hydrationPct}% of personal target
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {vital.settings.hydrationUnit === 'glasses'
                    ? `${Math.round((todaySummary.hydrationMl / 250) * 10) / 10} glasses`
                    : `${todaySummary.hydrationMl} ml`}
                </span>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  /{' '}
                  {vital.settings.hydrationUnit === 'glasses'
                    ? `${Math.round((hydrationTarget / 250) * 10) / 10} glasses`
                    : `${hydrationTarget} ml`}
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-cyan-500 transition-all duration-300"
                  style={{ width: `${hydrationPct}%` }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[250, 500, 750].map((ml) => (
                  <button
                    key={ml}
                    type="button"
                    onClick={() => quickAddHydration(ml)}
                    className="min-h-[42px] rounded-xl bg-cyan-500/12 border border-cyan-500/35 text-xs font-mono font-semibold text-cyan-700 dark:text-cyan-300 inline-flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {ml} ml
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                <input
                  type="number"
                  min={50}
                  max={2000}
                  step={50}
                  value={customMl}
                  onChange={(e) => setCustomMl(e.target.value)}
                  className="w-24 min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={beverage}
                  onChange={(e) => setBeverage(e.target.value)}
                  placeholder="Water / Herbal Tea"
                  className="flex-1 min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() =>
                    quickAddHydration(
                      Math.max(50, Number(customMl) || 250),
                      beverage.trim() || 'Water'
                    )
                  }
                  className="min-h-[40px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                >
                  Add Intake
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Customizable Hydration Preferences
                </h2>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">
                      Personal Daily Goal (ml)
                    </label>
                    <input
                      type="number"
                      min={1000}
                      max={6000}
                      step={250}
                      value={vital.settings.dailyHydrationTargetMl}
                      onChange={(e) =>
                        onUpdateVitalSettings({
                          ...vital.settings,
                          dailyHydrationTargetMl: Math.max(1000, Number(e.target.value)),
                        })
                      }
                      className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">
                      Display Unit
                    </label>
                    <select
                      value={vital.settings.hydrationUnit}
                      onChange={(e) =>
                        onUpdateVitalSettings({
                          ...vital.settings,
                          hydrationUnit: e.target.value as 'ml' | 'glasses',
                        })
                      }
                      className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-slate-900 dark:text-slate-100"
                    >
                      <option value="ml">Milliliters (ml)</option>
                      <option value="glasses">Glasses (250 ml)</option>
                    </select>
                  </div>
                </div>
                <label className="flex items-center justify-between text-xs pt-1">
                  <span className="text-slate-700 dark:text-slate-300">
                    Study-break hydration reminder prompts
                  </span>
                  <input
                    type="checkbox"
                    checked={vital.settings.hydrationReminderEnabled}
                    onChange={(e) =>
                      onUpdateVitalSettings({
                        ...vital.settings,
                        hydrationReminderEnabled: e.target.checked,
                      })
                    }
                    className="accent-cyan-500"
                  />
                </label>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Hydration Log (Add, Edit, or Delete)
                </h3>
                {vital.hydrationLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No hydration logs recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800/80 max-h-60 overflow-y-auto text-xs">
                    {vital.hydrationLogs.slice(0, 15).map((h) => (
                      <div key={h.id} className="py-2.5">
                        {editingHydrationId === h.id ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="number"
                              min={50}
                              max={3000}
                              value={editHydrationMl}
                              onChange={(e) => setEditHydrationMl(e.target.value)}
                              className="w-20 min-h-[32px] rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-2 font-mono"
                            />
                            <input
                              type="text"
                              value={editHydrationBev}
                              onChange={(e) => setEditHydrationBev(e.target.value)}
                              className="flex-1 min-h-[32px] rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-2"
                            />
                            <input
                              type="time"
                              value={editHydrationTime}
                              onChange={(e) => setEditHydrationTime(e.target.value)}
                              className="min-h-[32px] rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-2 font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitHydrationEdit(h)}
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingHydrationId(null)}
                              className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-400">
                                +{h.amountMl} ml
                              </span>
                              <span className="text-slate-600 dark:text-slate-300 ml-2">
                                {h.beverage} · {h.date} {h.timeHHMM}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStartEditHydration(h)}
                                className="p-1.5 text-slate-400 hover:text-cyan-500"
                                aria-label="Edit hydration log"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteHydrationLog(h.id)}
                                className="p-1.5 text-slate-400 hover:text-red-500"
                                aria-label="Delete hydration log"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Weekly & Monthly Hydration Chart */}
          <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Weekly &amp; Monthly Hydration Consistency
              </h3>
              <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800">
                {([7, 30] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setHydrationChartWindow(w)}
                    className={`px-3 py-1 rounded-md text-xs font-mono ${
                      hydrationChartWindow === w
                        ? 'bg-cyan-600 text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {w}d
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-end gap-1 h-32">
              {activeHydrationSeries.map((day) => {
                const pct =
                  day.hydrationMl > 0
                    ? Math.max(8, Math.round((day.hydrationMl / maxHydrationBar) * 100))
                    : 4;
                return (
                  <div
                    key={day.date}
                    className="flex-1 h-full flex items-end bg-slate-100 dark:bg-[#0B111E] rounded-sm overflow-hidden"
                    title={`${day.date}: ${day.hydrationMl} ml`}
                  >
                    <div
                      className={`w-full ${
                        day.hydrationMl >= hydrationTarget
                          ? 'bg-emerald-500'
                          : day.hydrationMl > 0
                          ? 'bg-cyan-500'
                          : 'bg-slate-300/35 dark:bg-slate-700/30'
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ACTIVITY SUMMARY TAB */}
      {tab === 'activity' && (
        <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-blue-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                7-Day Movement Breakdown
              </h2>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Daily Goal (mins):</span>
              <input
                type="number"
                min={10}
                max={240}
                step={5}
                value={vital.settings.dailyActivityTargetMinutes}
                onChange={(e) =>
                  onUpdateVitalSettings({
                    ...vital.settings,
                    dailyActivityTargetMinutes: Math.max(10, Number(e.target.value)),
                  })
                }
                className="w-20 min-h-[34px] rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-2 font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
            {weekSeries.map((day) => (
              <div key={day.date} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {day.date}
                </span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  Active: {day.activeMinutes}m · Run: {day.runKm} km · Walk: {day.walkKm} km · Yoga:{' '}
                  {day.yogaMinutes}m · Breath: {day.breathingMinutes}m
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RECOVERY & REST CENTER TAB */}
      {tab === 'journal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveJournal}
            className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <HeartPulse className="w-5 h-5 text-cyan-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recovery Check-In, Fatigue &amp; Rest Day Planner
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={journalDate}
                  onChange={(e) => setJournalDate(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Relaxation Time (mins)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={relaxationMinutes}
                  onChange={(e) => setRelaxationMinutes(Number(e.target.value))}
                  className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  Mood (1–5): <span className="font-mono">{moodScore}</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={moodScore}
                  onChange={(e) => setMoodScore(Number(e.target.value))}
                  className="w-full accent-cyan-500"
                />
              </div>
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  Energy Level (1–5): <span className="font-mono">{energyScore}</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={energyScore}
                  onChange={(e) => setEnergyScore(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
            </div>

            {/* Optional 1-5 Subjective Fatigue Check-In */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  Optional Fatigue Check-In (1 = fresh, 5 = very tired)
                </span>
                {fatigueLevel !== undefined && (
                  <button
                    type="button"
                    onClick={() => setFatigueLevel(undefined)}
                    className="text-[11px] text-slate-400 hover:text-slate-600"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setFatigueLevel(lvl)}
                    className={`min-h-[36px] rounded-xl font-mono border transition-colors ${
                      fatigueLevel === lvl
                        ? lvl >= 4
                          ? 'bg-amber-500/20 border-amber-500 text-amber-600 dark:text-amber-300'
                          : 'bg-cyan-500/20 border-cyan-500 text-cyan-600 dark:text-cyan-300'
                        : 'bg-slate-50 dark:bg-[#0B111E] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            {fatigueLevel !== undefined && fatigueLevel >= 4 && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3.5 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                <strong>Gentle Recovery Reminder:</strong> High fatigue noted ({fatigueLevel}/5). Consider scheduling a planned Rest Day, gentle Balasana / Shavasana, or calm evening breathing instead of intense exercise.
              </div>
            )}

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={isRestDay}
                onChange={(e) => setIsRestDay(e.target.checked)}
                className="accent-cyan-500"
              />
              Mark as planned Rest &amp; Recovery Day (preserves wellness consistency streak)
            </label>

            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Weekly Recovery Notes &amp; Reflection
              </label>
              <textarea
                rows={3}
                value={journalNotes}
                onChange={(e) => setJournalNotes(e.target.value)}
                placeholder="How did study load, sleep, and body recovery feel today?"
                className="w-full rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-semibold"
            >
              Save Recovery Entry
            </button>
          </form>

          <div className="lg:col-span-6 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Quick Gentle Recovery Sessions
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('vital-studio')}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-left hover:border-cyan-500/50"
                >
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    Restorative Yoga
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Balasana &amp; Shavasana
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('vital-studio')}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-left hover:border-cyan-500/50"
                >
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    Wind-Down Breath
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    1–5 min calm pacing
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('vital-study-care')}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-left hover:border-cyan-500/50"
                >
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    Eye &amp; Neck Care
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    20-20-20 screen break
                  </div>
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recovery &amp; Rest-Day History
              </h3>
              {vital.wellnessJournal.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                  No recovery reflections or rest days logged yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800/80 max-h-72 overflow-y-auto text-xs">
                  {vital.wellnessJournal.map((j) => (
                    <div key={j.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="font-mono text-slate-900 dark:text-slate-100 font-medium">
                          {j.date} · Mood {j.moodScore}/5 · Energy {j.energyScore}/5
                          {j.fatigueLevel ? ` · Fatigue ${j.fatigueLevel}/5` : ''}
                          {j.isRestDay ? ' · Rest Day' : ''}
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {j.notes}
                        </p>
                      </div>
                      {confirmDeleteKey === j.id ? (
                        <div className="flex gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteJournalEntry(j.id);
                              setConfirmDeleteKey(null);
                            }}
                            className="px-2 py-1 rounded bg-red-600 text-white text-[11px]"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 text-[11px]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(j.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500 shrink-0"
                          aria-label="Delete journal entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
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
