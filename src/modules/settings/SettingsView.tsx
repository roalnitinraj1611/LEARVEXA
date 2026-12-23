import React, { useEffect, useState } from 'react';
import {
  User,
  ShieldCheck,
  Download,
  Upload,
  Trash2,
  Code2,
  AlertCircle,
  Check,
  Lock,
  RotateCcw,
} from 'lucide-react';
import {
  AppDatabaseState,
  AttendanceSettings,
  DayOfWeek,
  Subject,
  ThemeMode,
  UserProfile,
  VitalProSettings,
} from '../../core/types';
import { ANDROID_CAPABILITIES, PERMISSION_ITEMS } from '../../core/nativeBridge';
import {
  isNativeCapacitor,
  openExactAlarmSettings,
  openFullScreenIntentSettings,
  openOverlayPermissionSettings,
  requestIgnoreBatteryOptimizations,
  requestNativeNotificationPermission,
  scheduleTestAlarmNotification,
} from '../../core/nativeNotifications';
import {
  checkBiometricAvailable,
  saveOrShareBlob,
} from '../../core/nativeAndroid';
import { ANDROID_BLUEPRINT_FILES } from '../../core/androidBlueprint';
import { clearAllPdfBlobs } from '../../core/storage';
import { AboutUserGuideSection } from './AboutUserGuideSection';
import { PWAInstallButton } from '../../components/PWAControls';
import {
  ALL_HEALTH_MODULE_IDS,
  ALL_MAIN_MODULE_META,
  HEALTH_MODULE_PRESETS,
  LOCKED_HEALTH_MODULE_IDS,
  MAIN_MODULE_PRESETS,
  getEnabledHealthModules,
  getEnabledMainModules,
  toggleHealthModule,
  toggleMainModule,
} from '../../core/moduleControls';

const HEALTH_MODULE_LABELS: Array<{
  id: (typeof ALL_HEALTH_MODULE_IDS)[number];
  label: string;
}> = [
  { id: 'dashboard', label: 'Health Dashboard' },
  { id: 'run_walk', label: 'Running & Walking' },
  { id: 'gps', label: 'GPS Tracking' },
  { id: 'yoga', label: 'Yoga Studio' },
  { id: 'activity', label: 'Physical Activity' },
  { id: 'breathing', label: 'Breathing & Calm' },
  { id: 'sleep', label: 'Sleep Intelligence' },
  { id: 'hydration', label: 'Hydration Tracker' },
  { id: 'nutrition', label: 'Nutrition Journal' },
  { id: 'posture', label: 'Posture & Eye Care' },
  { id: 'recovery', label: 'Recovery & Rest' },
  { id: 'analytics', label: 'Health Analytics' },
  { id: 'calendar', label: 'Health Calendar' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'settings', label: 'Health Settings' },
];

const LAST_BACKUP_KEY = 'vyroniq_last_backup_iso';

interface SettingsViewProps {
  db: AppDatabaseState;
  onUpdateProfile: (profile: UserProfile) => void;
  onUpdatePreferences: (prefs: AppDatabaseState['preferences']) => void;
  onUpdateAttendanceSettings: (settings: AttendanceSettings) => void;
  onUpdateThemeMode: (mode: ThemeMode) => void;
  onUpdateVitalSettings: (settings: VitalProSettings) => void;
  onAddSubject?: (subject: Subject) => void;
  onDeleteSubject?: (subjectId: string) => void;
  onImportDatabase: (nextState: AppDatabaseState) => void;
  onClearSampleData: () => void;
  onClearVitalProData: () => void;
  onResetSettingsOnly: () => void;
  onResetAllData: () => void;
}

const WEEK_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const SettingsView: React.FC<SettingsViewProps> = ({
  db,
  onUpdateProfile,
  onUpdatePreferences,
  onUpdateAttendanceSettings,
  onUpdateThemeMode,
  onUpdateVitalSettings,
  onAddSubject,
  onDeleteSubject,
  onImportDatabase,
  onClearSampleData,
  onClearVitalProData,
  onResetSettingsOnly,
  onResetAllData,
}) => {
  const [activeTab, setActiveTab] = useState<
    'general' | 'permissions' | 'backup' | 'guide' | 'android'
  >('general');
  const [profileForm, setProfileForm] = useState<UserProfile>(db.profile);
  const [saveMessage, setSaveMessage] = useState('');
  const [permStates, setPermStates] = useState<Record<string, string>>({});
  const [selectedBlueprintIdx, setSelectedBlueprintIdx] = useState(0);
  const [restoreMsg, setRestoreMsg] = useState('');
  const [lastBackupIso, setLastBackupIso] = useState<string>(() => {
    try {
      return localStorage.getItem(LAST_BACKUP_KEY) || '';
    } catch {
      return '';
    }
  });
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmResetSettings, setConfirmResetSettings] = useState(false);
  const [confirmClearVital, setConfirmClearVital] = useState(false);

  useEffect(() => {
    setProfileForm(db.profile);
  }, [db.profile]);

  useEffect(() => {
    async function checkAllPerms() {
      const results: Record<string, string> = {};
      for (const p of PERMISSION_ITEMS) {
        results[p.id] = await p.browserCheck();
      }
      setPermStates(results);
    }
    checkAllPerms();
  }, [activeTab]);

  const handleRequestBrowserPermission = async (id: string) => {
    if (id === 'notifications') {
      if (isNativeCapacitor()) {
        const res = await requestNativeNotificationPermission();
        setPermStates((prev) => ({
          ...prev,
          notifications: res === 'default' ? 'prompt' : res,
        }));
      } else if (typeof Notification !== 'undefined') {
        const res = await Notification.requestPermission();
        setPermStates((prev) => ({ ...prev, notifications: res }));
      }
    } else if (id === 'camera' && navigator.mediaDevices) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true });
        s.getTracks().forEach((t) => t.stop());
        setPermStates((prev) => ({ ...prev, camera: 'granted' }));
      } catch {
        setPermStates((prev) => ({ ...prev, camera: 'denied' }));
      }
    } else if (id === 'geolocation' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        () => setPermStates((prev) => ({ ...prev, geolocation: 'granted' })),
        () => setPermStates((prev) => ({ ...prev, geolocation: 'denied' }))
      );
    } else if (id === 'microphone' && navigator.mediaDevices) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        s.getTracks().forEach((t) => t.stop());
        setPermStates((prev) => ({ ...prev, microphone: 'granted' }));
      } catch {
        setPermStates((prev) => ({ ...prev, microphone: 'denied' }));
      }
    }
  };

  const handleExportJson = () => {
    const nowIso = new Date().toISOString();
    const payload = JSON.stringify(db, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    void saveOrShareBlob(blob, `learvexa-backup-${nowIso.slice(0, 10)}.json`, {
      title: 'LEARVEXA Full Backup (JSON)',
      share: true,
    });
    try {
      localStorage.setItem(LAST_BACKUP_KEY, nowIso);
    } catch {
      // Ignore storage write error
    }
    setLastBackupIso(nowIso);
  };

  const handleExportVitalJson = () => {
    const payload = JSON.stringify(db.vitalPro, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    void saveOrShareBlob(
      blob,
      `learvexa-health-report-${new Date().toISOString().slice(0, 10)}.json`,
      { title: 'LEARVEXA Health Report (JSON)', share: true }
    );
  };

  const handleExportVitalCsv = () => {
    const rows: string[][] = [
      ['Category', 'Date', 'Title/Summary', 'Value/Duration', 'Notes'],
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
      ...db.vitalPro.breathingLogs.map((b) => [
        'Breathing',
        b.date,
        b.title,
        `${Math.round(b.durationSeconds / 60)} min`,
        `${b.cyclesCompleted} cycles`,
      ]),
      ...db.vitalPro.activityLogs.map((a) => [
        'Activity',
        a.date,
        a.title,
        `${a.durationMinutes} min`,
        a.notes || '',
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
        cols.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    void saveOrShareBlob(
      blob,
      `learvexa-health-report-${new Date().toISOString().slice(0, 10)}.csv`,
      { title: 'LEARVEXA Health Report (CSV)', share: true }
    );
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result as string) as AppDatabaseState;
        if (!parsed.profile || !Array.isArray(parsed.subjects)) {
          setRestoreMsg('Invalid backup file. Choose a valid LEARVEXA backup.');
          return;
        }
        onImportDatabase(parsed);
        setRestoreMsg('Backup restored locally.');
      } catch {
        setRestoreMsg('Failed to parse JSON backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const selectedFile = ANDROID_BLUEPRINT_FILES[selectedBlueprintIdx];

  return (
    <div className="space-y-6 pb-8">
      <div className="border-b border-white/[0.08] pb-5">
        <h1 className="text-2xl font-semibold text-[#F5F7F7]">
          Settings & Device Management
        </h1>
        <p className="mt-1 text-sm text-[#929B9B]">
          Profile, focus/alarm preferences, permission explanations, local backups, and Android Kotlin architecture.
        </p>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-nowrap sm:flex-wrap gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'general', label: 'Profile & Preferences' },
            { id: 'permissions', label: 'Permissions & Compatibility' },
            { id: 'backup', label: 'Backup, Privacy & Recovery' },
            { id: 'guide', label: 'About & User Guide' },
            { id: 'android', label: 'Kotlin / Compose Blueprint' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 active:scale-95 ${
              activeTab === tab.id
                ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* User Profile */}
          <div className="lg:col-span-7 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <User className="w-5 h-5 text-[#00D68F]" />
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Student Profile & Exam Goal
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#929B9B] mb-1.5">Full Name</label>
                <input
                  type="text"
                  value={profileForm.fullName}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, fullName: e.target.value })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#929B9B] mb-1.5">Target Exam</label>
                <input
                  type="text"
                  value={profileForm.examGoal}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, examGoal: e.target.value })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#929B9B] mb-1.5">Exam Date</label>
                <input
                  type="date"
                  value={profileForm.examDate}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, examDate: e.target.value })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm font-mono text-[#F5F7F7]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#929B9B] mb-1.5">
                  Daily Target (minutes)
                </label>
                <input
                  type="number"
                  min={30}
                  max={960}
                  step={15}
                  value={profileForm.dailyStudyTargetMinutes}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      dailyStudyTargetMinutes: Number(e.target.value),
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm font-mono text-[#F5F7F7]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-[#00D68F]">{saveMessage}</span>
              <button
                type="button"
                onClick={() => {
                  onUpdateProfile(profileForm);
                  setSaveMessage('Profile saved locally.');
                  setTimeout(() => setSaveMessage(''), 2500);
                }}
                className="min-h-[42px] px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
              >
                Save Profile
              </button>
            </div>

            {onAddSubject && (
              <div className="pt-4 border-t border-white/[0.06] space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#F5F7F7]">
                    My Study Subjects / Categories
                  </h3>
                  <p className="text-xs text-[#929B9B]">
                    Add only the subjects or topics you study. Leave empty to use General Study.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newSubjectName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    placeholder="Add subject (e.g., Polity, Physics, Coding)"
                    className="flex-1 min-w-[180px] min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-xs text-[#F5F7F7]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newSubjectName.trim();
                      if (!clean) return;
                      onAddSubject({
                        id: `sub_${Date.now()}`,
                        name: clean,
                        code: clean.slice(0, 4).toUpperCase(),
                        accentColor: '#00D68F',
                        weeklyTargetHours: 8,
                      });
                      setNewSubjectName('');
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-[#00D68F]/40 text-xs font-semibold text-[#00D68F]"
                  >
                    + Add Subject
                  </button>
                </div>
                {/* Default Subject Selector */}
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F5F7F7]">
                      Default Subject
                    </div>
                    <div className="text-[11px] text-[#929B9B]">
                      Auto-selected when starting Focus Lock or adding Timetable classes.
                    </div>
                  </div>
                  <select
                    value={
                      db.preferences.defaultSubjectId === 'general'
                        ? 'general'
                        : db.preferences.defaultSubjectId &&
                          db.subjects.some((s) => s.id === db.preferences.defaultSubjectId)
                        ? db.preferences.defaultSubjectId
                        : db.subjects[0]?.id || 'general'
                    }
                    onChange={(e) => {
                      const nextId = e.target.value;
                      onUpdatePreferences({
                        ...db.preferences,
                        defaultSubjectId: nextId,
                      });
                      const label =
                        nextId === 'general'
                          ? 'General Study'
                          : db.subjects.find((s) => s.id === nextId)?.name || 'General Study';
                      setSaveMessage(`Default subject set to ${label}.`);
                      setTimeout(() => setSaveMessage(''), 2500);
                    }}
                    aria-label="Default subject"
                    className="min-h-[38px] min-w-[160px] rounded-xl bg-[#121719] border border-white/[0.1] px-3 text-xs font-medium text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
                  >
                    <option value="general">General Study</option>
                    {db.subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>

                {db.subjects.length === 0 ? (
                  <p className="text-[11px] text-[#929B9B]">
                    No custom subjects yet — General Study is active across Focus Lock, PDFs, and Timetable.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {db.subjects.map((sub) => {
                      const isDefault =
                        db.preferences.defaultSubjectId === sub.id ||
                        (!db.preferences.defaultSubjectId && db.subjects[0]?.id === sub.id);
                      return (
                        <div
                          key={sub.id}
                          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                            isDefault
                              ? 'bg-[#00D68F]/12 border-[#00D68F]/45 text-[#F5F7F7]'
                              : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onUpdatePreferences({
                                ...db.preferences,
                                defaultSubjectId: sub.id,
                              });
                              setSaveMessage(`Default subject set to ${sub.name}.`);
                              setTimeout(() => setSaveMessage(''), 2500);
                            }}
                            className="inline-flex items-center gap-1.5 hover:text-[#00D68F] transition-colors"
                            title={isDefault ? 'Default subject' : `Set ${sub.name} as default`}
                          >
                            <span>{sub.name}</span>
                            {isDefault && (
                              <span className="text-[10px] font-semibold text-[#00D68F]">
                                Default
                              </span>
                            )}
                          </button>
                          {onDeleteSubject && (
                            <button
                              type="button"
                              onClick={() => onDeleteSubject(sub.id)}
                              className="text-[#929B9B] hover:text-rose-400"
                              aria-label={`Remove ${sub.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Preferences */}
          <div className="lg:col-span-5 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#F5F7F7]">
              Focus, Alarm & Display Preferences
            </h2>
            <div className="space-y-3 text-sm">
              <div className="p-3 rounded-xl bg-[#0D1012] space-y-2.5">
                <label className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium text-[#F5F7F7]">
                      Notifications &amp; Live Alerts
                    </div>
                    <div className="text-xs text-[#929B9B]">
                      Timetable classes, exam countdowns, hydration breaks &amp; attendance streak alerts.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={db.preferences.notificationsEnabled}
                    onChange={(e) =>
                      onUpdatePreferences({
                        ...db.preferences,
                        notificationsEnabled: e.target.checked,
                      })
                    }
                    className="mt-1 accent-[#00D68F]"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-xs">
                  <span className="text-[#929B9B]">
                    OS Push Permission:{' '}
                    <strong
                      className={
                        permStates.notifications === 'granted'
                          ? 'text-[#00D68F]'
                          : permStates.notifications === 'denied'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                      }
                    >
                      {permStates.notifications === 'granted'
                        ? 'Allowed'
                        : permStates.notifications === 'denied'
                          ? 'Blocked'
                          : permStates.notifications === 'unsupported'
                            ? 'In-App Only'
                            : 'Not Granted'}
                    </strong>
                  </span>
                  {permStates.notifications !== 'granted' &&
                    permStates.notifications !== 'unsupported' && (
                      <button
                        type="button"
                        onClick={() => void handleRequestBrowserPermission('notifications')}
                        className="min-h-[30px] px-3 rounded-lg bg-[#00D68F]/15 border border-[#00D68F]/40 text-[#00D68F] text-[11px] font-semibold"
                      >
                        Enable Browser Alerts
                      </button>
                    )}
                </div>
              </div>

              <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                <div>
                  <div className="font-medium text-[#F5F7F7]">
                    Allow Pause in Normal Focus Mode
                  </div>
                  <div className="text-xs text-[#929B9B]">
                    Strict & Kiosk modes never allow pausing.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={db.preferences.focusAllowPauseInNormal}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...db.preferences,
                      focusAllowPauseInNormal: e.target.checked,
                    })
                  }
                  className="mt-1 accent-[#00D68F]"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                <div>
                  <div className="font-medium text-[#F5F7F7]">
                    Launch Focus in Browser Fullscreen
                  </div>
                  <div className="text-xs text-[#929B9B]">
                    Requests fullscreen when entering distraction-free study.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={db.preferences.focusFullscreenPreferred}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...db.preferences,
                      focusFullscreenPreferred: e.target.checked,
                    })
                  }
                  className="mt-1 accent-[#00D68F]"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                <div>
                  <div className="font-medium text-[#F5F7F7]">
                    Pure Distraction-Less Mode
                  </div>
                  <div className="text-xs text-[#929B9B]">
                    Hides home widgets, suppresses popup toasts, and keeps only core study controls visible.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={db.preferences.distractionLessMode !== false}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...db.preferences,
                      distractionLessMode: e.target.checked,
                    })
                  }
                  className="mt-1 accent-[#00D68F]"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                <div>
                  <div className="font-medium text-[#F5F7F7]">
                    Auto-Lock Scheduled Timetable Blocks
                  </div>
                  <div className="text-xs text-[#929B9B]">
                    Automatically seals the app into Focus Lock when Timetable slots marked Auto-Lock begin.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={db.preferences.focusAutoLockTimetable !== false}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...db.preferences,
                      focusAutoLockTimetable: e.target.checked,
                    })
                  }
                  className="mt-1 accent-[#00D68F]"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                <div>
                  <div className="font-medium text-[#F5F7F7]">
                    Auto-Pause &amp; Resume on App Switch
                  </div>
                  <div className="text-xs text-[#929B9B]">
                    In Strict/Kiosk mode, pauses timer if you switch apps and resumes honestly when you return.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={db.preferences.focusAutoPauseOnSwitch !== false}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...db.preferences,
                      focusAutoPauseOnSwitch: e.target.checked,
                    })
                  }
                  className="mt-1 accent-[#00D68F]"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                <div>
                  <div className="font-medium text-[#F5F7F7]">
                    Focus Completion Ring
                  </div>
                  <div className="text-xs text-[#929B9B]">
                    Rings gently with a Stop button when the Focus Lock timer reaches 00:00.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={db.preferences.focusCompletionSound !== false}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...db.preferences,
                      focusCompletionSound: e.target.checked,
                    })
                  }
                  className="mt-1 accent-[#00D68F]"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                <div>
                  <div className="font-medium text-[#F5F7F7]">
                    Focus Completion Notification
                  </div>
                  <div className="text-xs text-[#929B9B]">
                    Shows a browser/PWA notification when your study timer finishes.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={db.preferences.focusCompletionNotification !== false}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...db.preferences,
                      focusCompletionNotification: e.target.checked,
                    })
                  }
                  className="mt-1 accent-[#00D68F]"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                <div>
                  <div className="font-medium text-[#F5F7F7]">
                    Focus Completion Vibration
                  </div>
                  <div className="text-xs text-[#929B9B]">
                    Vibrates on supported mobile devices when the Focus Lock timer ends.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={db.preferences.focusCompletionVibration !== false}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...db.preferences,
                      focusCompletionVibration: e.target.checked,
                    })
                  }
                  className="mt-1 accent-[#00D68F]"
                />
              </label>

              {/* Personal Focus Lock & Study Defaults */}
              <div className="p-3.5 rounded-xl bg-[#0D1012] border border-white/[0.06] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-[#F5F7F7]">
                      Focus Lock &amp; Study Defaults
                    </div>
                    <div className="text-xs text-[#929B9B]">
                      Customize defaults to match your own study mindset.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePreferences({
                        ...db.preferences,
                        focusDefaultMode: 'Strict',
                        focusDefaultDurationMinutes: 60,
                        focusMaxEmergencyBreaks: 2,
                        focusAutoPauseOnSwitch: true,
                        dailyStudyGoalHours: 8,
                      })
                    }
                    className="min-h-[30px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.08] text-[11px] text-[#929B9B] hover:text-[#F5F7F7] shrink-0"
                  >
                    Reset
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#929B9B] mb-1">
                      Default Lock Mode
                    </label>
                    <select
                      value={db.preferences.focusDefaultMode ?? 'Strict'}
                      onChange={(e) =>
                        onUpdatePreferences({
                          ...db.preferences,
                          focusDefaultMode: e.target.value as
                            | 'Strict'
                            | 'DedicatedKiosk'
                            | 'Normal',
                        })
                      }
                      className="w-full min-h-[40px] rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                    >
                      <option value="Strict">Strict App Lock</option>
                      <option value="DedicatedKiosk">Kiosk Deep Lock</option>
                      <option value="Normal">Flexible Normal</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#929B9B] mb-1">
                      Default Session Duration
                    </label>
                    <select
                      value={db.preferences.focusDefaultDurationMinutes ?? 60}
                      onChange={(e) =>
                        onUpdatePreferences({
                          ...db.preferences,
                          focusDefaultDurationMinutes: Number(e.target.value),
                        })
                      }
                      className="w-full min-h-[40px] rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                    >
                      {[25, 45, 60, 90, 120].map((m) => (
                        <option key={m} value={m}>
                          {m} minutes
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#929B9B] mb-1">
                      Max Emergency Breaks / Session
                    </label>
                    <select
                      value={db.preferences.focusMaxEmergencyBreaks ?? 2}
                      onChange={(e) =>
                        onUpdatePreferences({
                          ...db.preferences,
                          focusMaxEmergencyBreaks: Number(e.target.value),
                        })
                      }
                      className="w-full min-h-[40px] rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                    >
                      {[0, 1, 2, 3, 5].map((cnt) => (
                        <option key={cnt} value={cnt}>
                          {cnt === 0 ? '0 (No breaks)' : `${cnt} ${cnt === 1 ? 'break' : 'breaks'}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#929B9B] mb-1">
                      Daily Study Goal (hours)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={16}
                      step={0.5}
                      value={db.preferences.dailyStudyGoalHours ?? 8}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(16, Number(e.target.value) || 8));
                        onUpdatePreferences({
                          ...db.preferences,
                          dailyStudyGoalHours: val,
                        });
                      }}
                      className="w-full min-h-[40px] rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0D1012] border border-white/[0.06] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <div className="font-medium text-[#F5F7F7]">
                      Global App Theme
                    </div>
                    <div className="text-xs text-[#929B9B]">
                      Applies instantly across all LEARVEXA modules, Health, and dialogs.
                    </div>
                  </div>
                  <div className="inline-flex flex-wrap gap-1.5">
                    {(['dark', 'light', 'system'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdateThemeMode(mode)}
                        className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border transition-colors ${
                          db.vitalPro.themeMode === mode
                            ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                            : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                        }`}
                      >
                        {mode === 'dark'
                          ? 'Dark'
                          : mode === 'light'
                          ? 'Light'
                          : 'System Auto'}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 pt-2 border-t border-white/[0.06] text-xs text-[#929B9B]">
                  <span>Show &ldquo;Your All-in-One Student Solution.&rdquo; tagline in header</span>
                  <input
                    type="checkbox"
                    checked={db.preferences.showBrandTagline !== false}
                    onChange={(e) =>
                      onUpdatePreferences({
                        ...db.preferences,
                        showBrandTagline: e.target.checked,
                      })
                    }
                    className="accent-[#00D68F]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 text-xs text-[#929B9B]">
                  <span>Keep screen awake while Focus Lock or PDF Reader is open</span>
                  <input
                    type="checkbox"
                    checked={db.preferences.keepScreenOnDuringFocus !== false}
                    onChange={(e) =>
                      onUpdatePreferences({
                        ...db.preferences,
                        keepScreenOnDuringFocus: e.target.checked,
                      })
                    }
                    className="accent-[#00D68F]"
                  />
                </label>

                {isNativeCapacitor() && (
                  <label className="flex items-center justify-between gap-3 text-xs text-[#929B9B]">
                    <span>Require Fingerprint / Face unlock when opening app</span>
                    <input
                      type="checkbox"
                      checked={Boolean(db.preferences.biometricLockEnabled)}
                      onChange={async (e) => {
                        const wantsOn = e.target.checked;
                        if (wantsOn) {
                          const available = await checkBiometricAvailable();
                          if (!available) return;
                        }
                        onUpdatePreferences({
                          ...db.preferences,
                          biometricLockEnabled: wantsOn,
                        });
                      }}
                      className="accent-[#00D68F]"
                    />
                  </label>
                )}

                <label className="flex items-center justify-between gap-3 text-xs text-[#929B9B]">
                  <span>Optional Breathing &amp; Calm / Eye-Rest prompt after Focus Lock</span>
                  <input
                    type="checkbox"
                    checked={db.vitalPro.settings.focusEyeRestPromptEnabled}
                    onChange={(e) =>
                      onUpdateVitalSettings({
                        ...db.vitalPro.settings,
                        focusEyeRestPromptEnabled: e.target.checked,
                      })
                    }
                    className="accent-[#00D68F]"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 text-xs text-[#929B9B]">
                  <span>Morning alarm wellness &amp; hydration hook</span>
                  <input
                    type="checkbox"
                    checked={db.vitalPro.settings.alarmWellnessHookEnabled}
                    onChange={(e) =>
                      onUpdateVitalSettings({
                        ...db.vitalPro.settings,
                        alarmWellnessHookEnabled: e.target.checked,
                      })
                    }
                    className="accent-[#00D68F]"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Library Duration Categories & Holidays */}
          <div className="lg:col-span-12 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#F5F7F7]">
                  Library Attendance Rules, Custom Names &amp; Holidays
                </h2>
                <p className="text-xs text-[#929B9B] mt-0.5">
                  Attendance always marks PRESENT immediately on click. Customize hour limits and category names to fit your personal routine.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateAttendanceSettings({
                    ...db.attendanceSettings,
                    halfDayMinMinutes: 300,
                    fullDayMinMinutes: 480,
                    durationHalfDayMinMinutes: 300,
                    durationFullDayMinMinutes: 480,
                    timePassLabel: 'Time Pass',
                    halfDayLabel: 'Half Day',
                    fullDayLabel: 'Full Day',
                  })
                }
                className="min-h-[34px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7] self-start shrink-0"
              >
                Reset to Default (5h / 8h)
              </button>
            </div>

            {/* One-tap Routine Presets */}
            <div className="space-y-2">
              <span className="block text-[11px] font-medium text-[#929B9B]">
                Quick Hour Presets (choose what suits your routine)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: 'Working / Light', halfHrs: 2, fullHrs: 4 },
                  { label: 'Regular Student', halfHrs: 4, fullHrs: 6 },
                  { label: 'Serious Aspirant', halfHrs: 5, fullHrs: 8 },
                  { label: 'Hardcore Exam', halfHrs: 6, fullHrs: 10 },
                ].map((preset) => {
                  const curHalf =
                    (db.attendanceSettings.durationHalfDayMinMinutes ?? 300) / 60;
                  const curFull =
                    (db.attendanceSettings.durationFullDayMinMinutes ?? 480) / 60;
                  const active =
                    curHalf === preset.halfHrs && curFull === preset.fullHrs;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        onUpdateAttendanceSettings({
                          ...db.attendanceSettings,
                          halfDayMinMinutes: preset.halfHrs * 60,
                          fullDayMinMinutes: preset.fullHrs * 60,
                          durationHalfDayMinMinutes: preset.halfHrs * 60,
                          durationFullDayMinMinutes: preset.fullHrs * 60,
                        })
                      }
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors ${
                        active
                          ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">
                        {preset.label}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums opacity-85">
                        {preset.halfHrs}h Half · {preset.fullHrs}h Full
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-[#929B9B] mb-1.5">
                  {db.attendanceSettings.halfDayLabel?.trim() || 'Half Day'} Minimum (hours)
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={12}
                  step={0.5}
                  value={(db.attendanceSettings.durationHalfDayMinMinutes ?? 300) / 60}
                  onChange={(e) => {
                    const hrs = Math.max(0.5, Number(e.target.value));
                    const halfMins = Math.round(hrs * 60);
                    const nextFull = Math.max(
                      halfMins + 30,
                      db.attendanceSettings.durationFullDayMinMinutes ?? 480
                    );
                    onUpdateAttendanceSettings({
                      ...db.attendanceSettings,
                      halfDayMinMinutes: halfMins,
                      fullDayMinMinutes: nextFull,
                      durationHalfDayMinMinutes: halfMins,
                      durationFullDayMinMinutes: nextFull,
                    });
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm font-mono text-[#F5F7F7]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#929B9B] mb-1.5">
                  {db.attendanceSettings.fullDayLabel?.trim() || 'Full Day'} Minimum (hours)
                </label>
                <input
                  type="number"
                  min={1}
                  max={16}
                  step={0.5}
                  value={(db.attendanceSettings.durationFullDayMinMinutes ?? 480) / 60}
                  onChange={(e) => {
                    const hrs = Math.max(1, Number(e.target.value));
                    const fullMins = Math.max(
                      (db.attendanceSettings.durationHalfDayMinMinutes ?? 300) + 30,
                      Math.round(hrs * 60)
                    );
                    onUpdateAttendanceSettings({
                      ...db.attendanceSettings,
                      fullDayMinMinutes: fullMins,
                      durationFullDayMinMinutes: fullMins,
                    });
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm font-mono text-[#F5F7F7]"
                />
              </div>

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0D1012] self-end">
                <div>
                  <div className="text-xs font-medium text-[#F5F7F7]">
                    Streak Break Alerts
                  </div>
                  <div className="text-[11px] text-[#929B9B]">
                    Notify if attendance missed
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={db.attendanceSettings.streakBreakAlertsEnabled}
                  onChange={(e) =>
                    onUpdateAttendanceSettings({
                      ...db.attendanceSettings,
                      streakBreakAlertsEnabled: e.target.checked,
                    })
                  }
                  className="accent-[#00D68F]"
                />
              </label>
            </div>

            {/* Custom Category Name Inputs */}
            <div className="space-y-2 pt-2 border-t border-white/[0.06]">
              <span className="block text-[11px] font-medium text-[#929B9B]">
                Custom Category Names (rename freely — updates Attendance, Calendar &amp; Analytics)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-cyan-400 mb-1">
                    0–{(db.attendanceSettings.durationHalfDayMinMinutes ?? 300) / 60}h Name
                  </label>
                  <input
                    type="text"
                    maxLength={22}
                    value={db.attendanceSettings.timePassLabel ?? 'Time Pass'}
                    onChange={(e) =>
                      onUpdateAttendanceSettings({
                        ...db.attendanceSettings,
                        timePassLabel: e.target.value,
                      })
                    }
                    placeholder="e.g., Short Study / Time Pass"
                    className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7] placeholder:text-[#929B9B]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-amber-400 mb-1">
                    {(db.attendanceSettings.durationHalfDayMinMinutes ?? 300) / 60}–
                    {(db.attendanceSettings.durationFullDayMinMinutes ?? 480) / 60}h Name
                  </label>
                  <input
                    type="text"
                    maxLength={22}
                    value={db.attendanceSettings.halfDayLabel ?? 'Half Day'}
                    onChange={(e) =>
                      onUpdateAttendanceSettings({
                        ...db.attendanceSettings,
                        halfDayLabel: e.target.value,
                      })
                    }
                    placeholder="e.g., Half Day / Good Focus"
                    className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7] placeholder:text-[#929B9B]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#00D68F] mb-1">
                    {(db.attendanceSettings.durationFullDayMinMinutes ?? 480) / 60}h+ Name
                  </label>
                  <input
                    type="text"
                    maxLength={22}
                    value={db.attendanceSettings.fullDayLabel ?? 'Full Day'}
                    onChange={(e) =>
                      onUpdateAttendanceSettings({
                        ...db.attendanceSettings,
                        fullDayLabel: e.target.value,
                      })
                    }
                    placeholder="e.g., Full Day / Target Hit"
                    className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7] placeholder:text-[#929B9B]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-white/[0.06]">
              <div>
                <label className="block text-xs text-[#929B9B] mb-2">
                  Weekly Off Days (preserve streak)
                </label>
                <div className="flex flex-wrap gap-2">
                  {WEEK_DAYS.map((day) => {
                    const active = db.attendanceSettings.weeklyOffDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? db.attendanceSettings.weeklyOffDays.filter((d) => d !== day)
                            : [...db.attendanceSettings.weeklyOffDays, day];
                          onUpdateAttendanceSettings({
                            ...db.attendanceSettings,
                            weeklyOffDays: next,
                          });
                        }}
                        className={`min-h-[38px] px-3 rounded-xl text-xs font-medium border ${
                          active
                            ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                            : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs text-[#929B9B]">
                  Holiday Dates (preserve streak)
                </label>
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={newHolidayDate}
                    onChange={(e) => setNewHolidayDate(e.target.value)}
                    className="flex-1 min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newHolidayDate) return;
                      if (!db.attendanceSettings.holidayDates.includes(newHolidayDate)) {
                        onUpdateAttendanceSettings({
                          ...db.attendanceSettings,
                          holidayDates: [
                            ...db.attendanceSettings.holidayDates,
                            newHolidayDate,
                          ].sort(),
                        });
                      }
                      setNewHolidayDate('');
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
                  >
                    Add Holiday
                  </button>
                </div>
                {db.attendanceSettings.holidayDates.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {db.attendanceSettings.holidayDates.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          onUpdateAttendanceSettings({
                            ...db.attendanceSettings,
                            holidayDates: db.attendanceSettings.holidayDates.filter(
                              (x) => x !== d
                            ),
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] font-mono text-[#F5F7F7] hover:border-red-400/50"
                        title="Click to remove holiday"
                      >
                        {d} ×
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* App & Health Module Selection (Keep Only What You Need) */}
          <div className="lg:col-span-12 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-6">
            <div>
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Choose Your App &amp; Health Modules
              </h2>
              <p className="text-xs text-[#929B9B] mt-0.5">
                Show only the tools useful to you and hide the rest for a clean, distraction-free app. Nothing is deleted — turn any module back on anytime.
              </p>
            </div>

            {/* Main App Modules */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#F5F7F7]">
                  Main App Sections
                </h3>
                <span className="text-xs font-mono tabular-nums text-[#00D68F]">
                  {getEnabledMainModules(db.preferences).size} / {ALL_MAIN_MODULE_META.length} active
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {MAIN_MODULE_PRESETS.map((preset) => {
                  const enabledMain = getEnabledMainModules(db.preferences);
                  const active =
                    preset.modules.length === enabledMain.size &&
                    preset.modules.every((id) => enabledMain.has(id));
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onUpdatePreferences({
                          ...db.preferences,
                          enabledNavSections: preset.modules,
                        })
                      }
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-left transition-colors ${
                        active
                          ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                      }`}
                    >
                      <div className="text-xs font-semibold">{preset.label}</div>
                      <div className="text-[11px] opacity-80 truncate">{preset.subtitle}</div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {ALL_MAIN_MODULE_META.map((mod) => {
                  const enabledMain = getEnabledMainModules(db.preferences);
                  const isEnabled = enabledMain.has(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      disabled={mod.locked}
                      onClick={() =>
                        onUpdatePreferences({
                          ...db.preferences,
                          enabledNavSections: toggleMainModule(
                            db.preferences,
                            mod.id
                          ),
                        })
                      }
                      className={`text-left rounded-xl p-3 border flex items-start gap-2.5 transition-colors ${
                        isEnabled
                          ? 'bg-[#00D68F]/10 border-[#00D68F]/40 text-[#F5F7F7]'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] opacity-70 hover:opacity-100'
                      } ${mod.locked ? 'cursor-default' : ''}`}
                    >
                      <div
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          isEnabled
                            ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                            : 'border-white/[0.25]'
                        }`}
                      >
                        {mod.locked ? (
                          <Lock className="w-2.5 h-2.5" />
                        ) : isEnabled ? (
                          <Check className="w-3 h-3" />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          {mod.label}
                        </div>
                        <div className="text-[10px] text-[#929B9B] truncate">
                          {mod.locked ? 'Always on' : mod.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Health Modules */}
            <div className="space-y-3 pt-4 border-t border-white/[0.06]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#F5F7F7]">
                  Health &amp; Wellness Tools
                </h3>
                <span className="text-xs font-mono tabular-nums text-cyan-400">
                  {getEnabledHealthModules(db.vitalPro.settings).size} / {ALL_HEALTH_MODULE_IDS.length} active
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {HEALTH_MODULE_PRESETS.map((preset) => {
                  const enabledHealth = getEnabledHealthModules(db.vitalPro.settings);
                  const active =
                    preset.modules.length === enabledHealth.size &&
                    preset.modules.every((id) => enabledHealth.has(id));
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onUpdateVitalSettings({
                          ...db.vitalPro.settings,
                          enabledModules: preset.modules,
                        })
                      }
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-left transition-colors ${
                        active
                          ? 'bg-cyan-500/15 border-cyan-500 text-cyan-400'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{preset.label}</div>
                      <div className="text-[11px] opacity-80 truncate">{preset.subtitle}</div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {HEALTH_MODULE_LABELS.map((item) => {
                  const enabledHealth = getEnabledHealthModules(db.vitalPro.settings);
                  const isLocked = LOCKED_HEALTH_MODULE_IDS.includes(item.id);
                  const isEnabled = enabledHealth.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isLocked}
                      onClick={() =>
                        onUpdateVitalSettings({
                          ...db.vitalPro.settings,
                          enabledModules: toggleHealthModule(
                            db.vitalPro.settings,
                            item.id
                          ),
                        })
                      }
                      className={`text-left rounded-xl px-3 py-2.5 border flex items-center gap-2 transition-colors ${
                        isEnabled
                          ? 'bg-cyan-500/10 border-cyan-500/40 text-[#F5F7F7]'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] opacity-70 hover:opacity-100'
                      } ${isLocked ? 'cursor-default' : ''}`}
                    >
                      <div
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          isEnabled
                            ? 'bg-cyan-500 border-cyan-500 text-[#050607]'
                            : 'border-white/[0.25]'
                        }`}
                      >
                        {isLocked ? (
                          <Lock className="w-2.5 h-2.5" />
                        ) : isEnabled ? (
                          <Check className="w-3 h-3" />
                        ) : null}
                      </div>
                      <span className="text-xs font-medium truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Safe Reset: Settings Only (keeps all user data untouched) */}
          <div className="lg:col-span-12 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Reset All Settings Only
              </h2>
              <p className="text-xs text-[#929B9B] mt-0.5">
                Restores default preferences, theme, Focus Lock defaults, Library Attendance rules (5h / 8h &amp; default names), and shows all App &amp; Health modules. Your study data, PDFs, alarms, attendance logs, and health records stay 100% safe.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!confirmResetSettings ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetSettings(true)}
                  className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-cyan-500/40 text-xs font-semibold text-cyan-400 hover:bg-cyan-500/10 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Settings Only
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onResetSettingsOnly();
                      setConfirmResetSettings(false);
                      setSaveMessage(
                        'All settings reset to defaults. Your study data, PDFs, and logs were preserved.'
                      );
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-cyan-500 text-[#050607] text-xs font-semibold whitespace-nowrap"
                  >
                    Confirm Reset Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetSettings(false)}
                    className="min-h-[42px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#929B9B]"
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'permissions' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Permissions Dashboard */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#00D68F]" />
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Permissions Dashboard
              </h2>
            </div>
            {isNativeCapacitor() && (
              <div className="rounded-xl bg-[#0D1012] border border-[#00D68F]/25 p-3.5 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-[#F5F7F7]">
                    Android Lock-Screen Alarm &amp; Screen-Off Wake-Up
                  </p>
                  <p className="text-[11px] text-[#929B9B] mt-0.5 leading-relaxed">
                    Tap the test button, then immediately lock your phone screen. In 5 seconds, LEARVEXA will wake your screen and show full alarm controls right over the lock screen.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await scheduleTestAlarmNotification(5);
                      setSaveMessage(
                        ok
                          ? 'Lock-screen alarm set for 5 seconds — press power button & lock your phone now!'
                          : 'Please allow Notifications & Exact Alarms first.'
                      );
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#00D68F] text-[#050607] text-xs font-semibold"
                  >
                    Test Lock-Screen Alarm (5s)
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const status = await openExactAlarmSettings();
                      setSaveMessage(
                        status === 'granted'
                          ? 'Exact Alarms & Reminders are enabled.'
                          : 'Opened Android Exact Alarm settings.'
                      );
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#121719] border border-white/[0.12] text-xs font-medium text-[#F5F7F7]"
                  >
                    Allow Exact Alarms
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const opened = await openFullScreenIntentSettings();
                      setSaveMessage(
                        opened
                          ? 'Opened Full-Screen Alarm settings — turn it ON for screen-off popups.'
                          : 'Full-screen alarm permission is managed automatically on this Android version.'
                      );
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#121719] border border-white/[0.12] text-xs font-medium text-[#F5F7F7]"
                  >
                    Full-Screen Alarm Permission
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await requestIgnoreBatteryOptimizations();
                      setSaveMessage(
                        res === 'already'
                          ? 'Battery limit is already disabled for LEARVEXA.'
                          : res === 'opened'
                          ? 'Allow Unrestricted Battery so alarms ring even when screen is off.'
                          : 'Open Android App Info → Battery → Unrestricted.'
                      );
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#121719] border border-white/[0.12] text-xs font-medium text-[#F5F7F7]"
                  >
                    Disable Battery Limit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await openOverlayPermissionSettings();
                      setSaveMessage(
                        res === 'granted'
                          ? 'Display over other apps is already enabled.'
                          : res === 'opened'
                          ? 'Enable Display over other apps for Xiaomi/Oppo/Vivo/Realme lock-screen popups.'
                          : 'Not needed or unavailable on this device.'
                      );
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#121719] border border-white/[0.12] text-xs font-medium text-[#F5F7F7]"
                  >
                    Display Over Other Apps
                  </button>
                </div>
              </div>
            )}
            <p className="text-xs text-[#929B9B]">
              LEARVEXA explains why each permission is needed before requesting it and never requests unnecessary privileges.
            </p>
            <div className="divide-y divide-white/[0.06]">
              {PERMISSION_ITEMS.map((perm) => {
                const state = permStates[perm.id] || 'checking';
                return (
                  <div key={perm.id} className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-[#F5F7F7]">{perm.name}</p>
                        <p className="text-[11px] font-mono text-[#929B9B]">
                          {perm.androidPermission}
                        </p>
                      </div>
                      {state === 'native_only' ? (
                        <span className="text-xs font-mono text-amber-400">
                          Native Android Only
                        </span>
                      ) : state === 'granted' ? (
                        <span className="text-xs font-mono text-[#00D68F]">Granted</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRequestBrowserPermission(perm.id)}
                          className="min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#438BFF] hover:border-[#438BFF]"
                        >
                          Request ({state})
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-[#929B9B]">{perm.purpose}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Native Compatibility Matrix */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#438BFF]" />
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Android System Integration Matrix
              </h2>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {ANDROID_CAPABILITIES.map((cap) => (
                <div key={cap.id} className="py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-[#F5F7F7]">{cap.title}</p>
                    <span
                      className={`text-[11px] font-mono ${
                        cap.status === 'supported_in_browser'
                          ? 'text-[#00D68F]'
                          : 'text-amber-400'
                      }`}
                    >
                      {cap.status === 'supported_in_browser'
                        ? 'Active Locally'
                        : cap.status === 'requires_device_owner'
                        ? 'Requires Device Owner'
                        : 'Pending Native APK'}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-[#438BFF]">{cap.androidApi}</p>
                  <p className="text-xs text-[#929B9B] leading-relaxed">
                    {cap.explanation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-5">
            <h2 className="text-base font-semibold text-[#F5F7F7]">
              Local Backup & Data Management
            </h2>
            <p className="text-xs text-[#929B9B] leading-relaxed">
              All your study, health, alarm, and PDF records stay privately on this device.
            </p>
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
              <span className="text-[#929B9B]">Last JSON Backup</span>
              <span
                className={`font-medium ${
                  lastBackupIso ? 'text-[#00D68F]' : 'text-amber-400'
                }`}
              >
                {lastBackupIso
                  ? new Date(lastBackupIso).toLocaleDateString()
                  : 'Not exported yet — recommended'}
              </span>
            </div>
            <PWAInstallButton variant="card" />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleExportJson}
                className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Export Full Backup (JSON)
              </button>
              <button
                type="button"
                onClick={handleExportVitalJson}
                className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-cyan-500/40 text-xs font-medium text-cyan-400 inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Vital Pro JSON
              </button>
              <button
                type="button"
                onClick={handleExportVitalCsv}
                className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-cyan-500/40 text-xs font-medium text-cyan-400 inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Vital Pro CSV
              </button>
              <label className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] inline-flex items-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4 text-[#438BFF]" />
                Restore JSON Backup
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportJson}
                  className="hidden"
                />
              </label>
            </div>
            {restoreMsg && <p className="text-xs text-[#00D68F]">{restoreMsg}</p>}

            <div className="pt-4 border-t border-white/[0.06] flex flex-wrap items-center gap-3">
              {!confirmClearVital ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearVital(true)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-amber-500/35 text-xs font-medium text-amber-400 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Vital Pro Records Only
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onClearVitalProData();
                      setConfirmClearVital(false);
                      setRestoreMsg('LEARVEXA Health records cleared; Study data preserved.');
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-amber-600 text-white text-xs font-semibold"
                  >
                    Confirm Clear Vital Records
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearVital(false)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#929B9B]"
                  >
                    Cancel
                  </button>
                </>
              )}

              {!confirmResetSettings ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetSettings(true)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-cyan-500/35 text-xs font-medium text-cyan-400 inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Settings Only
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onResetSettingsOnly();
                      setConfirmResetSettings(false);
                      setRestoreMsg(
                        'All settings reset to defaults; study data, PDFs, and records preserved.'
                      );
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-cyan-500 text-[#050607] text-xs font-semibold"
                  >
                    Confirm Reset Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetSettings(false)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#929B9B]"
                  >
                    Cancel
                  </button>
                </>
              )}

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-red-500/30 text-xs font-medium text-red-400 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear All Local Data
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await clearAllPdfBlobs().catch(() => {});
                      onClearSampleData();
                      onResetAllData();
                      setConfirmReset(false);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    Confirm Permanent Wipe
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#929B9B]"
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
            <div className="pt-2 text-[11px] text-[#929B9B]">
              100% private on-device storage
            </div>
          </div>

          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-[#438BFF]" />
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Privacy &amp; Emergency Recovery Guarantees
              </h2>
            </div>
            <ul className="space-y-3 text-xs text-[#929B9B] leading-relaxed list-disc pl-4">
              <li>
                <strong className="text-[#F5F7F7]">Private Offline Data:</strong> Your health, GPS, sleep, hydration, nutrition, and study records stay strictly on your device.
              </li>
              <li>
                <strong className="text-[#F5F7F7]">No Hidden Telemetry:</strong> Your study sessions, PDFs, and notes are never uploaded to third-party tracking servers.
              </li>
              <li>
                <strong className="text-[#F5F7F7]">No Device Trapping:</strong> Every Focus Lock screen and Smart Alarm challenge provides an explicit Emergency &amp; Safe Exit path.
              </li>
              <li>
                <strong className="text-[#F5F7F7]">Emergency Calling Preserved:</strong> In the native Android DevicePolicyManager module, system emergency dialer packages remain explicitly whitelisted during Lock Task sessions.
              </li>
            </ul>
          </div>
        </div>
      )}

      {activeTab === 'guide' && <AboutUserGuideSection />}

      {activeTab === 'android' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-2">
            <div className="flex items-center gap-2 px-2 pb-2 border-b border-white/[0.06]">
              <Code2 className="w-4 h-4 text-[#00D68F]" />
              <h2 className="text-sm font-semibold text-[#F5F7F7]">
                Generated Kotlin / Compose Modules
              </h2>
            </div>
            {ANDROID_BLUEPRINT_FILES.map((file, idx) => (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedBlueprintIdx(idx)}
                className={`w-full text-left p-3 rounded-xl border transition-colors ${
                  selectedBlueprintIdx === idx
                    ? 'bg-[#00D68F]/10 border-[#00D68F]'
                    : 'bg-[#0D1012] border-transparent hover:border-white/[0.08]'
                }`}
              >
                <div className="text-xs font-mono text-[#00D68F]">{file.module}</div>
                <div className="text-xs font-medium text-[#F5F7F7] truncate mt-0.5">
                  {file.path}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
            <div>
              <p className="text-xs font-mono text-[#438BFF]">{selectedFile.path}</p>
              <p className="mt-1 text-sm text-[#929B9B]">{selectedFile.summary}</p>
            </div>
            <pre className="p-4 rounded-xl bg-[#050607] border border-white/[0.06] text-xs font-mono text-[#F5F7F7] overflow-x-auto leading-relaxed">
              {selectedFile.code}
            </pre>
            <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-4 space-y-2 text-xs text-[#929B9B]">
              <p className="font-semibold text-[#F5F7F7]">
                Build Debug / Release APK in Android Studio
              </p>
              <p>
                This cloud preview runs Node.js/Vite without JDK or Android SDK. To generate an installable <code className="text-[#F5F7F7]">.apk</code>, open the <code className="text-[#F5F7F7]">/android/</code> folder in Android Studio Ladybug+ (JDK 17, Android SDK 35) and run:
              </p>
              <pre className="p-2.5 rounded-lg bg-[#050607] font-mono text-[11px] text-[#00D68F] overflow-x-auto">
                ./gradlew assembleDebug{'\n'}./gradlew assembleRelease
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
