import React, { useEffect, useState } from 'react';
import {
  User,
  ShieldCheck,
  Download,
  Upload,
  Trash2,
  AlertCircle,
  Check,
  Lock,
  RotateCcw,
  Crown,
  Image as ImageIcon,
  ChevronDown,
  ChevronRight,
  Clock,
  LayoutGrid,
  Search,
  SlidersHorizontal,
  X,
  Bell,
  Palette,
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
import { ProBadge } from '../../components/ProBadge';
import {
  isNativeCapacitor,
  openExactAlarmSettings,
  openFullScreenIntentSettings,
  openOverlayPermissionSettings,
  requestIgnoreBatteryOptimizations,
  requestNativeNotificationPermission,
} from '../../core/nativeNotifications';
import {
  checkBiometricAvailable,
  saveOrShareBlob,
} from '../../core/nativeAndroid';
import {
  clearAllPdfBlobs,
  deleteFocusBackgroundBlob,
  getTodayDateStr,
  saveFocusBackgroundBlob,
} from '../../core/storage';
import {
  DEFAULT_FOCUS_BG_PRESET,
  FOCUS_BG_PRESETS,
  FOCUS_PRO_ACCESS,
  clearCachedCustomBackground,
  isRainyPreset,
  optimizeCustomWallpaperFile,
  preloadFocusWallpaper,
  setCachedCustomBackground,
} from '../../core/focusProBackground';
import { AboutUserGuideSection } from './AboutUserGuideSection';
import { HardFocusSecurityCard } from '../focus/HardFocusSecurityCard';
import { getHardSecuritySummary } from '../../core/focusHardSecurity';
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
  { id: 'dashboard', label: 'Overview' },
  { id: 'run_walk', label: 'Run & Walk GPS' },
  { id: 'yoga', label: 'Exercise & Yoga' },
  { id: 'breathing', label: 'Breathing' },
  { id: 'posture', label: 'Eye & Posture' },
  { id: 'recovery', label: 'Rest & Fatigue' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'hydration', label: 'Water' },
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
    'general' | 'permissions' | 'backup' | 'guide'
  >('general');
  const [profileForm, setProfileForm] = useState<UserProfile>(db.profile);
  const [saveMessage, setSaveMessage] = useState('');
  const [permStates, setPermStates] = useState<Record<string, string>>({});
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
  const [searchQuery, setSearchQuery] = useState('');
  const [openSection, setOpenSection] = useState<
    | 'profile'
    | 'focusRules'
    | 'hardSecurity'
    | 'wallpaper'
    | 'alerts'
    | 'appearance'
    | 'attendance'
    | 'modules'
    | null
  >(null);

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
      `learvexa-health-report-${getTodayDateStr()}.json`,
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
      `learvexa-health-report-${getTodayDateStr()}.csv`,
      { title: 'LEARVEXA Health Report (CSV)', share: true }
    );
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => {
      setRestoreMsg('Could not read the selected file. Please try again with a valid LEARVEXA backup.');
    };
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '')) as Partial<AppDatabaseState> | null;
        if (!parsed || typeof parsed !== 'object' || !parsed.profile || !Array.isArray(parsed.subjects)) {
          setRestoreMsg('Invalid backup file. Choose a valid LEARVEXA backup.');
          return;
        }
        onImportDatabase(parsed as AppDatabaseState);
        setRestoreMsg('Backup restored successfully.');
      } catch {
        setRestoreMsg('Could not read this backup file. Please choose a valid LEARVEXA backup.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  type SettingsCardKey =
    | 'profile'
    | 'focusRules'
    | 'hardSecurity'
    | 'wallpaper'
    | 'alerts'
    | 'appearance'
    | 'attendance'
    | 'modules';

  const sectionKeywords = {
    profile:
      'profile name student exam goal date target daily minutes subjects categories study default subject',
    focusRules:
      'focus lock rules mode strict kiosk flexible normal duration pause fullscreen break emergency breaks daily study goal auto lock timetable app switch screen awake',
    hardSecurity:
      'hard focus security pin password exit challenge math qr scan no paste phrase anti bypass guard settings play store uninstall tamper strict kiosk',
    wallpaper:
      'wallpaper background image photo video custom upload softness dim rain effect clock current clock orientation portrait landscape vertical horizontal rotate auto',
    alerts:
      'alerts notifications sound ring completion vibrate vibration eye rest breathing morning alarm hydration wellness',
    appearance:
      'theme dark light system auto appearance display distraction less minimal tagline biometric fingerprint face unlock security',
    attendance:
      'library attendance rules hours half full day time pass preset label holiday weekly off streak',
    modules:
      'modules sections health tools hide show dashboard scanner pdf calculator alarm yoga sleep water',
    permissions:
      'permissions notification camera microphone location gps battery exact alarm overlay dnd',
    backup:
      'backup restore export import json csv data install pwa reset defaults delete clear factory',
    guide: 'about guide help manual offline privacy',
  };

  const matchesSection = (key: keyof typeof sectionKeywords) =>
    !isSearching || sectionKeywords[key].includes(normalizedQuery);

  const toggleSection = (key: SettingsCardKey) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  const isSectionOpen = (key: SettingsCardKey) =>
    isSearching ? matchesSection(key) : openSection === key;

  const dailyHrs = Math.round(((db.profile.dailyStudyTargetMinutes || 0) / 60) * 10) / 10;
  const profileSummary = [
    db.profile.examGoal || 'Goal not set',
    dailyHrs > 0 ? `${dailyHrs}h/day` : null,
    `${db.subjects.length} ${db.subjects.length === 1 ? 'subject' : 'subjects'}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const defaultModeRaw = db.preferences.focusDefaultMode ?? 'Strict';
  const defaultModeLabel =
    defaultModeRaw === 'DedicatedKiosk'
      ? 'Kiosk'
      : defaultModeRaw === 'Normal'
        ? 'Flexible'
        : 'Strict';
  const focusRulesSummary = [
    defaultModeLabel,
    `${db.preferences.focusDefaultDurationMinutes ?? 60}m`,
    `${db.preferences.focusMaxEmergencyBreaks ?? 2} breaks`,
  ].join(' · ');

  const activeBgPresetId = db.preferences.focusBgPreset ?? DEFAULT_FOCUS_BG_PRESET;
  const activeBgLabel =
    activeBgPresetId === 'custom'
      ? db.preferences.focusBgCustomName || 'Custom'
      : FOCUS_BG_PRESETS.find((p) => p.id === activeBgPresetId)?.name || 'Default';
  const orientRaw = db.preferences.focusOrientationMode ?? 'portrait';
  const orientLabel =
    orientRaw === 'landscape'
      ? 'Horizontal'
      : orientRaw === 'auto'
        ? 'Auto'
        : 'Vertical';
  const rainOn =
    db.preferences.focusRainEffectEnabled === true ||
    (db.preferences.focusRainEffectEnabled === undefined &&
      isRainyPreset(activeBgPresetId));
  const wallpaperSummary = [
    activeBgLabel,
    orientLabel,
    rainOn ? 'Rain on' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const activeAlertBits = [
    db.preferences.focusCompletionSound !== false ? 'Ring' : null,
    db.preferences.focusCompletionNotification !== false ? 'Alert' : null,
    db.preferences.focusCompletionVibration !== false ? 'Vibrate' : null,
  ].filter(Boolean);
  const alertsSummary = [
    db.preferences.notificationsEnabled ? 'Alerts on' : 'Alerts muted',
    activeAlertBits.length > 0 ? activeAlertBits.join(', ') : 'Done silent',
  ].join(' · ');

  const themeLabel =
    db.vitalPro.themeMode === 'light'
      ? 'Light'
      : db.vitalPro.themeMode === 'system'
        ? 'System Auto'
        : 'Dark';
  const appearanceSummary = [
    themeLabel,
    db.preferences.distractionLessMode !== false ? 'Minimal UI' : 'Full UI',
    db.preferences.biometricLockEnabled ? 'App Lock on' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const halfHrs = (db.attendanceSettings.durationHalfDayMinMinutes ?? 300) / 60;
  const fullHrs = (db.attendanceSettings.durationFullDayMinMinutes ?? 480) / 60;
  const holidayCount = db.attendanceSettings.holidayDates?.length || 0;
  const attendanceSummary = [
    `Half ${halfHrs}h`,
    `Full ${fullHrs}h`,
    `${holidayCount} ${holidayCount === 1 ? 'holiday' : 'holidays'}`,
  ].join(' · ');

  const enabledMainCount = getEnabledMainModules(db.preferences).size;
  const enabledHealthCount = getEnabledHealthModules(db.vitalPro.settings).size;
  const modulesSummary = `${enabledMainCount} main · ${enabledHealthCount} health active`;

  const grantedPermCount = PERMISSION_ITEMS.filter(
    (p) => permStates[p.id] === 'granted'
  ).length;
  const permissionsSummary =
    PERMISSION_ITEMS.length > 0 && Object.keys(permStates).length > 0
      ? `${grantedPermCount} of ${PERMISSION_ITEMS.length} ready`
      : 'Check device access';

  const backupSummary = lastBackupIso
    ? `Saved ${new Date(lastBackupIso).toLocaleDateString()}`
    : 'Not backed up · Reset here';

  const studentInitial = (db.profile.fullName || 'S').trim().charAt(0).toUpperCase();
  const hasAnyStudyMatch =
    matchesSection('focusRules') ||
    matchesSection('hardSecurity') ||
    matchesSection('wallpaper') ||
    matchesSection('alerts');
  const hasAnyAppMatch =
    matchesSection('appearance') || matchesSection('modules');
  const hasAnySystemMatch =
    matchesSection('permissions') ||
    matchesSection('backup') ||
    (isSearching && matchesSection('guide'));
  const hasAnySearchMatch =
    matchesSection('profile') ||
    hasAnyStudyMatch ||
    hasAnyAppMatch ||
    matchesSection('attendance') ||
    hasAnySystemMatch;

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F7F7]">Settings</h1>
          <p className="mt-1 text-xs sm:text-sm text-[#929B9B]">
            Quick overview · Tap any card to adjust
          </p>
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-4 h-4 text-[#929B9B] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search settings..."
            aria-label="Search settings"
            className="w-full min-h-[44px] rounded-xl bg-[#121719] border border-white/[0.08] pl-10 pr-10 text-sm text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]/60"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation tabs */}
      {!isSearching && (
        <div className="flex flex-nowrap sm:flex-wrap gap-2 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { id: 'general', label: 'Overview' },
              { id: 'permissions', label: 'Permissions' },
              { id: 'backup', label: 'Backup' },
              { id: 'guide', label: 'About' },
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
      )}

      {isSearching && !hasAnySearchMatch && (
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 text-center space-y-2">
          <p className="text-sm font-medium text-[#F5F7F7]">
            No settings matched &ldquo;{searchQuery.trim()}&rdquo;
          </p>
          <p className="text-xs text-[#929B9B]">
            Try searching for focus, alarm, theme, holiday, backup, or permissions.
          </p>
        </div>
      )}

      {(isSearching || activeTab === 'general') && (
        <div className="space-y-6">
          {saveMessage && (
            <div className="rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/35 px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-[#00D68F]">
              <span>{saveMessage}</span>
              <button
                type="button"
                onClick={() => setSaveMessage('')}
                className="text-xs underline shrink-0"
              >
                OK
              </button>
            </div>
          )}

          {/* Single Unified Profile & Subjects Card */}
          {matchesSection('profile') && (
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] overflow-hidden">
              <button
                type="button"
                onClick={() => toggleSection('profile')}
                aria-expanded={isSectionOpen('profile')}
                className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#0D1012] border border-[#00D68F]/30 flex items-center justify-center text-base font-semibold text-[#00D68F] shrink-0">
                    {studentInitial}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                      {db.profile.fullName || 'Student'}
                    </p>
                    <p className="text-xs text-[#929B9B] truncate mt-0.5 tabular-nums">
                      {profileSummary}
                      {db.profile.examDate ? ` · ${db.profile.examDate}` : ''}
                    </p>
                  </div>
                </div>
                <span className="min-h-[36px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] inline-flex items-center gap-1.5 shrink-0">
                  <User className="w-3.5 h-3.5 text-[#00D68F]" />
                  <span>{isSectionOpen('profile') ? 'Done' : 'Edit Profile'}</span>
                </span>
              </button>

              {isSectionOpen('profile') && (
                <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-white/[0.06] space-y-4">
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

                  <div className="flex items-center justify-end pt-1">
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
                          Add only the subjects you study. Leave empty to use General Study.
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

                      <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#F5F7F7]">
                            Default Subject
                          </div>
                          <div className="text-[11px] text-[#929B9B]">
                            Auto-selected in Focus Lock and Timetable.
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
                          className="w-full sm:w-auto min-h-[40px] sm:min-h-[38px] sm:min-w-[160px] rounded-xl bg-[#121719] border border-white/[0.1] px-3 text-xs font-medium text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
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
                          No custom subjects yet — General Study is active everywhere.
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
              )}
            </div>
          )}

          {/* GROUP 1: Study & Focus */}
          {hasAnyStudyMatch && (
            <section className="space-y-2.5">
              <div className="px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#929B9B]">
                  Study &amp; Focus
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                {/* 1A. Focus Lock Rules & Defaults */}
                {matchesSection('focusRules') && (
                  <div
                    className={`rounded-2xl bg-[#121719] border border-white/[0.08] overflow-hidden ${
                      isSectionOpen('focusRules') ? 'md:col-span-2' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection('focusRules')}
                      aria-expanded={isSectionOpen('focusRules')}
                      className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#00D68F] shrink-0">
                          <SlidersHorizontal className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                            Focus Lock Rules
                          </h3>
                          <p className="text-xs text-[#929B9B] truncate mt-0.5 tabular-nums">
                            {focusRulesSummary}
                          </p>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#929B9B] shrink-0 transition-transform duration-200 ${
                          isSectionOpen('focusRules') ? 'rotate-180 text-[#00D68F]' : ''
                        }`}
                      />
                    </button>

                    {isSectionOpen('focusRules') && (
                      <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-white/[0.06] space-y-4 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs text-[#929B9B]">
                            Default lock behavior, session duration, breaks, and daily study goal.
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdatePreferences({
                                ...db.preferences,
                                focusDefaultMode: 'Strict',
                                focusDefaultDurationMinutes: 60,
                                focusMaxEmergencyBreaks: 2,
                                focusAutoPauseOnSwitch: true,
                                focusFullscreenPreferred: true,
                                dailyStudyGoalHours: 8,
                              })
                            }
                            className="min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] text-[#929B9B] hover:text-[#F5F7F7] shrink-0"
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
                              className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                            >
                              <option value="Strict">Strict Lock · Full DND Silence</option>
                              <option value="DedicatedKiosk">Kiosk Lock · Calls &amp; Msgs Allowed</option>
                              <option value="Normal">Flexible · DND Untouched</option>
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
                              className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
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
                              className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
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
                              className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                          <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                            <div>
                              <div className="text-xs font-medium text-[#F5F7F7]">
                                Allow Pause in Flexible Mode
                              </div>
                              <div className="text-[11px] text-[#929B9B]">
                                Strict &amp; Kiosk never allow pausing.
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
                              className="mt-0.5 w-5 h-5 accent-[#00D68F] shrink-0"
                            />
                          </label>

                          <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                            <div>
                              <div className="text-xs font-medium text-[#F5F7F7]">
                                Auto Fullscreen in Flexible Mode
                              </div>
                              <div className="text-[11px] text-[#929B9B]">
                                Opens full-screen automatically on start.
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={db.preferences.focusFullscreenPreferred !== false}
                              onChange={(e) =>
                                onUpdatePreferences({
                                  ...db.preferences,
                                  focusFullscreenPreferred: e.target.checked,
                                })
                              }
                              className="mt-0.5 w-5 h-5 accent-[#00D68F] shrink-0"
                            />
                          </label>

                          <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                            <div>
                              <div className="text-xs font-medium text-[#F5F7F7]">
                                Auto-Lock Timetable Slots
                              </div>
                              <div className="text-[11px] text-[#929B9B]">
                                Locks automatically when marked slots begin.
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
                              className="mt-0.5 w-5 h-5 accent-[#00D68F] shrink-0"
                            />
                          </label>

                          <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                            <div>
                              <div className="text-xs font-medium text-[#F5F7F7]">
                                Auto-Pause on App Switch
                              </div>
                              <div className="text-[11px] text-[#929B9B]">
                                Pauses Strict/Kiosk timer if you leave app.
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
                              className="mt-0.5 w-5 h-5 accent-[#00D68F] shrink-0"
                            />
                          </label>

                          <label className="sm:col-span-2 flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                            <div>
                              <div className="text-xs font-medium text-[#F5F7F7]">
                                Keep Screen Awake
                              </div>
                              <div className="text-[11px] text-[#929B9B]">
                                Keeps display on during Focus Lock or PDF reading.
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={db.preferences.keepScreenOnDuringFocus !== false}
                              onChange={(e) =>
                                onUpdatePreferences({
                                  ...db.preferences,
                                  keepScreenOnDuringFocus: e.target.checked,
                                })
                              }
                              className="mt-0.5 w-5 h-5 accent-[#00D68F] shrink-0"
                            />
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 1A-2. Hard Focus Security (PIN, Exit Challenge, Anti-Bypass Guard) */}
                {matchesSection('hardSecurity') && (
                  <div
                    className={`rounded-2xl bg-[#121719] border border-white/[0.08] overflow-hidden ${
                      isSectionOpen('hardSecurity') ? 'md:col-span-2' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection('hardSecurity')}
                      aria-expanded={isSectionOpen('hardSecurity')}
                      className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#00D68F] flex items-center justify-center shrink-0">
                          <Lock className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-semibold text-[#F5F7F7] flex items-center gap-2 min-w-0">
                            <span className="truncate">Hard Focus Security</span>
                            <ProBadge />
                          </h3>
                          <p className="text-xs text-[#929B9B] truncate mt-0.5">
                            {getHardSecuritySummary(db.preferences)}
                          </p>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#929B9B] shrink-0 transition-transform duration-200 ${
                          isSectionOpen('hardSecurity') ? 'rotate-180 text-[#00D68F]' : ''
                        }`}
                      />
                    </button>

                    {isSectionOpen('hardSecurity') && (
                      <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-white/[0.06]">
                        <HardFocusSecurityCard
                          preferences={db.preferences}
                          onUpdatePreferences={onUpdatePreferences}
                          onStatusMessage={(msg) => setSaveMessage(msg)}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* 1B. Wallpaper & Screen Orientation */}
                {matchesSection('wallpaper') && (
                  <div
                    className={`rounded-2xl bg-[#121719] border border-white/[0.08] overflow-hidden ${
                      isSectionOpen('wallpaper') ? 'md:col-span-2' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection('wallpaper')}
                      aria-expanded={isSectionOpen('wallpaper')}
                      className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-amber-400 shrink-0">
                          <ImageIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                            Wallpaper &amp; Screen
                          </h3>
                          <p className="text-xs text-[#929B9B] truncate mt-0.5">
                            {wallpaperSummary}
                          </p>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#929B9B] shrink-0 transition-transform duration-200 ${
                          isSectionOpen('wallpaper') ? 'rotate-180 text-[#00D68F]' : ''
                        }`}
                      />
                    </button>

                    {isSectionOpen('wallpaper') && (
                      <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-white/[0.06] space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-[#929B9B]">
                            Pick a calm HD scene or upload your own photo/video (saved offline on device).
                          </p>
                          {FOCUS_PRO_ACCESS.isProUnlocked && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-400 border border-amber-400/30">
                              <Crown className="w-2.5 h-2.5" />
                              {FOCUS_PRO_ACCESS.tier}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
                          {FOCUS_BG_PRESETS.map((preset) => {
                            const active =
                              (db.preferences.focusBgPreset ?? DEFAULT_FOCUS_BG_PRESET) ===
                              preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  if (preset.imageUrl) {
                                    void preloadFocusWallpaper(preset.imageUrl);
                                  }
                                  onUpdatePreferences({
                                    ...db.preferences,
                                    focusBgPreset: preset.id,
                                  });
                                }}
                                className={`group rounded-xl overflow-hidden border text-left transition-colors ${
                                  active
                                    ? 'border-[#00D68F] ring-1 ring-[#00D68F]/40'
                                    : 'border-white/[0.1] hover:border-white/[0.25]'
                                }`}
                              >
                                <div className="aspect-video w-full bg-[#050607] relative overflow-hidden">
                                  {preset.imageUrl ? (
                                    <img
                                      src={preset.imageUrl}
                                      alt={preset.name}
                                      loading="lazy"
                                      decoding="async"
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                    />
                                  ) : (
                                    <div className="w-full h-full bg-[#050607] flex items-center justify-center text-[10px] text-[#929B9B]">
                                      Hidden
                                    </div>
                                  )}
                                  {active && (
                                    <div className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#00D68F] text-[#050607] flex items-center justify-center shadow-sm">
                                      <Check className="w-3 h-3" />
                                    </div>
                                  )}
                                </div>
                                <div className="p-2 bg-[#0D1012]">
                                  <div className="text-[11px] font-semibold text-[#F5F7F7] truncate">
                                    {preset.name}
                                  </div>
                                  <div className="text-[10px] text-[#929B9B] truncate">
                                    {preset.subtitle}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {/* Custom Upload */}
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0D1012] border border-white/[0.08] p-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-[#F5F7F7] truncate">
                              {db.preferences.focusBgCustomName
                                ? `Custom: ${db.preferences.focusBgCustomName}`
                                : 'Custom Image or Looping Video'}
                            </div>
                            <div className="text-[11px] text-[#929B9B]">
                              JPG, PNG, WebP, MP4 or WebM · max 35 MB · stays saved offline
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {db.preferences.focusBgCustomName && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePreferences({
                                      ...db.preferences,
                                      focusBgPreset: 'custom',
                                    })
                                  }
                                  className={`min-h-[38px] px-2.5 rounded-lg text-xs font-medium border ${
                                    db.preferences.focusBgPreset === 'custom'
                                      ? 'bg-amber-400/15 border-amber-400 text-amber-400'
                                      : 'bg-[#121719] border-white/[0.1] text-[#F5F7F7]'
                                  }`}
                                >
                                  {db.preferences.focusBgPreset === 'custom' ? 'Active' : 'Use'}
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    clearCachedCustomBackground();
                                    await deleteFocusBackgroundBlob().catch(() => {});
                                    onUpdatePreferences({
                                      ...db.preferences,
                                      focusBgPreset:
                                        db.preferences.focusBgPreset === 'custom'
                                          ? DEFAULT_FOCUS_BG_PRESET
                                          : db.preferences.focusBgPreset,
                                      focusBgCustomName: undefined,
                                      focusBgCustomMime: undefined,
                                    });
                                  }}
                                  aria-label="Remove custom background"
                                  className="min-h-[38px] min-w-[38px] rounded-lg bg-[#121719] border border-white/[0.1] text-[#929B9B] hover:text-red-400 flex items-center justify-center"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <label className="min-h-[38px] px-3 rounded-lg bg-[#121719] border border-amber-400/40 text-xs font-semibold text-amber-400 hover:bg-amber-400/10 inline-flex items-center gap-1.5 cursor-pointer">
                              <Upload className="w-3.5 h-3.5" />
                              Upload
                              <input
                                type="file"
                                accept="image/*,video/mp4,video/webm,video/quicktime"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!file) return;
                                  if (
                                    !file.type.startsWith('image/') &&
                                    !file.type.startsWith('video/')
                                  ) {
                                    return;
                                  }
                                  if (file.size > 35 * 1024 * 1024) {
                                    return;
                                  }
                                  try {
                                    const optimized = await optimizeCustomWallpaperFile(file);
                                    const updatedAt = new Date().toISOString();
                                    await saveFocusBackgroundBlob({
                                      name: file.name,
                                      mimeType: optimized.mimeType,
                                      data: optimized.data,
                                      updatedAt,
                                    });
                                    setCachedCustomBackground(
                                      optimized.data,
                                      file.name,
                                      optimized.mimeType,
                                      updatedAt
                                    );
                                    onUpdatePreferences({
                                      ...db.preferences,
                                      focusBgPreset: 'custom',
                                      focusBgCustomName: file.name,
                                      focusBgCustomMime: optimized.mimeType,
                                    });
                                  } catch {
                                    // Ignore IndexedDB quota failures gracefully
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>

                        {/* Visual + Orientation Controls */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#0D1012] border border-white/[0.06]">
                            <span className="text-xs text-[#F5F7F7]">Background Softness</span>
                            <div className="flex items-center gap-2">
                              <input
                                type="range"
                                min={15}
                                max={80}
                                step={5}
                                value={db.preferences.focusBgDimPercent ?? 30}
                                aria-label="Focus background dimness"
                                onChange={(e) =>
                                  onUpdatePreferences({
                                    ...db.preferences,
                                    focusBgDimPercent: Number(e.target.value),
                                  })
                                }
                                className="w-20 accent-[#00D68F]"
                              />
                              <span className="text-[11px] font-mono tabular-nums text-[#929B9B] w-8 text-right">
                                {db.preferences.focusBgDimPercent ?? 30}%
                              </span>
                            </div>
                          </div>

                          <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#0D1012] border border-white/[0.06] cursor-pointer">
                            <span className="text-xs text-[#F5F7F7]">Show Current Clock</span>
                            <input
                              type="checkbox"
                              checked={db.preferences.focusShowCurrentClock === true}
                              onChange={(e) =>
                                onUpdatePreferences({
                                  ...db.preferences,
                                  focusShowCurrentClock: e.target.checked,
                                })
                              }
                              className="accent-[#00D68F]"
                            />
                          </label>

                          <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#0D1012] border border-white/[0.06] cursor-pointer">
                            <span className="text-xs text-[#F5F7F7]">Rain Effect</span>
                            <input
                              type="checkbox"
                              checked={rainOn}
                              onChange={(e) =>
                                onUpdatePreferences({
                                  ...db.preferences,
                                  focusRainEffectEnabled: e.target.checked,
                                })
                              }
                              className="accent-[#00D68F] shrink-0"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <div>
                            <label className="block text-[11px] text-[#929B9B] mb-1">
                              Default Screen Orientation
                            </label>
                            <select
                              value={db.preferences.focusOrientationMode ?? 'portrait'}
                              onChange={(e) =>
                                onUpdatePreferences({
                                  ...db.preferences,
                                  focusOrientationMode: e.target.value as
                                    | 'portrait'
                                    | 'landscape'
                                    | 'auto',
                                })
                              }
                              className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                            >
                              <option value="portrait">Vertical (Portrait — Default)</option>
                              <option value="landscape">Horizontal (Desk Clock)</option>
                              <option value="auto">Auto-Rotate (Follow Phone)</option>
                            </select>
                          </div>

                          <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#0D1012] border border-white/[0.06] cursor-pointer self-end min-h-[40px]">
                            <span className="text-xs text-[#F5F7F7]">
                              Auto-Vertical for PDF, Notes &amp; Calc
                            </span>
                            <input
                              type="checkbox"
                              checked={db.preferences.focusAutoPortraitForTools !== false}
                              onChange={(e) =>
                                onUpdatePreferences({
                                  ...db.preferences,
                                  focusAutoPortraitForTools: e.target.checked,
                                })
                              }
                              className="accent-[#00D68F]"
                            />
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 1C. Alerts, Notifications & Sounds */}
                {matchesSection('alerts') && (
                  <div
                    className={`rounded-2xl bg-[#121719] border border-white/[0.08] overflow-hidden ${
                      isSectionOpen('alerts') ? 'md:col-span-2' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection('alerts')}
                      aria-expanded={isSectionOpen('alerts')}
                      className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#00D68F] shrink-0">
                          <Bell className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                            Alerts &amp; Reminders
                          </h3>
                          <p className="text-xs text-[#929B9B] truncate mt-0.5">
                            {alertsSummary}
                          </p>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#929B9B] shrink-0 transition-transform duration-200 ${
                          isSectionOpen('alerts') ? 'rotate-180 text-[#00D68F]' : ''
                        }`}
                      />
                    </button>

                    {isSectionOpen('alerts') && (
                      <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-white/[0.06] space-y-2.5 text-sm">
                        <div className="p-3 rounded-xl bg-[#0D1012] space-y-2.5">
                          <label className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-xs sm:text-sm font-medium text-[#F5F7F7]">
                                Notifications &amp; Live Alerts
                              </div>
                              <div className="text-[11px] text-[#929B9B]">
                                Classes, exam countdowns, hydration breaks &amp; streak alerts.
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
                              className="mt-0.5 accent-[#00D68F]"
                            />
                          </label>

                          {permStates.notifications !== 'granted' &&
                            permStates.notifications !== 'unsupported' && (
                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-xs">
                                <span className="text-[#929B9B]">Notification access needed</span>
                                <button
                                  type="button"
                                  onClick={() => void handleRequestBrowserPermission('notifications')}
                                  className="min-h-[34px] px-3 rounded-lg bg-[#00D68F]/15 border border-[#00D68F]/40 text-[#00D68F] text-[11px] font-semibold"
                                >
                                  Allow
                                </button>
                              </div>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                            <div>
                              <div className="text-xs font-medium text-[#F5F7F7]">
                                Completion Ring
                              </div>
                              <div className="text-[11px] text-[#929B9B]">
                                Sound at 00:00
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
                              className="mt-0.5 accent-[#00D68F]"
                            />
                          </label>

                          <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                            <div>
                              <div className="text-xs font-medium text-[#F5F7F7]">
                                Completion Alert
                              </div>
                              <div className="text-[11px] text-[#929B9B]">
                                Popup notification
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
                              className="mt-0.5 accent-[#00D68F]"
                            />
                          </label>

                          <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                            <div>
                              <div className="text-xs font-medium text-[#F5F7F7]">
                                Completion Vibrate
                              </div>
                              <div className="text-[11px] text-[#929B9B]">
                                Phone vibration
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
                              className="mt-0.5 accent-[#00D68F]"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0D1012] text-xs text-[#F5F7F7]">
                            <span>Eye-rest &amp; breathing prompt after Focus Lock</span>
                            <input
                              type="checkbox"
                              checked={db.vitalPro.settings.focusEyeRestPromptEnabled}
                              onChange={(e) =>
                                onUpdateVitalSettings({
                                  ...db.vitalPro.settings,
                                  focusEyeRestPromptEnabled: e.target.checked,
                                })
                              }
                              className="accent-[#00D68F] shrink-0"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0D1012] text-xs text-[#F5F7F7]">
                            <span>Morning alarm wellness &amp; hydration prompt</span>
                            <input
                              type="checkbox"
                              checked={db.vitalPro.settings.alarmWellnessHookEnabled}
                              onChange={(e) =>
                                onUpdateVitalSettings({
                                  ...db.vitalPro.settings,
                                  alarmWellnessHookEnabled: e.target.checked,
                                })
                              }
                              className="accent-[#00D68F] shrink-0"
                            />
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* GROUP 2: App & Appearance */}
          {hasAnyAppMatch && (
            <section className="space-y-2.5">
              <div className="px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#929B9B]">
                  App &amp; Appearance
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                {/* 2A. Theme & Display */}
                {matchesSection('appearance') && (
                  <div
                    className={`rounded-2xl bg-[#121719] border border-white/[0.08] overflow-hidden ${
                      isSectionOpen('appearance') ? 'md:col-span-2' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection('appearance')}
                      aria-expanded={isSectionOpen('appearance')}
                      className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#00D68F] shrink-0">
                          <Palette className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                            Theme &amp; Display
                          </h3>
                          <p className="text-xs text-[#929B9B] truncate mt-0.5">
                            {appearanceSummary}
                          </p>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#929B9B] shrink-0 transition-transform duration-200 ${
                          isSectionOpen('appearance') ? 'rotate-180 text-[#00D68F]' : ''
                        }`}
                      />
                    </button>

                    {isSectionOpen('appearance') && (
                      <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-white/[0.06] space-y-3">
                        <div className="p-3.5 rounded-xl bg-[#0D1012] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div>
                            <div className="text-sm font-medium text-[#F5F7F7]">
                              App Theme
                            </div>
                            <div className="text-xs text-[#929B9B]">
                              Applies instantly across all screens.
                            </div>
                          </div>
                          <div className="inline-flex flex-wrap gap-1.5">
                            {(['dark', 'light', 'system'] as const).map((mode) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => onUpdateThemeMode(mode)}
                                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold border transition-colors ${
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

                        <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0D1012]">
                          <div>
                            <div className="text-xs font-medium text-[#F5F7F7]">
                              Pure Distraction-Less Mode
                            </div>
                            <div className="text-[11px] text-[#929B9B]">
                              Hides extra home widgets and popup toasts.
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
                            className="mt-0.5 accent-[#00D68F]"
                          />
                        </label>

                        <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0D1012] text-xs text-[#F5F7F7]">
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
                            className="accent-[#00D68F] shrink-0"
                          />
                        </label>

                        {isNativeCapacitor() && (
                          <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0D1012] text-xs text-[#F5F7F7]">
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
                              className="accent-[#00D68F] shrink-0"
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 2B. App & Health Modules */}
                {matchesSection('modules') && (
                  <div
                    className={`rounded-2xl bg-[#121719] border border-white/[0.08] overflow-hidden ${
                      isSectionOpen('modules') ? 'md:col-span-2' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection('modules')}
                      aria-expanded={isSectionOpen('modules')}
                      className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#00D68F] shrink-0">
                          <LayoutGrid className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                            Show / Hide Tools
                          </h3>
                          <p className="text-xs text-[#929B9B] truncate mt-0.5 tabular-nums">
                            {modulesSummary}
                          </p>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#929B9B] shrink-0 transition-transform duration-200 ${
                          isSectionOpen('modules') ? 'rotate-180 text-[#00D68F]' : ''
                        }`}
                      />
                    </button>

                    {isSectionOpen('modules') && (
                      <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-white/[0.06] space-y-6">
                        <p className="text-xs text-[#929B9B]">
                          Show only the tools you use. Nothing is deleted — turn any module back on anytime.
                        </p>

                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-sm font-semibold text-[#F5F7F7]">
                              Main App Sections
                            </h4>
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

                        <div className="space-y-3 pt-4 border-t border-white/[0.06]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-sm font-semibold text-[#F5F7F7]">
                              Rest &amp; Exercise Tools
                            </h4>
                            <span className="text-xs font-mono tabular-nums text-cyan-400">
                              {getEnabledHealthModules(db.vitalPro.settings).size} / {ALL_HEALTH_MODULE_IDS.length} active
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* GROUP 3: Library & Routine */}
          {matchesSection('attendance') && (
            <section className="space-y-2.5">
              <div className="px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#929B9B]">
                  Library &amp; Routine
                </h2>
              </div>

              <div className="rounded-2xl bg-[#121719] border border-white/[0.08] overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('attendance')}
                  aria-expanded={isSectionOpen('attendance')}
                  className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#00D68F] shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                        Library Attendance &amp; Holidays
                      </h3>
                      <p className="text-xs text-[#929B9B] truncate mt-0.5 tabular-nums">
                        {attendanceSummary}
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[#929B9B] shrink-0 transition-transform duration-200 ${
                      isSectionOpen('attendance') ? 'rotate-180 text-[#00D68F]' : ''
                    }`}
                  />
                </button>

                {isSectionOpen('attendance') && (
                  <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-white/[0.06] space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <p className="text-xs text-[#929B9B]">
                        Attendance marks PRESENT immediately on tap. Adjust hour limits and custom names for your routine.
                      </p>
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
                        className="min-h-[36px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7] self-start shrink-0"
                      >
                        Reset to Default (5h / 8h)
                      </button>
                    </div>

                    <div className="space-y-2">
                      <span className="block text-[11px] font-medium text-[#929B9B]">
                        Quick Hour Presets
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

                    <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                      <span className="block text-[11px] font-medium text-[#929B9B]">
                        Custom Category Names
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
                )}
              </div>
            </section>
          )}

          {/* GROUP 4: System & Data (clean quick jump row; Reset lives inside Backup) */}
          {hasAnySystemMatch && (
            <section className="space-y-2.5">
              <div className="px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#929B9B]">
                  System &amp; Data
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {matchesSection('permissions') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveTab('permissions');
                    }}
                    className="w-full min-h-[68px] rounded-2xl bg-[#121719] border border-white/[0.08] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#00D68F] shrink-0">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                          Permissions
                        </h3>
                        <p className="text-xs text-[#929B9B] truncate mt-0.5 tabular-nums">
                          {permissionsSummary}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#929B9B] shrink-0" />
                  </button>
                )}

                {matchesSection('backup') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveTab('backup');
                    }}
                    className="w-full min-h-[68px] rounded-2xl bg-[#121719] border border-white/[0.08] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#00D68F] shrink-0">
                        <Download className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                          Backup &amp; Reset
                        </h3>
                        <p
                          className={`text-xs truncate mt-0.5 tabular-nums ${
                            lastBackupIso ? 'text-[#929B9B]' : 'text-amber-400'
                          }`}
                        >
                          {backupSummary}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#929B9B] shrink-0" />
                  </button>
                )}

                {isSearching && matchesSection('guide') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveTab('guide');
                    }}
                    className="w-full min-h-[68px] rounded-2xl bg-[#121719] border border-white/[0.08] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                        About &amp; User Guide
                      </h3>
                      <p className="text-xs text-[#929B9B] truncate mt-0.5">
                        Offline privacy info &amp; tips
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#929B9B] shrink-0" />
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === 'permissions' && (
        <div className="max-w-3xl space-y-5">
          {/* App Permissions */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#00D68F]" />
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Permissions
              </h2>
            </div>
            {isNativeCapacitor() && (
              <div className="rounded-xl bg-[#0D1012] border border-[#00D68F]/25 p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-[#F5F7F7]">
                  Alarm &amp; Battery Controls
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const status = await openExactAlarmSettings();
                      setSaveMessage(
                        status === 'granted'
                          ? 'Exact Alarms enabled.'
                          : 'Opened Exact Alarm settings.'
                      );
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#121719] border border-white/[0.12] text-xs font-medium text-[#F5F7F7]"
                  >
                    Exact Alarms
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const opened = await openFullScreenIntentSettings();
                      setSaveMessage(
                        opened
                          ? 'Turn ON Full-Screen Alarms.'
                          : 'Managed automatically on this device.'
                      );
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#121719] border border-white/[0.12] text-xs font-medium text-[#F5F7F7]"
                  >
                    Full-Screen Alarm
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await requestIgnoreBatteryOptimizations();
                      setSaveMessage(
                        res === 'already'
                          ? 'Battery limit is already off.'
                          : res === 'opened'
                          ? 'Select Unrestricted battery.'
                          : 'App Info → Battery → Unrestricted.'
                      );
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#121719] border border-white/[0.12] text-xs font-medium text-[#F5F7F7]"
                  >
                    Battery
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await openOverlayPermissionSettings();
                      setSaveMessage(
                        res === 'granted'
                          ? 'Display over apps already enabled.'
                          : res === 'opened'
                          ? 'Enable Display over other apps.'
                          : 'Not required on this device.'
                      );
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#121719] border border-white/[0.12] text-xs font-medium text-[#F5F7F7]"
                  >
                    Display Over Apps
                  </button>
                </div>
              </div>
            )}
            <div className="divide-y divide-white/[0.06]">
              {PERMISSION_ITEMS.map((perm) => {
                const state = permStates[perm.id] || 'checking';
                return (
                  <div key={perm.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F5F7F7]">{perm.name}</p>
                      <p className="text-[11px] text-[#929B9B]">
                        {perm.requiredFor}
                      </p>
                    </div>
                    {state === 'native_only' ? (
                      <span className="text-xs font-medium text-[#00D68F] shrink-0">
                        Active
                      </span>
                    ) : state === 'granted' ? (
                      <span className="text-xs font-medium text-[#00D68F] shrink-0">
                        Allowed
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRequestBrowserPermission(perm.id)}
                        className="min-h-[40px] sm:min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#438BFF] hover:border-[#438BFF] shrink-0"
                      >
                        Allow
                      </button>
                    )}
                  </div>
                );
              })}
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
              <span className="text-[#929B9B]">Last Backup</span>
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
                Export Full Backup
              </button>
              <button
                type="button"
                onClick={handleExportVitalJson}
                className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-cyan-500/40 text-xs font-medium text-cyan-400 inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Health Backup
              </button>
              <button
                type="button"
                onClick={handleExportVitalCsv}
                className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-cyan-500/40 text-xs font-medium text-cyan-400 inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Health CSV
              </button>
              <label className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] inline-flex items-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4 text-[#438BFF]" />
                Restore Backup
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
                  Clear Health Records Only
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
                    Confirm Clear Health Data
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
                <strong className="text-[#F5F7F7]">Private Offline Data:</strong> Your rest, exercise, GPS, sleep, hydration, and study records stay strictly on your device.
              </li>
              <li>
                <strong className="text-[#F5F7F7]">No Hidden Telemetry:</strong> Your study sessions, PDFs, and notes are never uploaded to third-party tracking servers.
              </li>
              <li>
                <strong className="text-[#F5F7F7]">No Device Trapping:</strong> Every Focus Lock screen and Smart Alarm challenge provides an explicit Emergency &amp; Safe Exit path.
              </li>
              <li>
                <strong className="text-[#F5F7F7]">Emergency Calling Preserved:</strong> System phone and emergency calling always remain accessible during Focus Lock sessions.
              </li>
            </ul>
          </div>
        </div>
      )}

      {activeTab === 'guide' && <AboutUserGuideSection />}
    </div>
  );
};
