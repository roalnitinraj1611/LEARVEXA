import React, { useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Droplets,
  Eye,
  EyeOff,
  Footprints,
  HeartPulse,
  Moon,
  SlidersHorizontal,
  Wind,
} from 'lucide-react';
import {
  AppDatabaseState,
  NavSection,
  VitalDashboardWidget,
  VitalPreferredMetricKey,
  VitalWidgetId,
} from '../../core/types';
import { formatMinutesAsHours, getTodayDateStr } from '../../core/storage';
import {
  buildVitalWindowSeries,
  computeVitalRecords,
  isWithinQuietHours,
  summarizeVitalDay,
} from '../../core/vitalEngine';

interface VitalCommandCenterViewProps {
  db: AppDatabaseState;
  onNavigate: (section: NavSection) => void;
  onUpdateWidgets: (widgets: VitalDashboardWidget[]) => void;
  onUpdatePreferredMetrics: (metrics: VitalPreferredMetricKey[]) => void;
}

const METRIC_OPTIONS: Array<{ key: VitalPreferredMetricKey; label: string }> = [
  { key: 'active_minutes', label: 'Daily Activity Minutes' },
  { key: 'distance_km', label: 'Walking & Running Distance' },
  { key: 'sleep_hours', label: 'Sleep & Recovery' },
  { key: 'hydration_ml', label: 'Hydration Intake' },
  { key: 'yoga_minutes', label: 'Yoga & Mindful Breathing' },
  { key: 'rest_days', label: '7-Day Active Streak' },
];

export const VitalCommandCenterView: React.FC<VitalCommandCenterViewProps> = ({
  db,
  onNavigate,
  onUpdateWidgets,
  onUpdatePreferredMetrics,
}) => {
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const vital = db.vitalPro;
  const today = getTodayDateStr();
  const todaySummary = summarizeVitalDay(vital, today);
  const weekSeries = buildVitalWindowSeries(vital, 7);
  const records = computeVitalRecords(vital);

  const now = new Date();

  const activityTarget = vital.settings.dailyActivityTargetMinutes || 45;
  const activityPct = Math.min(
    100,
    Math.round((todaySummary.activeMinutes / Math.max(1, activityTarget)) * 100)
  );
  const hydrationTarget = vital.settings.dailyHydrationTargetMl || 2500;
  const hydrationPct = Math.min(
    100,
    Math.round((todaySummary.hydrationMl / Math.max(1, hydrationTarget)) * 100)
  );

  const maxWeeklyMinutes = Math.max(
    activityTarget,
    ...weekSeries.map((d) => d.activeMinutes),
    30
  );

  const moveWidget = (id: VitalWidgetId, dir: 'up' | 'down') => {
    const idx = vital.dashboardWidgets.findIndex((w) => w.id === id);
    if (idx < 0) return;
    const target = dir === 'up' ? idx - 1 : idx + 1;
    if (target < 0 || target >= vital.dashboardWidgets.length) return;
    const copy = [...vital.dashboardWidgets];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    onUpdateWidgets(copy);
  };

  const toggleWidget = (id: VitalWidgetId) => {
    onUpdateWidgets(
      vital.dashboardWidgets.map((w) =>
        w.id === id ? { ...w, visible: !w.visible } : w
      )
    );
  };

  // Build today's chronological wellness + study timeline from real logs
  const timelineItems: Array<{
    id: string;
    time: string;
    category: string;
    title: string;
    metric: string;
  }> = [];

  for (const r of vital.runs.filter((x) => x.date === today)) {
    timelineItems.push({
      id: r.id,
      time: new Date(r.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      category: r.source === 'gps' ? 'GPS Run' : 'Manual Run',
      title: `${r.distanceKm.toFixed(2)} km Run`,
      metric: `${Math.round(r.durationSeconds / 60)}m`,
    });
  }
  for (const y of vital.yogaLogs.filter((x) => x.date === today)) {
    timelineItems.push({
      id: y.id,
      time: new Date(y.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      category: y.category,
      title: y.poseName,
      metric: `${y.durationMinutes}m`,
    });
  }
  for (const b of vital.breathingLogs.filter((x) => x.date === today)) {
    timelineItems.push({
      id: b.id,
      time: new Date(b.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      category: 'Breathing',
      title: b.title,
      metric: `${Math.max(1, Math.round(b.durationSeconds / 60))}m`,
    });
  }
  for (const a of vital.activityLogs.filter((x) => x.date === today)) {
    timelineItems.push({
      id: a.id,
      time: new Date(a.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      category: 'Movement',
      title: a.title,
      metric: a.distanceKm ? `${a.durationMinutes}m · ${a.distanceKm} km` : `${a.durationMinutes}m`,
    });
  }
  for (const h of vital.hydrationLogs.filter((x) => x.date === today)) {
    timelineItems.push({
      id: h.id,
      time: h.timeHHMM,
      category: 'Hydration',
      title: h.beverage,
      metric: `${h.amountMl} ml`,
    });
  }
  for (const s of vital.sleepLogs.filter((x) => x.date === today)) {
    timelineItems.push({
      id: s.id,
      time: s.wakeTimeHHMM,
      category: 'Sleep Log',
      title: `Bed ${s.bedtimeHHMM} → Wake ${s.wakeTimeHHMM}`,
      metric: formatMinutesAsHours(s.durationMinutes),
    });
  }

  const togglePreferredMetric = (key: VitalPreferredMetricKey) => {
    const exists = vital.preferredMetrics.includes(key);
    if (exists && vital.preferredMetrics.length <= 1) return;
    const next = exists
      ? vital.preferredMetrics.filter((k) => k !== key)
      : [...vital.preferredMetrics, key];
    onUpdatePreferredMetrics(next);
  };

  const renderWidget = (widgetId: VitalWidgetId) => {
    if (widgetId === 'daily_overview') {
      const selectedMetrics =
        vital.preferredMetrics && vital.preferredMetrics.length > 0
          ? vital.preferredMetrics
          : (['active_minutes', 'distance_km', 'sleep_hours', 'hydration_ml'] as VitalPreferredMetricKey[]);

      return (
        <div key={widgetId} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {selectedMetrics.includes('active_minutes') && (
            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Daily Activity Minutes
                </span>
                <Activity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {todaySummary.activeMinutes}m
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  / {activityTarget}m goal
                </span>
              </div>
              <div className="mt-4 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-300"
                  style={{ width: `${activityPct}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {activityPct}% daily target · {records.activeStreak}d streak
              </p>
            </div>
          )}

          {selectedMetrics.includes('distance_km') && (
            <button
              type="button"
              onClick={() => onNavigate('vital-run')}
              className="text-left rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 hover:border-cyan-500/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Walking &amp; Running Distance
                </span>
                <Footprints className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {(todaySummary.runKm + todaySummary.walkKm).toFixed(2)}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">km today</span>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Run: {todaySummary.runKm.toFixed(2)} km · Walk: {todaySummary.walkKm.toFixed(2)} km
              </p>
            </button>
          )}

          {selectedMetrics.includes('sleep_hours') && (
            <button
              type="button"
              onClick={() => onNavigate('vital-health')}
              className="text-left rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 hover:border-blue-500/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Sleep &amp; Recovery Summary
                </span>
                <Moon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {todaySummary.sleepMinutes > 0
                    ? formatMinutesAsHours(todaySummary.sleepMinutes)
                    : 'Not logged'}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {todaySummary.isRestDay
                  ? 'Rest & Recovery Day active'
                  : `Target: ${vital.settings.sleepGoalHours}h · Yoga: ${todaySummary.yogaMinutes}m`}
              </p>
            </button>
          )}

          {selectedMetrics.includes('hydration_ml') && (
            <button
              type="button"
              onClick={() => onNavigate('vital-health')}
              className="text-left rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 hover:border-cyan-500/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Hydration Log
                </span>
                <Droplets className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {vital.settings.hydrationUnit === 'glasses'
                    ? `${Math.round((todaySummary.hydrationMl / 250) * 10) / 10} gl`
                    : `${todaySummary.hydrationMl} ml`}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  / {hydrationPct}%
                </span>
              </div>
              <div className="mt-4 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-cyan-500 transition-all duration-300"
                  style={{ width: `${hydrationPct}%` }}
                />
              </div>
            </button>
          )}

          {selectedMetrics.includes('yoga_minutes') && (
            <button
              type="button"
              onClick={() => onNavigate('vital-studio')}
              className="text-left rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 hover:border-cyan-500/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Yoga &amp; Mindful Breathing
                </span>
                <Wind className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {todaySummary.yogaMinutes + todaySummary.breathingMinutes}m
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">today</span>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Yoga: {todaySummary.yogaMinutes}m · Breath: {todaySummary.breathingMinutes}m
              </p>
            </button>
          )}

          {selectedMetrics.includes('rest_days') && (
            <button
              type="button"
              onClick={() => onNavigate('vital-analytics')}
              className="text-left rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 hover:border-blue-500/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Consistency Streak
                </span>
                <HeartPulse className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {records.activeStreak}d
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">active + rest</span>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Includes logged recovery &amp; rest days
              </p>
            </button>
          )}
        </div>
      );
    }

    if (widgetId === 'weekly_chart') {
      return (
        <div
          key={widgetId}
          className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                7-Day Physical Activity &amp; Movement Output
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Combined recorded running, walking, yoga, and daily exercise minutes
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('vital-analytics')}
              className="min-h-[36px] px-3 rounded-lg bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 self-start sm:self-auto"
            >
              Wellness Analytics
              <ArrowUpRight className="w-3.5 h-3.5 text-cyan-500" />
            </button>
          </div>

          <div className="mt-6 grid grid-cols-7 gap-2 sm:gap-4 items-end h-44 pt-2">
            {weekSeries.map((day) => {
              const pct =
                day.activeMinutes > 0
                  ? Math.max(8, Math.round((day.activeMinutes / maxWeeklyMinutes) * 100))
                  : 4;
              const isToday = day.date === today;
              const label = new Date(`${day.date}T12:00:00`).toLocaleDateString('en-US', {
                weekday: 'short',
              });
              return (
                <div
                  key={day.date}
                  className="flex flex-col items-center h-full justify-end gap-2"
                >
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {day.activeMinutes}m
                  </span>
                  <div className="w-full max-w-[36px] flex-1 flex items-end bg-slate-100 dark:bg-[#0B111E] rounded-lg overflow-hidden p-0.5">
                    <div
                      className={`w-full rounded-md transition-all duration-300 ${
                        day.activeMinutes === 0
                          ? 'bg-slate-300/40 dark:bg-slate-700/40'
                          : isToday
                          ? 'bg-cyan-500'
                          : 'bg-blue-500/80'
                      }`}
                      style={{ height: `${pct}%` }}
                      title={`${day.date}: ${day.activeMinutes}m active, ${day.runKm} km run`}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-medium ${
                      isToday
                        ? 'text-cyan-600 dark:text-cyan-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (widgetId === 'quick_launch') {
      const modules: Array<{
        section: NavSection;
        title: string;
        subtitle: string;
        icon: React.FC<{ className?: string }>;
      }> = [
        {
          section: 'vital-run',
          title: 'Running & GPS Engine',
          subtitle: `${records.totalRuns} logged run(s) · Real GPS route trace`,
          icon: Footprints,
        },
        {
          section: 'vital-studio',
          title: 'Yoga, Breathing & Activity',
          subtitle: '7 yoga categories (HI/EN), breathing guide & 9 exercises',
          icon: Wind,
        },
        {
          section: 'vital-health',
          title: 'Sleep, Hydration & Journal',
          subtitle: 'Manual logs, rest days, mood & daily targets',
          icon: HeartPulse,
        },
      ];
      return (
        <div key={widgetId} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {modules.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.section}
                type="button"
                onClick={() => onNavigate(m.section)}
                className="text-left rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 hover:border-blue-500/50 transition-colors space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
                    <Icon className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-400" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {m.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-snug">
                    {m.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      );
    }

    if (widgetId === 'sleep_hydration') {
      const latestRun = vital.runs[0];
      const latestYoga = vital.yogaLogs[0];
      return (
        <div key={widgetId} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent Exercise &amp; Mind-Body History
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('vital-studio')}
                className="text-xs font-medium text-blue-600 dark:text-cyan-400 hover:underline"
              >
                Open Studios
              </button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
              <div className="py-3 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Latest Run</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {latestRun
                    ? `${latestRun.distanceKm.toFixed(2)} km · ${latestRun.date}`
                    : 'No runs logged yet'}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Latest Yoga Pose</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {latestYoga
                    ? `${latestYoga.poseName} (${latestYoga.durationMinutes}m)`
                    : 'No yoga sessions logged'}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Breathing Completed</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {todaySummary.breathingMinutes}m today · {vital.breathingLogs.length} total
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Personal Bests &amp; Recovery Readiness
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('vital-health')}
                className="text-xs font-medium text-blue-600 dark:text-cyan-400 hover:underline"
              >
                Log Sleep / Water
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] p-3.5">
                <span className="text-slate-500 dark:text-slate-400">Longest Run</span>
                <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {records.longestRunKm > 0 ? `${records.longestRunKm} km` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] p-3.5">
                <span className="text-slate-500 dark:text-slate-400">Mood Self-Rating</span>
                <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {todaySummary.moodAvg ? `${todaySummary.moodAvg} / 5` : '—'}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Wind-down target: <span className="font-mono">{vital.settings.windDownTimeHHMM}</span> · Hydration goal:{' '}
              <span className="font-mono">{vital.settings.dailyHydrationTargetMl} ml</span>
            </p>
          </div>
        </div>
      );
    }

    if (widgetId === 'upcoming_reminders') {
      const notif = vital.settings.notifications;
      const inQuiet = isWithinQuietHours(
        notif.quietHoursEnabled,
        notif.quietStartHHMM,
        notif.quietEndHHMM
      );
      const activeReminders = [
        notif.categories.hydration && {
          label: 'Hydration Sip Reminder',
          detail: `Every ${notif.reminderFrequencyMinutes}m while studying`,
          route: 'vital-health' as NavSection,
        },
        notif.categories.study_break && {
          label: 'Eye-Rest & Sitting Break',
          detail: `Screen rest every ${vital.settings.screenBreakMinutes}m · Posture reset ${vital.settings.sittingReminderMinutes}m`,
          route: 'vital-study-care' as NavSection,
        },
        notif.categories.bedtime && {
          label: 'Bedtime Wind-Down',
          detail: `Scheduled at ${vital.settings.windDownTimeHHMM}`,
          route: 'vital-health' as NavSection,
        },
      ].filter(Boolean) as Array<{ label: string; detail: string; route: NavSection }>;

      return (
        <div
          key={widgetId}
          className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-cyan-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Upcoming Wellness Reminders
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('vital-notifications')}
              className="text-xs font-medium text-blue-600 dark:text-cyan-400 hover:underline"
            >
              Manage Alerts &amp; Voice
            </button>
          </div>

          {!notif.enabled ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Wellness notifications are currently paused in your Notification Center.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {activeReminders.map((rem) => (
                <button
                  key={rem.label}
                  type="button"
                  onClick={() => onNavigate(rem.route)}
                  className="text-left rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 p-3.5 hover:border-cyan-500/40 transition-colors"
                >
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    {rem.label}
                  </p>
                  <p className="mt-1 text-slate-500 dark:text-slate-400">{rem.detail}</p>
                </button>
              ))}
              {activeReminders.length === 0 && (
                <p className="text-slate-500 dark:text-slate-400">
                  Enable reminder categories in Alerts &amp; Voice Hub.
                </p>
              )}
            </div>
          )}
          {inQuiet && notif.enabled && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Quiet Hours active ({notif.quietStartHHMM} – {notif.quietEndHHMM}): alerts suppressed until morning.
            </p>
          )}
        </div>
      );
    }

    if (widgetId === 'monthly_calendar') {
      const year = now.getFullYear();
      const monthIdx = now.getMonth();
      const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
      const monthName = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      const cells = Array.from({ length: daysInMonth }, (_, i) => {
        const dStr = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
        const sum = summarizeVitalDay(vital, dStr);
        return { dayNum: i + 1, dateStr: dStr, sum };
      });

      return (
        <div
          key={widgetId}
          className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-blue-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Monthly Wellness Calendar · {monthName}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('vital-analytics')}
              className="text-xs font-medium text-blue-600 dark:text-cyan-400 hover:underline"
            >
              Open Full Interactive Calendar
            </button>
          </div>
          <div className="grid grid-cols-7 sm:grid-cols-10 lg:grid-cols-16 gap-1.5 text-[11px]">
            {cells.map(({ dayNum, dateStr, sum }) => {
              const hasActivity = sum.activeMinutes > 0 || sum.sleepMinutes > 0 || sum.hydrationMl > 0;
              const isTodayCell = dateStr === today;
              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => onNavigate('vital-analytics')}
                  title={`${dateStr}: ${sum.activeMinutes}m active · ${sum.hydrationMl} ml water`}
                  className={`h-9 rounded-lg font-mono tabular-nums flex flex-col items-center justify-center border transition-colors ${
                    isTodayCell
                      ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 font-bold'
                      : sum.isRestDay
                      ? 'border-blue-500/35 bg-blue-500/10 text-blue-600 dark:text-blue-300'
                      : hasActivity
                      ? 'border-emerald-500/35 bg-emerald-500/12 text-slate-900 dark:text-slate-100'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B111E] text-slate-500'
                  }`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // daily_timeline
    return (
      <div
        key={widgetId}
        className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Today&apos;s Activity Timeline
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Recorded wellness, hydration, movement, and sleep entries for {today}
            </p>
          </div>
        </div>
        {timelineItems.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
            No wellness entries recorded today yet. Start a GPS run, log water intake, or complete a quick desk yoga break.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {timelineItems.map((item) => (
              <div
                key={item.id}
                className="py-3 flex items-center justify-between gap-4 text-xs"
              >
                <div className="min-w-0">
                  <div className="text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">{item.time}</span> ·{' '}
                    <span className="text-blue-600 dark:text-cyan-400 font-medium">
                      {item.category}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                    {item.title}
                  </p>
                </div>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                  {item.metric}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Section Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-200 dark:border-slate-800/80 pb-5">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Health Dashboard
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Daily movement, recovery, hydration, sleep &amp; study-health balance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCustomizeOpen(!customizeOpen)}
            className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
            Customize Dashboard
          </button>

          <button
            type="button"
            onClick={() => onNavigate('vital-run')}
            className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Footprints className="w-4 h-4" />
            Start Run
          </button>
        </div>
      </div>

      {/* Customizable Dashboard Panel */}
      {customizeOpen && (
        <div className="rounded-2xl bg-white dark:bg-[#101726] border border-blue-500/35 p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Customize Command Center Appearance &amp; Preferred Metrics
            </h2>
            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Done
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Select Overview Metric Cards
            </p>
            <div className="flex flex-wrap gap-2">
              {METRIC_OPTIONS.map((opt) => {
                const active = (vital.preferredMetrics || []).includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => togglePreferredMetric(opt.key)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-blue-600/15 border-blue-500 text-blue-600 dark:text-cyan-300'
                        : 'bg-slate-50 dark:bg-[#0B111E] border-slate-200 dark:border-slate-800 text-slate-500'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Reorder or Hide Sections
            </p>
            {vital.dashboardWidgets.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-[#0B111E] px-3.5 py-2.5 text-xs"
              >
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {w.label}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveWidget(w.id, 'up')}
                    className="p-1.5 rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 disabled:opacity-35"
                    aria-label="Move widget up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === vital.dashboardWidgets.length - 1}
                    onClick={() => moveWidget(w.id, 'down')}
                    className="p-1.5 rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 disabled:opacity-35"
                    aria-label="Move widget down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWidget(w.id)}
                    className={`min-h-[32px] px-2.5 rounded-lg border inline-flex items-center gap-1 font-medium ${
                      w.visible
                        ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-700 dark:text-cyan-300'
                        : 'bg-white dark:bg-[#101726] border-slate-200 dark:border-slate-800 text-slate-500'
                    }`}
                  >
                    {w.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    {w.visible ? 'Visible' : 'Hidden'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Render visible widgets in customized order */}
      {vital.dashboardWidgets.filter((w) => w.visible).map((w) => renderWidget(w.id))}
    </div>
  );
};
