import React, { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Edit3,
  LineChart,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  AppDatabaseState,
  HydrationLog,
  NutritionEntry,
  SleepLog,
  WellnessJournalEntry,
} from '../../core/types';
import { formatMinutesAsHours, getTodayDateStr } from '../../core/storage';
import {
  buildVitalDateRangeSeries,
  buildVitalWindowSeries,
  computeVitalAchievements,
  computeVitalRecords,
  formatPace,
  getOffsetDateStr,
  summarizeVitalDay,
} from '../../core/vitalEngine';

interface VitalAnalyticsViewProps {
  db: AppDatabaseState;
  initialTab?: 'reports' | 'calendar' | 'achievements';
  onDeleteRun: (id: string) => void;
  onDeleteYogaLog: (id: string) => void;
  onDeleteBreathingLog: (id: string) => void;
  onDeleteActivityLog: (id: string) => void;
  onUpdateSleepLog: (log: SleepLog) => void;
  onDeleteSleepLog: (id: string) => void;
  onUpdateHydrationLog: (log: HydrationLog) => void;
  onDeleteHydrationLog: (id: string) => void;
  onUpdateNutritionLog: (entry: NutritionEntry) => void;
  onDeleteNutritionLog: (id: string) => void;
  onUpdateJournalEntry: (entry: WellnessJournalEntry) => void;
  onDeleteJournalEntry: (id: string) => void;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface SvgLineTrendProps {
  values: number[];
  labels: string[];
  strokeColor: string;
  unit: string;
}

const SvgLineTrend: React.FC<SvgLineTrendProps> = ({
  values,
  labels,
  strokeColor,
  unit,
}) => {
  const maxVal = Math.max(1, ...values);
  const w = 360;
  const h = 110;
  const padX = 12;
  const padY = 12;
  const stepX = values.length > 1 ? (w - padX * 2) / (values.length - 1) : 0;

  const coords = values.map((v, idx) => {
    const x = values.length === 1 ? w / 2 : padX + idx * stepX;
    const y = h - padY - (v / maxVal) * (h - padY * 2);
    return { x, y, v, label: labels[idx] };
  });

  const pointsAttr = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-36 overflow-visible bg-slate-50 dark:bg-[#0B111E] rounded-xl p-2"
      role="img"
      aria-label="Trend line chart"
    >
      <line
        x1={padX}
        y1={h - padY}
        x2={w - padX}
        y2={h - padY}
        stroke="currentColor"
        className="text-slate-300 dark:text-slate-800"
        strokeWidth="1"
      />
      {coords.length > 1 && (
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pointsAttr}
        />
      )}
      {coords.map((c) => (
        <circle
          key={c.label}
          cx={c.x}
          cy={c.y}
          r={values.length > 25 ? 2.5 : 4}
          fill={strokeColor}
        >
          <title>{`${c.label}: ${c.v} ${unit}`}</title>
        </circle>
      ))}
    </svg>
  );
};

export const VitalAnalyticsView: React.FC<VitalAnalyticsViewProps> = ({
  db,
  initialTab = 'reports',
  onDeleteRun,
  onDeleteYogaLog,
  onDeleteBreathingLog,
  onDeleteActivityLog,
  onUpdateSleepLog,
  onDeleteSleepLog,
  onUpdateHydrationLog,
  onDeleteHydrationLog,
  onUpdateNutritionLog,
  onDeleteNutritionLog,
  onUpdateJournalEntry,
  onDeleteJournalEntry,
}) => {
  const today = getTodayDateStr();
  const [activeTab, setActiveTab] = useState<'reports' | 'calendar' | 'achievements'>(
    initialTab
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [rangeMode, setRangeMode] = useState<'1d' | '7d' | '30d' | 'custom'>('7d');
  const [customStart, setCustomStart] = useState(getOffsetDateStr(13));
  const [customEnd, setCustomEnd] = useState(today);
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');

  // Health calendar state
  const nowDate = new Date();
  const [calYear, setCalYear] = useState(nowDate.getFullYear());
  const [calMonth, setCalMonth] = useState(nowDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(today);

  // Calendar day-detail inline edit state
  const [editItemKey, setEditItemKey] = useState<string | null>(null);
  const [editValue1, setEditValue1] = useState('');
  const [editValue2, setEditValue2] = useState('');

  const vital = db.vitalPro;
  const prs = computeVitalRecords(vital);
  const achievements = computeVitalAchievements(db);

  const series =
    rangeMode === '1d'
      ? buildVitalWindowSeries(vital, 1)
      : rangeMode === '7d'
      ? buildVitalWindowSeries(vital, 7)
      : rangeMode === '30d'
      ? buildVitalWindowSeries(vital, 30)
      : buildVitalDateRangeSeries(vital, customStart, customEnd);

  const totalRunKm = Math.round(series.reduce((a, d) => a + d.runKm, 0) * 100) / 100;
  const totalWalkKm = Math.round(series.reduce((a, d) => a + d.walkKm, 0) * 100) / 100;
  const totalActiveMins = series.reduce((a, d) => a + d.activeMinutes, 0);
  const totalYogaMins = series.reduce((a, d) => a + d.yogaMinutes, 0);
  const totalBreathMins = series.reduce((a, d) => a + d.breathingMinutes, 0);
  const activeDaysCount = series.filter((d) => d.activeMinutes > 0).length;
  const sleepDays = series.filter((d) => d.sleepMinutes > 0);
  const avgSleepMins =
    sleepDays.length > 0
      ? Math.round(
          sleepDays.reduce((a, d) => a + d.sleepMinutes, 0) / sleepDays.length
        )
      : 0;
  const avgHydrationMl = Math.round(
    series.reduce((a, d) => a + d.hydrationMl, 0) / Math.max(1, series.length)
  );

  const maxActive = Math.max(30, ...series.map((d) => d.activeMinutes));
  const maxDistance = Math.max(1, ...series.map((d) => d.runKm + d.walkKm));
  const maxSleep = Math.max(480, ...series.map((d) => d.sleepMinutes));
  const maxHydration = Math.max(
    vital.settings.dailyHydrationTargetMl,
    ...series.map((d) => d.hydrationMl)
  );

  // Calendar computations
  const firstDayWeekday = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const calTitle = new Date(calYear, calMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const shiftMonth = (delta: number) => {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
  };

  // Selected day detail logs
  const dayRuns = vital.runs.filter((r) => r.date === selectedDate);
  const dayYoga = vital.yogaLogs.filter((y) => y.date === selectedDate);
  const dayBreath = vital.breathingLogs.filter((b) => b.date === selectedDate);
  const dayActs = vital.activityLogs.filter((a) => a.date === selectedDate);
  const daySleep = vital.sleepLogs.filter((s) => s.date === selectedDate);
  const dayHydration = vital.hydrationLogs.filter((h) => h.date === selectedDate);
  const dayNutrition = (vital.nutritionLogs || []).filter((n) => n.date === selectedDate);
  const dayJournal = vital.wellnessJournal.filter((j) => j.date === selectedDate);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800/80 pb-5">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100">
            Wellness Analytics, Health Calendar &amp; Milestones
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Daily, weekly, monthly, and custom reports, interactive date-level editing calendar, and positive habit badges.
          </p>
        </div>

        <div className="inline-flex flex-wrap p-1 rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
          {(
            [
              { id: 'reports', label: 'Reports & Charts' },
              { id: 'calendar', label: 'Health Calendar' },
              { id: 'achievements', label: `Achievements (${unlockedCount}/${achievements.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors ${
                activeTab === t.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: REPORTS & CHARTS */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap p-1 rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800">
              {(
                [
                  { id: '1d', label: 'Daily' },
                  { id: '7d', label: 'Weekly (7d)' },
                  { id: '30d', label: 'Monthly (30d)' },
                  { id: 'custom', label: 'Custom Range' },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRangeMode(r.id)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors ${
                    rangeMode === r.id
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <div className="inline-flex p-1 rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
                  chartType === 'bar'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" /> Bar
              </button>
              <button
                type="button"
                onClick={() => setChartType('line')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
                  chartType === 'line'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <LineChart className="w-3.5 h-3.5" /> Line
              </button>
            </div>
          </div>

          {rangeMode === 'custom' && (
            <div className="rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-4 flex flex-wrap items-center gap-3 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Custom Range:</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="min-h-[36px] rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 font-mono text-slate-900 dark:text-slate-100"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="min-h-[36px] rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 font-mono text-slate-900 dark:text-slate-100"
              />
              <span className="font-mono text-slate-500 dark:text-slate-400">
                ({series.length} days)
              </span>
            </div>
          )}

          {/* Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Active Minutes</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {totalActiveMins}m
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Yoga {totalYogaMins}m · Breath {totalBreathMins}m
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Run + Walk Distance</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                {(totalRunKm + totalWalkKm).toFixed(2)} km
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Run {totalRunKm} · Walk {totalWalkKm}
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Avg Sleep (Logged)</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                {avgSleepMins > 0 ? formatMinutesAsHours(avgSleepMins) : '—'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {sleepDays.length} logged nights
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Daily Hydration Avg</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {avgHydrationMl} ml
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Target {vital.settings.dailyHydrationTargetMl} ml
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 col-span-2 lg:col-span-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">Consistency Rate</p>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {Math.round((activeDaysCount / Math.max(1, series.length)) * 100)}%
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Streak: {prs.activeStreak}d
              </p>
            </div>
          </div>

          {/* Interactive Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Activity Consistency ({series.length}d)
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  mins / day
                </span>
              </div>
              {chartType === 'line' ? (
                <SvgLineTrend
                  values={series.map((d) => d.activeMinutes)}
                  labels={series.map((d) => d.date)}
                  strokeColor="#3b82f6"
                  unit="m"
                />
              ) : (
                <div className="flex items-end gap-1 h-36">
                  {series.map((d) => {
                    const pct =
                      d.activeMinutes > 0
                        ? Math.max(8, Math.round((d.activeMinutes / maxActive) * 100))
                        : 4;
                    return (
                      <div
                        key={d.date}
                        className="flex-1 h-full flex items-end bg-slate-100 dark:bg-[#0B111E] rounded-sm overflow-hidden"
                        title={`${d.date}: ${d.activeMinutes}m`}
                      >
                        <div
                          className={`w-full ${
                            d.activeMinutes > 0
                              ? 'bg-blue-500'
                              : 'bg-slate-300/35 dark:bg-slate-700/30'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Running &amp; Walking Distance ({series.length}d)
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  km / day
                </span>
              </div>
              {chartType === 'line' ? (
                <SvgLineTrend
                  values={series.map((d) => Math.round((d.runKm + d.walkKm) * 100) / 100)}
                  labels={series.map((d) => d.date)}
                  strokeColor="#06b6d4"
                  unit="km"
                />
              ) : (
                <div className="flex items-end gap-1 h-36">
                  {series.map((d) => {
                    const dist = d.runKm + d.walkKm;
                    const pct =
                      dist > 0 ? Math.max(8, Math.round((dist / maxDistance) * 100)) : 4;
                    return (
                      <div
                        key={d.date}
                        className="flex-1 h-full flex items-end bg-slate-100 dark:bg-[#0B111E] rounded-sm overflow-hidden"
                        title={`${d.date}: ${dist.toFixed(2)} km`}
                      >
                        <div
                          className={`w-full ${
                            dist > 0
                              ? 'bg-cyan-500'
                              : 'bg-slate-300/35 dark:bg-slate-700/30'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Sleep Duration Trend ({series.length}d)
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  goal {vital.settings.sleepGoalHours}h
                </span>
              </div>
              {chartType === 'line' ? (
                <SvgLineTrend
                  values={series.map((d) => Math.round((d.sleepMinutes / 60) * 10) / 10)}
                  labels={series.map((d) => d.date)}
                  strokeColor="#6366f1"
                  unit="hrs"
                />
              ) : (
                <div className="flex items-end gap-1 h-36">
                  {series.map((d) => {
                    const pct =
                      d.sleepMinutes > 0
                        ? Math.max(8, Math.round((d.sleepMinutes / maxSleep) * 100))
                        : 4;
                    return (
                      <div
                        key={d.date}
                        className="flex-1 h-full flex items-end bg-slate-100 dark:bg-[#0B111E] rounded-sm overflow-hidden"
                        title={`${d.date}: ${formatMinutesAsHours(d.sleepMinutes)}`}
                      >
                        <div
                          className={`w-full ${
                            d.sleepMinutes > 0
                              ? 'bg-indigo-500'
                              : 'bg-slate-300/35 dark:bg-slate-700/30'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Hydration History ({series.length}d)
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  ml / day
                </span>
              </div>
              {chartType === 'line' ? (
                <SvgLineTrend
                  values={series.map((d) => d.hydrationMl)}
                  labels={series.map((d) => d.date)}
                  strokeColor="#10b981"
                  unit="ml"
                />
              ) : (
                <div className="flex items-end gap-1 h-36">
                  {series.map((d) => {
                    const pct =
                      d.hydrationMl > 0
                        ? Math.max(8, Math.round((d.hydrationMl / maxHydration) * 100))
                        : 4;
                    return (
                      <div
                        key={d.date}
                        className="flex-1 h-full flex items-end bg-slate-100 dark:bg-[#0B111E] rounded-sm overflow-hidden"
                        title={`${d.date}: ${d.hydrationMl} ml`}
                      >
                        <div
                          className={`w-full ${
                            d.hydrationMl > 0
                              ? 'bg-emerald-500'
                              : 'bg-slate-300/35 dark:bg-slate-700/30'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Personal Records */}
          <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-cyan-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Personal Wellness &amp; Endurance Records
              </h2>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] p-4">
                <span className="text-slate-500 dark:text-slate-400">Longest Run Distance</span>
                <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {prs.longestRunKm > 0 ? `${prs.longestRunKm} km` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] p-4">
                <span className="text-slate-500 dark:text-slate-400">Best Recorded Pace</span>
                <p className="mt-1 text-xl font-bold font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                  {formatPace(prs.bestPaceSecPerKm)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] p-4">
                <span className="text-slate-500 dark:text-slate-400">Longest Run Duration</span>
                <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {prs.longestRunMinutes > 0 ? `${prs.longestRunMinutes} min` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] p-4">
                <span className="text-slate-500 dark:text-slate-400">Yoga &amp; Mindful Total</span>
                <p className="mt-1 text-xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {prs.totalYogaSessions + prs.totalBreathingSessions} sessions
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE HEALTH CALENDAR WITH EDIT / DELETE */}
      {activeTab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-cyan-500" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {calTitle}
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="p-2 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCalYear(nowDate.getFullYear());
                    setCalMonth(nowDate.getMonth());
                    setSelectedDate(today);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  className="p-2 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-slate-400">
              {WEEKDAY_HEADERS.map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: firstDayWeekday }).map((_, idx) => (
                <div key={`pad_${idx}`} />
              ))}
              {Array.from({ length: daysInMonth }, (_, idx) => {
                const dayNum = idx + 1;
                const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(
                  dayNum
                ).padStart(2, '0')}`;
                const sum = summarizeVitalDay(vital, dateStr);
                const isSelected = selectedDate === dateStr;
                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => {
                      setSelectedDate(dateStr);
                      setEditItemKey(null);
                    }}
                    className={`min-h-[58px] p-1.5 rounded-xl border text-left transition-colors flex flex-col justify-between ${
                      isSelected
                        ? 'border-cyan-500 bg-cyan-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B111E] hover:border-cyan-500/40'
                    }`}
                  >
                    <span
                      className={`text-xs font-mono ${
                        dateStr === today
                          ? 'text-cyan-600 dark:text-cyan-400 font-bold'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {dayNum}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(sum.runKm > 0 || sum.walkKm > 0 || sum.activeMinutes > 0) && (
                        <span className="w-2 h-2 rounded-full bg-blue-500" title="Movement" />
                      )}
                      {sum.yogaMinutes > 0 && (
                        <span className="w-2 h-2 rounded-full bg-cyan-400" title="Yoga" />
                      )}
                      {sum.sleepMinutes > 0 && (
                        <span className="w-2 h-2 rounded-full bg-indigo-400" title="Sleep" />
                      )}
                      {sum.nutritionCount > 0 && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500" title="Nutrition" />
                      )}
                      {sum.isRestDay && (
                        <span className="w-2 h-2 rounded-full bg-amber-400" title="Rest day" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-500" /> Activity / Run
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-cyan-400" /> Yoga
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-indigo-400" /> Sleep
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Nutrition
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400" /> Rest Day
              </span>
            </div>
          </div>

          {/* Day Detail Inspector with Edit & Delete */}
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Records for <span className="font-mono">{selectedDate}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Inspect, edit, or delete entries recorded on this date.
              </p>
            </div>

            <div className="space-y-3 max-h-[460px] overflow-y-auto text-xs">
              {dayRuns.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {r.activityMode === 'walking' ? 'Walking' : 'Running'} · {r.distanceKm} km
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 font-mono">
                      {Math.round(r.durationSeconds / 60)}m · {r.source.toUpperCase()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteRun(r.id)}
                    className="p-1.5 text-slate-400 hover:text-red-500"
                    aria-label="Delete run session"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {dayYoga.map((y) => (
                <div
                  key={y.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Yoga: {y.poseName}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 font-mono">
                      {y.durationMinutes}m · {y.category}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteYogaLog(y.id)}
                    className="p-1.5 text-slate-400 hover:text-red-500"
                    aria-label="Delete yoga log"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {dayBreath.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Breathing: {b.title}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 font-mono">
                      {Math.round(b.durationSeconds / 60)}m · {b.cyclesCompleted} cycles
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteBreathingLog(b.id)}
                    className="p-1.5 text-slate-400 hover:text-red-500"
                    aria-label="Delete breathing log"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {dayActs.map((a) => (
                <div
                  key={a.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {a.title}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 font-mono">
                      {a.durationMinutes}m
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteActivityLog(a.id)}
                    className="p-1.5 text-slate-400 hover:text-red-500"
                    aria-label="Delete activity log"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {daySleep.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  {editItemKey === s.id ? (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={1}
                          max={5}
                          value={editValue1}
                          onChange={(e) => setEditValue1(e.target.value)}
                          className="w-16 rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 px-2 py-1 font-mono"
                          title="Quality 1-5"
                        />
                        <input
                          type="text"
                          value={editValue2}
                          onChange={(e) => setEditValue2(e.target.value)}
                          placeholder="Sleep notes..."
                          className="flex-1 rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 px-2 py-1"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateSleepLog({
                              ...s,
                              qualityRating: Math.min(5, Math.max(1, Number(editValue1) || s.qualityRating)),
                              notes: editValue2.trim() || undefined,
                            });
                            setEditItemKey(null);
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditItemKey(null)}
                          className="px-2.5 py-1 rounded bg-slate-200 dark:bg-slate-800"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          Sleep · {formatMinutesAsHours(s.durationMinutes)}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          {s.bedtimeHHMM} → {s.wakeTimeHHMM} · Rested {s.qualityRating}/5
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditItemKey(s.id);
                            setEditValue1(String(s.qualityRating));
                            setEditValue2(s.notes || '');
                          }}
                          className="p-1.5 text-slate-400 hover:text-cyan-500"
                          aria-label="Edit sleep entry"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSleepLog(s.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500"
                          aria-label="Delete sleep entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {dayHydration.map((h) => (
                <div
                  key={h.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  {editItemKey === h.id ? (
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="number"
                        min={50}
                        max={2000}
                        value={editValue1}
                        onChange={(e) => setEditValue1(e.target.value)}
                        className="w-20 rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 px-2 py-1 font-mono"
                      />
                      <input
                        type="text"
                        value={editValue2}
                        onChange={(e) => setEditValue2(e.target.value)}
                        className="flex-1 rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 px-2 py-1"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateHydrationLog({
                            ...h,
                            amountMl: Math.max(50, Number(editValue1) || h.amountMl),
                            beverage: editValue2.trim() || h.beverage,
                          });
                          setEditItemKey(null);
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditItemKey(null)}
                        className="px-2.5 py-1 rounded bg-slate-200 dark:bg-slate-800"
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
                        <span className="ml-2 text-slate-600 dark:text-slate-300">
                          {h.beverage} · {h.timeHHMM}
                        </span>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditItemKey(h.id);
                            setEditValue1(String(h.amountMl));
                            setEditValue2(h.beverage);
                          }}
                          className="p-1.5 text-slate-400 hover:text-cyan-500"
                          aria-label="Edit hydration entry"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteHydrationLog(h.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500"
                          aria-label="Delete hydration entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {dayNutrition.map((n) => (
                <div
                  key={n.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  {editItemKey === n.id ? (
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={editValue1}
                        onChange={(e) => setEditValue1(e.target.value)}
                        className="flex-1 rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 px-2 py-1"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateNutritionLog({
                            ...n,
                            foodSummary: editValue1.trim() || n.foodSummary,
                          });
                          setEditItemKey(null);
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditItemKey(null)}
                        className="px-2.5 py-1 rounded bg-slate-200 dark:bg-slate-800"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100 capitalize">
                          {n.mealType} · {n.timeHHMM}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">{n.foodSummary}</div>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditItemKey(n.id);
                            setEditValue1(n.foodSummary);
                          }}
                          className="p-1.5 text-slate-400 hover:text-cyan-500"
                          aria-label="Edit meal"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteNutritionLog(n.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500"
                          aria-label="Delete meal"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {dayJournal.map((j) => (
                <div
                  key={j.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  {editItemKey === j.id ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={editValue1}
                        onChange={(e) => setEditValue1(e.target.value)}
                        className="w-full rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 px-2 py-1"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateJournalEntry({
                              ...j,
                              notes: editValue1.trim() || j.notes,
                            });
                            setEditItemKey(null);
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditItemKey(null)}
                          className="px-2.5 py-1 rounded bg-slate-200 dark:bg-slate-800"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-slate-900 dark:text-slate-100">
                          Journal · Mood {j.moodScore}/5 {j.isRestDay ? '· Rest Day' : ''}
                        </div>
                        <p className="text-slate-500 dark:text-slate-400">{j.notes}</p>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditItemKey(j.id);
                            setEditValue1(j.notes);
                          }}
                          className="p-1.5 text-slate-400 hover:text-cyan-500"
                          aria-label="Edit journal note"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteJournalEntry(j.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500"
                          aria-label="Delete journal note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {dayRuns.length +
                dayYoga.length +
                dayBreath.length +
                dayActs.length +
                daySleep.length +
                dayHydration.length +
                dayNutrition.length +
                dayJournal.length ===
                0 && (
                <p className="py-8 text-center text-slate-500 dark:text-slate-400">
                  No wellness logs recorded for {selectedDate}.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ACHIEVEMENT CENTER (POSITIVE MILESTONES ONLY) */}
      {activeTab === 'achievements' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-4 text-xs text-slate-600 dark:text-slate-300">
            <strong className="text-slate-900 dark:text-slate-100">
              Encouraging Personal Milestones:
            </strong>{' '}
            Badges celebrate steady student wellness habits without rankings, leaderboards, guilt, or body comparisons.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {achievements.map((ach) => (
              <div
                key={ach.id}
                className={`rounded-2xl border p-5 space-y-2.5 ${
                  ach.unlocked
                    ? 'bg-white dark:bg-[#101726] border-cyan-500/50'
                    : 'bg-slate-50 dark:bg-[#0B111E] border-slate-200 dark:border-slate-800/80 opacity-85'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Award
                    className={`w-5 h-5 ${
                      ach.unlocked ? 'text-cyan-500' : 'text-slate-400'
                    }`}
                  />
                  <span
                    className={`text-[11px] font-mono ${
                      ach.unlocked ? 'text-emerald-500 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {ach.unlocked ? 'Unlocked' : ach.progressLabel}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {ach.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {ach.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
