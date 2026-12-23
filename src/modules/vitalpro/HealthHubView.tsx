import React, { useState } from 'react';
import {
  Activity,
  Apple,
  Award,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  Compass,
  Download,
  Droplets,
  Eye,
  Footprints,
  HeartPulse,
  LayoutGrid,
  Lock,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Wind,
} from 'lucide-react';
import {
  AppDatabaseState,
  BreathingLog,
  HealthSubSectionId,
  HydrationLog,
  NavSection,
  NutritionEntry,
  PhysicalActivityLog,
  RunSession,
  SleepLog,
  VitalDashboardWidget,
  VitalNotificationSettings,
  VitalPreferredMetricKey,
  VitalProSettings,
  WellnessJournalEntry,
  YogaLog,
} from '../../core/types';
import { VitalCommandCenterView } from './VitalCommandCenterView';
import { RunningEngineView } from './RunningEngineView';
import { YogaAndMovementStudioView } from './YogaAndMovementStudioView';
import { HealthTrackersView } from './HealthTrackersView';
import { PostureAndNutritionView } from './PostureAndNutritionView';
import { VitalAnalyticsView } from './VitalAnalyticsView';
import { NotificationsAndVoiceView } from './NotificationsAndVoiceView';
import {
  ALL_HEALTH_MODULE_IDS,
  HEALTH_MODULE_PRESETS,
  LOCKED_HEALTH_MODULE_IDS,
  getEnabledHealthModules,
  toggleHealthModule,
} from '../../core/moduleControls';

interface HealthHubViewProps {
  db: AppDatabaseState;
  activeSubSection: HealthSubSectionId;
  onSelectSubSection: (sub: HealthSubSectionId) => void;
  onNavigateMainApp: (section: NavSection) => void;
  onUpdateWidgets: (widgets: VitalDashboardWidget[]) => void;
  onUpdatePreferredMetrics: (metrics: VitalPreferredMetricKey[]) => void;
  onSaveRun: (run: RunSession) => void;
  onDeleteRun: (runId: string) => void;
  onSaveYogaLog: (log: YogaLog) => void;
  onDeleteYogaLog: (id: string) => void;
  onSaveBreathingLog: (log: BreathingLog) => void;
  onDeleteBreathingLog: (id: string) => void;
  onSaveActivityLog: (log: PhysicalActivityLog) => void;
  onDeleteActivityLog: (id: string) => void;
  onAddSleepLog: (log: SleepLog) => void;
  onUpdateSleepLog: (log: SleepLog) => void;
  onDeleteSleepLog: (id: string) => void;
  onAddHydrationLog: (log: HydrationLog) => void;
  onUpdateHydrationLog: (log: HydrationLog) => void;
  onDeleteHydrationLog: (id: string) => void;
  onAddNutritionLog: (entry: NutritionEntry) => void;
  onUpdateNutritionLog: (entry: NutritionEntry) => void;
  onDeleteNutritionLog: (id: string) => void;
  onAddJournalEntry: (entry: WellnessJournalEntry) => void;
  onUpdateJournalEntry: (entry: WellnessJournalEntry) => void;
  onDeleteJournalEntry: (id: string) => void;
  onUpdateVitalSettings: (settings: VitalProSettings) => void;
  onToggleMorningRoutineToday: (itemId: string, date: string) => void;
  onAddMorningRoutineItem: (title: string, durationMinutes: number) => void;
  onDeleteMorningRoutineItem: (itemId: string) => void;
  onUpdateNotifications: (settings: VitalNotificationSettings) => void;
  onClearVitalProData: () => void;
}

interface HealthDirectoryItem {
  id: HealthSubSectionId;
  label: string;
  group: 'Core' | 'Movement & Mind' | 'Daily Care' | 'Insights & Controls';
  description: string;
  icon: React.FC<{ className?: string }>;
}

const HEALTH_DIRECTORY: HealthDirectoryItem[] = [
  {
    id: 'dashboard',
    label: 'Health Dashboard',
    group: 'Core',
    description: 'Overview, daily metrics, reminders & calendar preview',
    icon: HeartPulse,
  },
  {
    id: 'run_walk',
    label: 'Running & Walking Tracker',
    group: 'Movement & Mind',
    description: 'Outdoor runs, brisk walks & manual pace logs',
    icon: Footprints,
  },
  {
    id: 'gps',
    label: 'GPS Activity Tracking',
    group: 'Movement & Mind',
    description: 'Foreground GPS route trace & live accuracy check',
    icon: Compass,
  },
  {
    id: 'yoga',
    label: 'Yoga Studio',
    group: 'Movement & Mind',
    description: '10 beginner-safe poses across 7 categories (HI/EN)',
    icon: Activity,
  },
  {
    id: 'activity',
    label: 'Physical Activity Center',
    group: 'Movement & Mind',
    description: '11 guided warm-ups, mobility, balance & strength routines',
    icon: Activity,
  },
  {
    id: 'breathing',
    label: 'Breathing & Relaxation',
    group: 'Movement & Mind',
    description: '1–10 min guided nasal pacing & mindfulness resets',
    icon: Wind,
  },
  {
    id: 'sleep',
    label: 'Sleep Intelligence',
    group: 'Daily Care',
    description: 'Schedule logs, 7d consistency, calendar & morning checklist',
    icon: Moon,
  },
  {
    id: 'hydration',
    label: 'Hydration Tracker',
    group: 'Daily Care',
    description: 'Water intake logs, customizable goal & 7d/30d charts',
    icon: Droplets,
  },
  {
    id: 'nutrition',
    label: 'Nutrition Journal',
    group: 'Daily Care',
    description: 'Balanced meal diary & student nutrition principles',
    icon: Apple,
  },
  {
    id: 'posture',
    label: 'Posture & Study Wellness',
    group: 'Daily Care',
    description: '20-20-20 eye care, break timer & desk mobility guides',
    icon: Eye,
  },
  {
    id: 'recovery',
    label: 'Recovery & Rest Center',
    group: 'Daily Care',
    description: 'Rest days, optional fatigue check-in & wellness notes',
    icon: HeartPulse,
  },
  {
    id: 'analytics',
    label: 'Health Analytics',
    group: 'Insights & Controls',
    description: 'Daily, weekly, monthly & custom line/bar trend reports',
    icon: BarChart3,
  },
  {
    id: 'calendar',
    label: 'Health Calendar',
    group: 'Insights & Controls',
    description: 'Monthly overview with date-level record edit & delete',
    icon: CalendarDays,
  },
  {
    id: 'achievements',
    label: 'Achievements',
    group: 'Insights & Controls',
    description: 'Positive student wellness milestones without rankings',
    icon: Award,
  },
  {
    id: 'settings',
    label: 'Health Settings & Privacy',
    group: 'Insights & Controls',
    description: 'Notifications, quiet hours, voice commands & data export',
    icon: Bell,
  },
];

export const HealthHubView: React.FC<HealthHubViewProps> = ({
  db,
  activeSubSection,
  onSelectSubSection,
  onNavigateMainApp,
  onUpdateWidgets,
  onUpdatePreferredMetrics,
  onSaveRun,
  onDeleteRun,
  onSaveYogaLog,
  onDeleteYogaLog,
  onSaveBreathingLog,
  onDeleteBreathingLog,
  onSaveActivityLog,
  onDeleteActivityLog,
  onAddSleepLog,
  onUpdateSleepLog,
  onDeleteSleepLog,
  onAddHydrationLog,
  onUpdateHydrationLog,
  onDeleteHydrationLog,
  onAddNutritionLog,
  onUpdateNutritionLog,
  onDeleteNutritionLog,
  onAddJournalEntry,
  onUpdateJournalEntry,
  onDeleteJournalEntry,
  onUpdateVitalSettings,
  onToggleMorningRoutineToday,
  onAddMorningRoutineItem,
  onDeleteMorningRoutineItem,
  onUpdateNotifications,
  onClearVitalProData,
}) => {
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [privacyMsg, setPrivacyMsg] = useState('');

  const enabledSet = getEnabledHealthModules(db.vitalPro.settings);
  const visibleDirectory = HEALTH_DIRECTORY.filter((item) =>
    enabledSet.has(item.id)
  );
  const handleToggleModule = (moduleId: HealthSubSectionId) => {
    const nextModules = toggleHealthModule(db.vitalPro.settings, moduleId);
    onUpdateVitalSettings({
      ...db.vitalPro.settings,
      enabledModules: nextModules,
    });
    if (
      activeSubSection === moduleId &&
      !nextModules.includes(moduleId)
    ) {
      onSelectSubSection('dashboard');
    }
  };
  const handleApplyHealthPreset = (modules: HealthSubSectionId[]) => {
    onUpdateVitalSettings({
      ...db.vitalPro.settings,
      enabledModules: modules,
    });
    if (!modules.includes(activeSubSection)) {
      onSelectSubSection('dashboard');
    }
  };

  const handleInternalNavigate = (section: NavSection) => {
    const map: Partial<Record<NavSection, HealthSubSectionId>> = {
      'vital-command': 'dashboard',
      'vital-run': 'run_walk',
      'vital-studio': 'yoga',
      'vital-study-care': 'posture',
      'vital-health': 'sleep',
      'vital-analytics': 'analytics',
      'vital-notifications': 'settings',
    };
    const internalTarget = map[section];
    if (internalTarget) {
      onSelectSubSection(internalTarget);
      setDirectoryOpen(false);
    } else {
      onNavigateMainApp(section);
    }
  };

  const handleExportVitalJson = () => {
    const blob = new Blob([JSON.stringify(db.vitalPro, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `learvexa-health-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportVitalCsv = () => {
    const rows: string[][] = [
      ['Category', 'Date', 'Summary', 'Duration/Value', 'Notes'],
      ...db.vitalPro.runs.map((r) => [
        r.activityMode === 'walking' ? 'Walking' : 'Running',
        r.date,
        `${r.distanceKm} km`,
        `${Math.round(r.durationSeconds / 60)} min`,
        r.notes || '',
      ]),
      ...db.vitalPro.yogaLogs.map((y) => [
        'Yoga',
        y.date,
        y.poseName,
        `${y.durationMinutes} min`,
        y.category,
      ]),
      ...db.vitalPro.sleepLogs.map((s) => [
        'Sleep',
        s.date,
        `${s.bedtimeHHMM}-${s.wakeTimeHHMM}`,
        `${s.durationMinutes} min`,
        `Rested ${s.qualityRating}/5`,
      ]),
      ...db.vitalPro.hydrationLogs.map((h) => [
        'Hydration',
        h.date,
        h.beverage,
        `${h.amountMl} ml`,
        h.timeHHMM,
      ]),
      ...(db.vitalPro.nutritionLogs || []).map((n) => [
        'Nutrition',
        n.date,
        `${n.mealType}: ${n.foodSummary}`,
        n.timeHHMM,
        n.notes || '',
      ]),
    ];
    const csv = rows
      .map((cols) =>
        cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `learvexa-health-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeItem =
    HEALTH_DIRECTORY.find((item) => item.id === activeSubSection) || HEALTH_DIRECTORY[0];

  return (
    <div className="space-y-6 pb-8">
      {/* Unified Health & Wellness Header */}
      <div className="space-y-4 border-b border-white/[0.08] pb-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <HeartPulse className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#F5F7F7]">
                Health &amp; Wellness
              </h1>
              <p className="text-xs text-cyan-400 font-medium mt-0.5">
                {activeItem.label}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCustomizeOpen((v) => !v);
                setDirectoryOpen(false);
              }}
              className={`h-10 px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                customizeOpen
                  ? 'bg-[#00D68F] border-[#00D68F] text-[#050607] font-semibold'
                  : 'bg-[#121719] border-white/[0.08] text-[#F5F7F7] hover:border-[#00D68F]/50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>
                {customizeOpen
                  ? 'Done'
                  : `Modules (${visibleDirectory.length}/${HEALTH_DIRECTORY.length})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDirectoryOpen((v) => !v);
                setCustomizeOpen(false);
              }}
              className={`h-10 px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                directoryOpen
                  ? 'bg-cyan-600 border-cyan-600 text-white'
                  : 'bg-[#121719] border-white/[0.08] text-[#F5F7F7] hover:border-cyan-500/50'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span>{directoryOpen ? 'Hide List' : 'All Modules'}</span>
            </button>
          </div>
        </div>

        {/* Quick Horizontal Sub-Section Strip (shows only user-selected modules) */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-2 border-t border-white/[0.06]"
          role="navigation"
          aria-label="Health Center internal sections"
        >
          {visibleDirectory.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeSubSection === item.id && !directoryOpen && !customizeOpen;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSubSection(item.id);
                  setDirectoryOpen(false);
                  setCustomizeOpen(false);
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white'
                    : 'bg-slate-50 dark:bg-[#101726] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Customize Health Modules Panel */}
      {customizeOpen && (
        <div className="rounded-2xl bg-[#121719] border border-[#00D68F]/35 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Choose the Health Tools You Actually Need
              </h2>
              <p className="text-xs text-[#929B9B] mt-0.5">
                Hide unused modules to keep Health simple and clutter-free. Saved logs are never deleted — re-enable anytime.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#00D68F] shrink-0">
              {visibleDirectory.length} of {ALL_HEALTH_MODULE_IDS.length} active
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {HEALTH_MODULE_PRESETS.map((preset) => {
              const isMatch =
                preset.modules.length === visibleDirectory.length &&
                preset.modules.every((id) => enabledSet.has(id));
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyHealthPreset(preset.modules)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors ${
                    isMatch
                      ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                      : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                  }`}
                >
                  <div className="text-xs font-semibold truncate">{preset.label}</div>
                  <div className="text-[11px] opacity-80 truncate">{preset.subtitle}</div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {HEALTH_DIRECTORY.map((item) => {
              const Icon = item.icon;
              const isLocked = LOCKED_HEALTH_MODULE_IDS.includes(item.id);
              const isEnabled = enabledSet.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isLocked}
                  onClick={() => handleToggleModule(item.id)}
                  className={`text-left rounded-xl p-3.5 border flex items-start gap-3 transition-colors ${
                    isEnabled
                      ? 'bg-[#00D68F]/10 border-[#00D68F]/45 text-[#F5F7F7]'
                      : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] opacity-75 hover:opacity-100'
                  } ${isLocked ? 'cursor-default' : ''}`}
                >
                  <div
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      isEnabled
                        ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                        : 'border-white/[0.2] bg-transparent'
                    }`}
                  >
                    {isLocked ? (
                      <Lock className="w-3 h-3" />
                    ) : isEnabled ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate inline-flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
                        {item.label}
                      </span>
                      {isLocked && (
                        <span className="text-[10px] text-[#929B9B] shrink-0">
                          Always on
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#929B9B] mt-0.5 leading-snug">
                      {item.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Expandable Active Module Directory Grid */}
      {directoryOpen && (
        <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              My Active Health Modules ({visibleDirectory.length} of {HEALTH_DIRECTORY.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                setDirectoryOpen(false);
                setCustomizeOpen(true);
              }}
              className="text-xs font-medium text-[#00D68F] hover:underline"
            >
              Add / Hide Modules
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {visibleDirectory.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = activeSubSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSubSection(item.id);
                    setDirectoryOpen(false);
                  }}
                  className={`text-left rounded-xl p-4 border transition-colors space-y-2 ${
                    isSelected
                      ? 'bg-cyan-500/10 border-cyan-500'
                      : 'bg-slate-50 dark:bg-[#0B111E] border-slate-200 dark:border-slate-800 hover:border-cyan-500/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Icon className="w-4 h-4 text-cyan-500" />
                    <span className="text-[11px] font-mono text-slate-400">
                      {String(idx + 1).padStart(2, '0')} · {item.group}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.label}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {item.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Internal Health Module */}
      {activeSubSection === 'dashboard' && (
        <VitalCommandCenterView
          db={db}
          onNavigate={handleInternalNavigate}
          onUpdateWidgets={onUpdateWidgets}
          onUpdatePreferredMetrics={onUpdatePreferredMetrics}
        />
      )}

      {(activeSubSection === 'run_walk' || activeSubSection === 'gps') && (
        <div className="space-y-4">
          {activeSubSection === 'gps' && (
            <div className="rounded-xl bg-white dark:bg-[#101726] border border-cyan-500/35 p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
              <Compass className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
              <p>
                <strong className="text-slate-900 dark:text-slate-100">
                  GPS Activity Tracking Mode:
                </strong>{' '}
                Tap <strong>Enable Location</strong> and <strong>Start GPS Tracking</strong> below to trace live coordinates, real-time Haversine distance, and pace in the foreground.
              </p>
            </div>
          )}
          <RunningEngineView db={db} onSaveRun={onSaveRun} onDeleteRun={onDeleteRun} />
        </div>
      )}

      {(activeSubSection === 'yoga' ||
        activeSubSection === 'activity' ||
        activeSubSection === 'breathing') && (
        <YogaAndMovementStudioView
          db={db}
          initialTab={
            activeSubSection === 'activity'
              ? 'activity'
              : activeSubSection === 'breathing'
              ? 'breathing'
              : 'yoga'
          }
          onSaveYogaLog={onSaveYogaLog}
          onSaveBreathingLog={onSaveBreathingLog}
          onSaveActivityLog={onSaveActivityLog}
        />
      )}

      {(activeSubSection === 'sleep' ||
        activeSubSection === 'hydration' ||
        activeSubSection === 'recovery') && (
        <HealthTrackersView
          db={db}
          initialTab={
            activeSubSection === 'hydration'
              ? 'hydration'
              : activeSubSection === 'recovery'
              ? 'journal'
              : 'sleep'
          }
          onAddSleepLog={onAddSleepLog}
          onDeleteSleepLog={onDeleteSleepLog}
          onAddHydrationLog={onAddHydrationLog}
          onUpdateHydrationLog={onUpdateHydrationLog}
          onDeleteHydrationLog={onDeleteHydrationLog}
          onAddJournalEntry={onAddJournalEntry}
          onDeleteJournalEntry={onDeleteJournalEntry}
          onUpdateVitalSettings={onUpdateVitalSettings}
          onToggleMorningRoutineToday={onToggleMorningRoutineToday}
          onAddMorningRoutineItem={onAddMorningRoutineItem}
          onDeleteMorningRoutineItem={onDeleteMorningRoutineItem}
          onNavigate={handleInternalNavigate}
        />
      )}

      {(activeSubSection === 'nutrition' || activeSubSection === 'posture') && (
        <PostureAndNutritionView
          db={db}
          initialTab={activeSubSection === 'nutrition' ? 'nutrition' : 'posture'}
          onSaveActivityLog={onSaveActivityLog}
          onAddNutritionLog={onAddNutritionLog}
          onUpdateNutritionLog={onUpdateNutritionLog}
          onDeleteNutritionLog={onDeleteNutritionLog}
          onUpdateVitalSettings={onUpdateVitalSettings}
        />
      )}

      {(activeSubSection === 'analytics' ||
        activeSubSection === 'calendar' ||
        activeSubSection === 'achievements') && (
        <VitalAnalyticsView
          db={db}
          initialTab={
            activeSubSection === 'calendar'
              ? 'calendar'
              : activeSubSection === 'achievements'
              ? 'achievements'
              : 'reports'
          }
          onDeleteRun={onDeleteRun}
          onDeleteYogaLog={onDeleteYogaLog}
          onDeleteBreathingLog={onDeleteBreathingLog}
          onDeleteActivityLog={onDeleteActivityLog}
          onUpdateSleepLog={onUpdateSleepLog}
          onDeleteSleepLog={onDeleteSleepLog}
          onUpdateHydrationLog={onUpdateHydrationLog}
          onDeleteHydrationLog={onDeleteHydrationLog}
          onUpdateNutritionLog={onUpdateNutritionLog}
          onDeleteNutritionLog={onDeleteNutritionLog}
          onUpdateJournalEntry={onUpdateJournalEntry}
          onDeleteJournalEntry={onDeleteJournalEntry}
        />
      )}

      {activeSubSection === 'settings' && (
        <div className="space-y-6">
          <NotificationsAndVoiceView
            db={db}
            onUpdateNotifications={onUpdateNotifications}
            onNavigate={handleInternalNavigate}
          />

          {/* Health Targets, Data Privacy & Export inside Health Settings & Privacy */}
          <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-cyan-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Health Targets, Privacy &amp; Data Export
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  Daily Activity Target (mins)
                </label>
                <input
                  type="number"
                  min={10}
                  max={240}
                  step={5}
                  value={db.vitalPro.settings.dailyActivityTargetMinutes}
                  onChange={(e) =>
                    onUpdateVitalSettings({
                      ...db.vitalPro.settings,
                      dailyActivityTargetMinutes: Math.max(10, Number(e.target.value)),
                    })
                  }
                  className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  Daily Hydration Target (ml)
                </label>
                <input
                  type="number"
                  min={1000}
                  max={6000}
                  step={250}
                  value={db.vitalPro.settings.dailyHydrationTargetMl}
                  onChange={(e) =>
                    onUpdateVitalSettings({
                      ...db.vitalPro.settings,
                      dailyHydrationTargetMl: Math.max(1000, Number(e.target.value)),
                    })
                  }
                  className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  Sleep Target (hours)
                </label>
                <input
                  type="number"
                  min={4}
                  max={12}
                  step={0.5}
                  value={db.vitalPro.settings.sleepGoalHours}
                  onChange={(e) =>
                    onUpdateVitalSettings({
                      ...db.vitalPro.settings,
                      sleepGoalHours: Math.max(4, Number(e.target.value)),
                    })
                  }
                  className="w-full min-h-[40px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-800/80">
              <button
                type="button"
                onClick={handleExportVitalJson}
                className="min-h-[40px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" /> Export Health Backup
              </button>
              <button
                type="button"
                onClick={handleExportVitalCsv}
                className="min-h-[40px] px-4 rounded-xl bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" /> Export Health CSV
              </button>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-100 dark:bg-[#0B111E] border border-red-500/35 text-xs font-medium text-red-500 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear Health Records Only
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearVitalProData();
                      setConfirmClear(false);
                      setPrivacyMsg('Health records cleared. Study modules & settings preserved.');
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold"
                  >
                    Confirm Clear Health Data
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[40px] px-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
            {privacyMsg && <p className="text-xs text-emerald-500">{privacyMsg}</p>}
          </div>
        </div>
      )}
    </div>
  );
};
