import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Shield,
  AlarmClock,
  BookOpen,
  Calendar,
  BarChart3,
  Settings,
  UserCheck,
  Calculator,
  Briefcase,
  HeartPulse,
  ListChecks,
  Menu,
  X,
  ChevronLeft,
  Sun,
  Moon,
  CheckSquare,
  ScanLine,
  HelpCircle,
  Heart,
  Zap,
  BellRing,
  Sunrise,
  Droplets,
  Target,
} from 'lucide-react';
import {
  ActiveFocusState,
  AlarmConfiguration,
  AlarmHistory,
  AlarmProSettings,
  AppDatabaseState,
  MorningMissionTask,
  AttendanceSettings,
  CalculationHistoryItem,
  DashboardCardId,
  DisciplineWeights,
  ExamRecord,
  FlashcardItem,
  FocusModeType,
  FocusSession,
  HealthSubSectionId,
  MockTestAttempt,
  NavSection,
  PDFDocumentRecord,
  PDFProgress,
  ScheduledFocusRule,
  StudyNote,
  Subject,
  ThemeMode,
  TimetableEntry,
  UserProfile,
} from './core/types';
import {
  createFocusSessionState,
  evaluateDueScheduledAutoLock,
  focusCompletionRingEngine,
  formatAwayDuration,
  getNextArmedAutoLock,
  loadActiveFocusState,
  markAutoLockKeyHandled,
  pauseForAppSwitchState,
  playFocusTransitionChime,
  reconcileFocusState,
  resumeFromAppSwitchState,
  resumeFromEmergencyBreakState,
  saveActiveFocusState,
  startEmergencyBreakState,
  togglePauseFocusState,
} from './core/focusLockEngine';
import { focusAmbientEngine } from './core/focusAmbientEngine';
import { sleepAudioEngine } from './core/sleepAudioEngine';
import { dispatchBrowserNotification } from './core/notificationEngine';
import {
  cancelAllNativeFocusNotifications,
  cancelNativeSnooze,
  clearNativePendingMission,
  drainPendingNativeAlarmEvents,
  getFocusAlertChannelId,
  getNativePendingMission,
  hasNativeLockScreenAlarmEngine,
  initNativeNotifications,
  isNativeCapacitor,
  sendImmediateNativeNotification,
  stopNativeActiveAlarm,
  syncNativeAlarmSchedules,
  syncNativeFocusSchedule,
  updateOngoingFocusCountdownNotification,
} from './core/nativeNotifications';
import {
  applyNativeFocusDnd,
  cancelNativeFocusNotificationsBridge,
  hideNativeSplashScreen,
  isNativeScreenInteractive,
  registerNativeAppStateListener,
  registerNativeBackButton,
  registerNativeShortcutListener,
  restoreNativeFocusDnd,
  setKeepScreenOn,
  startStrictScreenLock,
  stopNativeAppBlocker,
  stopStrictScreenLock,
  syncNativeAppBlockerState,
  syncNativeStatusBar,
  triggerNativeHaptic,
} from './core/nativeAndroid';
import { ANTI_BYPASS_PACKAGES } from './core/focusHardSecurity';
import { BiometricLockScreen } from './components/BiometricLockScreen';
import {
  clearAllJobDocBlobs,
  createInitialSampleState,
  createInitialVitalProState,
  getCurrentDayOfWeek,
  getTodayDateStr,
  loadDatabase,
  migrateDatabase,
  pruneAlarmHistory30Days,
  pruneFocusSessions30Days,
  saveDatabase,
} from './core/storage';
import { ErrorBoundary } from './core/ErrorBoundary';
import {
  classifyDurationCategory,
  getDayOfWeekFromDateStr,
  getRecordPausedSeconds,
  parseSameDayHHMM,
} from './core/attendanceEngine';
import { getEnabledMainModules } from './core/moduleControls';
import { DashboardView } from './modules/dashboard/DashboardView';
import { FocusLockOverlay } from './modules/focus/FocusLockOverlay';
import { FocusLockView } from './modules/focus/FocusLockView';
import { SmartAlarmView } from './modules/alarm/SmartAlarmView';
import { PdfLibraryView } from './modules/pdf/PdfLibraryView';
import { DocumentScannerView } from './modules/scanner/DocumentScannerView';
import { TimetableView } from './modules/timetable/TimetableView';
import { LibraryAttendanceView } from './modules/attendance/LibraryAttendanceView';
import { CalculatorView } from './modules/calculator/CalculatorView';
import { CalcSpeedMasterView } from './modules/calcspeed/CalcSpeedMasterView';
import { AnalyticsView } from './modules/analytics/AnalyticsView';
import { JobUtilityCenterView } from './modules/jobutility/JobUtilityCenterView';
import { SettingsView } from './modules/settings/SettingsView';
import { HealthHubView } from './modules/vitalpro/HealthHubView';
import { StudyPlanMasterView } from './modules/studyplan/StudyPlanMasterView';
import {
  OfflineIndicator,
  PWAInstallButton,
  PWAUpdateBanner,
} from './components/PWAControls';
import {
  NotificationBellControl,
  NotificationToastBanner,
} from './components/NotificationCenter';
import { useSmartNotifications } from './core/useSmartNotifications';
import {
  FIRST_TIME_GUIDE_KEY,
  FirstTimeGuideModal,
} from './components/FirstTimeGuideModal';
import {
  LEARVEXA_BRAND,
  LearvexaLogo,
  LearvexaSplashScreen,
} from './components/LearvexaBrand';

type NavGroupId = 'overview' | 'daily' | 'practice' | 'library' | 'wellbeing';

const NAV_GROUP_ORDER: Array<{ id: NavGroupId; label: string }> = [
  { id: 'overview', label: '' },
  { id: 'daily', label: 'Daily Study' },
  { id: 'practice', label: 'Practice & Math' },
  { id: 'library', label: 'Library & Tools' },
  { id: 'wellbeing', label: 'Wellness & App' },
];

const MAIN_NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  shortLabel: string;
  group: NavGroupId;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Home', shortLabel: 'Home', group: 'overview', icon: LayoutDashboard },
  { id: 'focus', label: 'Focus Lock', shortLabel: 'Focus', group: 'daily', icon: Shield },
  { id: 'study-plan', label: 'Study Plan Master', shortLabel: 'Plan', group: 'daily', icon: ListChecks },
  { id: 'attendance', label: 'Library Attendance', shortLabel: 'Attend', group: 'daily', icon: UserCheck },
  { id: 'timetable', label: 'Timetable', shortLabel: 'Schedule', group: 'daily', icon: Calendar },
  { id: 'alarm', label: 'Smart Alarm', shortLabel: 'Alarm', group: 'daily', icon: AlarmClock },
  { id: 'calc-speed', label: 'Calc Speed Master', shortLabel: 'Speed Math', group: 'practice', icon: Zap },
  { id: 'omr', label: 'OMR Sheet', shortLabel: 'OMR', group: 'practice', icon: CheckSquare },
  { id: 'analytics', label: 'Study Analytics', shortLabel: 'Stats', group: 'practice', icon: BarChart3 },
  { id: 'calculator', label: 'Calculator', shortLabel: 'Calc', group: 'practice', icon: Calculator },
  { id: 'pdf', label: 'PDF Library', shortLabel: 'Library', group: 'library', icon: BookOpen },
  { id: 'scanner', label: 'Document Scanner', shortLabel: 'Scanner', group: 'library', icon: ScanLine },
  { id: 'job-utility', label: 'Job Utility Center', shortLabel: 'Job Tools', group: 'library', icon: Briefcase },
  { id: 'health', label: 'Rest & Exercise', shortLabel: 'Exercise', group: 'wellbeing', icon: HeartPulse },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', group: 'wellbeing', icon: Settings },
];

interface SnoozedAlarmEntry {
  alarmId: string;
  alarmLabel: string;
  wakeAtMs: number;
  snoozeMinutes: number;
}

const SNOOZE_STORAGE_KEY = 'vyroniq_snooze_queue_v1';
const SNOOZE_COUNTS_STORAGE_KEY = 'vyroniq_snooze_counts_v1';
const NAP_STORAGE_KEY = 'vyroniq_active_nap_ends_ms_v1';
const WAKE_CHECK_STORAGE_KEY = 'vyroniq_wake_check_pending_v1';
const LAST_ALARM_CHECK_KEY = 'vyroniq_alarm_last_check_ms';

export default function App() {
  const [db, setDb] = useState<AppDatabaseState>(() => loadDatabase());
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [healthSubSection, setHealthSubSection] =
    useState<HealthSubSectionId>('dashboard');
  const [analyticsMode, setAnalyticsMode] = useState<
    'discipline' | 'exam' | 'mock-test'
  >('discipline');
  const [examTrackerTab, setExamTrackerTab] = useState<'upcoming' | 'history'>('upcoming');
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [showFirstTimeGuide, setShowFirstTimeGuide] = useState<boolean>(() => {
    try {
      return localStorage.getItem(FIRST_TIME_GUIDE_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const [showSplash, setShowSplash] = useState(true);
  const [resolvedIsDark, setResolvedIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : true
  );

  // Persistent Active Focus Lock Session State (survives reload / app reopen)
  const [activeFocus, setActiveFocus] = useState<ActiveFocusState | null>(() =>
    loadActiveFocusState()
  );
  const [focusFullscreenOpen, setFocusFullscreenOpen] = useState<boolean>(() => {
    const initial = loadActiveFocusState();
    return Boolean(
      initial &&
        (initial.mode === 'Strict' ||
          initial.mode === 'DedicatedKiosk' ||
          initial.emergencyBreak?.active)
    );
  });
  const [lastCompletedFocusReport, setLastCompletedFocusReport] =
    useState<FocusSession | null>(null);
  const [focusCompletionAlert, setFocusCompletionAlert] = useState<{
    sessionId: string;
    subjectName: string;
    studyTarget: string;
    actualMinutes: number;
    mode: FocusModeType;
    ringing: boolean;
  } | null>(null);
  const [focusAwayNotice, setFocusAwayNotice] = useState<string>('');
  const activeFocusRef = useRef<ActiveFocusState | null>(activeFocus);
  activeFocusRef.current = activeFocus;
  // Idempotent Focus Lock lifecycle guard prevents double-trigger / replay on completion or exit
  const focusLifecycleRef = useRef<'idle' | 'focusing' | 'unlocking' | 'completed'>(
    activeFocus ? 'focusing' : 'idle'
  );
  const completedFocusIdsRef = useRef<Set<string>>(new Set());
  const lastFocusEndMsRef = useRef<number>(0);
  const moreSheetRef = useRef<HTMLDivElement | null>(null);
  const moreSheetDragRef = useRef<{ startY: number; deltaY: number; active: boolean } | null>(null);

  useEffect(() => {
    const stopFocusAudio = () => {
      if (document.visibilityState === 'hidden') {
        const curr = activeFocusRef.current;
        if (
          !curr ||
          curr.isPaused ||
          curr.autoPausedAway ||
          curr.mode === 'Strict' ||
          curr.mode === 'DedicatedKiosk'
        ) {
          focusAmbientEngine.stop();
        }
      }
    };
    document.addEventListener('visibilitychange', stopFocusAudio);
    return () => {
      document.removeEventListener('visibilitychange', stopFocusAudio);
      focusCompletionRingEngine.stop();
      focusAmbientEngine.stop();
    };
  }, []);

  // Active Ringing Alarm & Snooze Queue State
  const [ringingAlarm, setRingingAlarm] = useState<AlarmConfiguration | null>(null);
  const [isPreviewRing, setIsPreviewRing] = useState(false);
  const [snoozedAlarms, setSnoozedAlarms] = useState<SnoozedAlarmEntry[]>(() => {
    try {
      const raw = localStorage.getItem(SNOOZE_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const minMs = Date.now() - 10 * 60_000;
      return parsed.filter(
        (s): s is SnoozedAlarmEntry =>
          Boolean(s) &&
          typeof s.alarmId === 'string' &&
          s.alarmId.length > 0 &&
          typeof s.wakeAtMs === 'number' &&
          Number.isFinite(s.wakeAtMs) &&
          s.wakeAtMs > minMs
      );
    } catch {
      return [];
    }
  });
  const [snoozeUsedByAlarmId, setSnoozeUsedByAlarmId] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(SNOOZE_COUNTS_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, number>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const [activeNapEndsAtMs, setActiveNapEndsAtMs] = useState<number | null>(() => {
    try {
      const raw = Number(localStorage.getItem(NAP_STORAGE_KEY) || '0');
      return Number.isFinite(raw) && raw > Date.now() - 120_000 ? raw : null;
    } catch {
      return null;
    }
  });
  const [wakeUpCheckPending, setWakeUpCheckPending] = useState<{
    alarm: AlarmConfiguration;
    expiresAtMs: number;
  } | null>(() => {
    try {
      const raw = localStorage.getItem(WAKE_CHECK_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { alarm?: AlarmConfiguration; expiresAtMs?: number };
      if (parsed?.alarm && typeof parsed.expiresAtMs === 'number' && parsed.expiresAtMs > Date.now() - 180_000) {
        return { alarm: parsed.alarm, expiresAtMs: parsed.expiresAtMs };
      }
      return null;
    } catch {
      return null;
    }
  });
  const [wakeUpCheckNowMs, setWakeUpCheckNowMs] = useState<number>(() => Date.now());
  const [morningBrief, setMorningBrief] = useState<{
    alarmLabel: string;
    dismissedAtMs: number;
    waterLogged: boolean;
  } | null>(() => {
    try {
      const raw = localStorage.getItem('learvexa_pending_mission_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        alarmLabel?: string;
        dismissedAtMs?: number;
        waterLogged?: boolean;
      };
      if (
        typeof parsed?.dismissedAtMs === 'number' &&
        Date.now() - parsed.dismissedAtMs < 6 * 60 * 60_000
      ) {
        return {
          alarmLabel: parsed.alarmLabel || 'Morning Alarm',
          dismissedAtMs: parsed.dismissedAtMs,
          waterLogged: Boolean(parsed.waterLogged),
        };
      }
      return null;
    } catch {
      return null;
    }
  });
  const [missedAlarmNotice, setMissedAlarmNotice] = useState<{
    alarmLabel: string;
    time: string;
  } | null>(null);
  const triggeredAlarmKeysRef = useRef<Set<string>>(new Set());
  const [biometricLocked, setBiometricLocked] = useState<boolean>(
    () => isNativeCapacitor() && Boolean(db.preferences.biometricLockEnabled)
  );
  const lastBgAtMsRef = useRef<number | null>(null);
  const wasStrictLockedRef = useRef<boolean>(false);

  const [storageSaveFailed, setStorageSaveFailed] = useState(false);

  // Persist DB & Active Focus changes locally
  useEffect(() => {
    const ok = saveDatabase(db);
    setStorageSaveFailed(!ok);
  }, [db]);

  const lastFocusSaveSigRef = useRef<string>('');
  useEffect(() => {
    // Only write to localStorage when structural Focus state changes (endsAtMs already keeps wall-clock time across crashes)
    const sig = activeFocus
      ? [
          activeFocus.sessionId,
          activeFocus.mode,
          activeFocus.isRunning ? 1 : 0,
          activeFocus.isPaused ? 1 : 0,
          activeFocus.autoPausedAway ? 1 : 0,
          activeFocus.awayPausedAtMs ?? '',
          activeFocus.endsAtMs ?? '',
          activeFocus.tabSwitches,
          activeFocus.interruptions,
          activeFocus.emergencyBreakUsedCount,
          activeFocus.emergencyBreak?.active ? 1 : 0,
          activeFocus.emergencyBreak?.endsAtMs ?? '',
          activeFocus.totalAwaySeconds ?? 0,
          activeFocus.remainingSeconds === 0 ? 0 : 1,
        ].join('|')
      : 'null';
    if (sig === lastFocusSaveSigRef.current) return;
    lastFocusSaveSigRef.current = sig;
    saveActiveFocusState(activeFocus);
  }, [activeFocus]);

  useEffect(() => {
    try {
      localStorage.setItem(SNOOZE_STORAGE_KEY, JSON.stringify(snoozedAlarms));
    } catch {
      // Ignore storage quota issues
    }
  }, [snoozedAlarms]);

  useEffect(() => {
    try {
      localStorage.setItem(SNOOZE_COUNTS_STORAGE_KEY, JSON.stringify(snoozeUsedByAlarmId));
    } catch {
      // Ignore storage quota issues
    }
  }, [snoozeUsedByAlarmId]);

  useEffect(() => {
    try {
      if (activeNapEndsAtMs !== null) {
        localStorage.setItem(NAP_STORAGE_KEY, String(activeNapEndsAtMs));
      } else {
        localStorage.removeItem(NAP_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota issues
    }
  }, [activeNapEndsAtMs]);

  useEffect(() => {
    try {
      if (wakeUpCheckPending) {
        localStorage.setItem(WAKE_CHECK_STORAGE_KEY, JSON.stringify(wakeUpCheckPending));
      } else {
        localStorage.removeItem(WAKE_CHECK_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota issues
    }
  }, [wakeUpCheckPending]);

  useEffect(() => {
    try {
      if (morningBrief) {
        localStorage.setItem('learvexa_pending_mission_v1', JSON.stringify(morningBrief));
      } else {
        localStorage.removeItem('learvexa_pending_mission_v1');
      }
    } catch {
      // Ignore storage quota issues
    }
  }, [morningBrief]);

  // Keep latest navigation/modal state in refs for Android hardware back button handling
  const navStateRef = useRef({
    activeSection,
    mobileMoreOpen,
    ringingAlarm: Boolean(ringingAlarm),
    focusFullscreenOpen,
  });
  navStateRef.current = {
    activeSection,
    mobileMoreOpen,
    ringingAlarm: Boolean(ringingAlarm),
    focusFullscreenOpen,
  };
  const alarmsRef = useRef<AlarmConfiguration[]>(db.alarms);
  alarmsRef.current = db.alarms;
  const biometricLockEnabledRef = useRef<boolean>(Boolean(db.preferences.biometricLockEnabled));
  biometricLockEnabledRef.current = Boolean(db.preferences.biometricLockEnabled);
  const nativeEventKeysRef = useRef<Set<string>>(new Set());
  const nativeSyncReadyRef = useRef<boolean>(!hasNativeLockScreenAlarmEngine());
  const nativeHandledTodayRef = useRef<Set<string>>(new Set());
  const [nativeSyncTick, setNativeSyncTick] = useState(0);

  const applyPendingNativeAlarmEvents = useRef(async () => {
    const [events, pendingMission] = await Promise.all([
      drainPendingNativeAlarmEvents(),
      getNativePendingMission(),
    ]);
    if (
      pendingMission &&
      Date.now() - pendingMission.dismissedAtMs < 6 * 60 * 60_000
    ) {
      setMorningBrief((prev) =>
        prev && prev.dismissedAtMs >= pendingMission.dismissedAtMs
          ? prev
          : {
              alarmLabel: pendingMission.label || 'Morning Alarm',
              dismissedAtMs: pendingMission.dismissedAtMs,
              waterLogged: false,
            }
      );
      // Clear native pending notification once consumed into in-app durable state
      void clearNativePendingMission();
    }
    if (events.length === 0) return Boolean(pendingMission);

    const today = getTodayDateStr();
    const freshEvents = events.filter((ev) => {
      const key = `${ev.type}_${ev.alarmId}_${ev.timestampMs}`;
      if (nativeEventKeysRef.current.has(key)) return false;
      nativeEventKeysRef.current.add(key);
      return true;
    });
    if (freshEvents.length === 0) return false;

    const dismissedIds = new Set<string>();
    const cancelledSnoozeIds = new Set<string>();
    const snoozeUpdateMap = new Map<string, SnoozedAlarmEntry>();
    const snoozeIncrements: Record<string, number> = {};
    const newHistory: AlarmHistory[] = [];
    let latestDismissedAlarm: AlarmConfiguration | null = null;
    let latestDismissedTimestampMs = 0;
    let stopInAppRing = false;

    for (const ev of freshEvents) {
      const isWakeUpCheckEvent = ev.alarmId.startsWith('wakeup_check_');
      const baseId = ev.alarmId.startsWith('snooze_')
        ? ev.alarmId.slice(7)
        : isWakeUpCheckEvent
        ? ev.alarmId.slice(13)
        : ev.alarmId;
      if (baseId === 'test_lockscreen') continue;

      if (baseId === 'nap_timer') {
        if (ev.type === 'dismissed') {
          setActiveNapEndsAtMs(null);
          stopInAppRing = true;
          dismissedIds.add('nap_timer');
        }
        continue;
      }

      if (isWakeUpCheckEvent && (ev.type === 'dismissed' || ev.type === 'snoozed')) {
        setWakeUpCheckPending((curr) => (curr?.alarm.id === baseId ? null : curr));
      }

      const matched = alarmsRef.current.find((a) => a.id === baseId);
      const cleanLabel = (ev.label || matched?.label || 'Smart Alarm').replace(/\s*\(Snoozed\)\s*$/i, '');
      const eventDateObj = new Date(ev.timestampMs);
      const eventIso = eventDateObj.toISOString();
      const eventDate = `${eventDateObj.getFullYear()}-${String(
        eventDateObj.getMonth() + 1
      ).padStart(2, '0')}-${String(eventDateObj.getDate()).padStart(2, '0')}`;
      if (eventDate === today && ev.type !== 'snooze_cancelled') {
        nativeHandledTodayRef.current.add(baseId);
      }

      if (ev.type === 'snooze_cancelled') {
        cancelledSnoozeIds.add(baseId);
      } else if (ev.type === 'snoozed') {
        const mins = Math.max(1, Number(ev.snoozeMinutes) || matched?.snoozeMinutes || 5);
        const wakeAtMs =
          typeof ev.wakeAtMs === 'number' && ev.wakeAtMs > 0
            ? ev.wakeAtMs
            : ev.timestampMs + mins * 60_000;
        if (wakeAtMs > Date.now() - 120_000) {
          const prevEntry = snoozeUpdateMap.get(baseId);
          if (!prevEntry || wakeAtMs >= prevEntry.wakeAtMs) {
            snoozeUpdateMap.set(baseId, {
              alarmId: baseId,
              alarmLabel: cleanLabel,
              wakeAtMs,
              snoozeMinutes: mins,
            });
          }
        }
        snoozeIncrements[baseId] = (snoozeIncrements[baseId] || 0) + 1;
        stopInAppRing = true;
        newHistory.unshift({
          id: `ah_native_snz_${baseId}_${ev.timestampMs}`,
          alarmId: baseId,
          alarmLabel: cleanLabel,
          triggeredAt: eventIso,
          dismissedAt: eventIso,
          triggeredDate: eventDate,
          snoozedMinutes: mins,
          mathScore: 'Snoozed',
          memoryLevelReached: 0,
          qrVerified: false,
          outcome: 'snoozed',
          isSampleData: false,
        });
      } else if (ev.type === 'dismissed') {
        dismissedIds.add(baseId);
        stopInAppRing = true;
        if (matched && !isWakeUpCheckEvent && ev.timestampMs >= latestDismissedTimestampMs) {
          latestDismissedAlarm = matched;
          latestDismissedTimestampMs = ev.timestampMs;
        }
        newHistory.unshift({
          id: `ah_native_dis_${baseId}_${ev.timestampMs}`,
          alarmId: baseId,
          alarmLabel: cleanLabel,
          triggeredAt: eventIso,
          dismissedAt: eventIso,
          triggeredDate: eventDate,
          mathScore: 'Normal',
          memoryLevelReached: 0,
          qrVerified: false,
          outcome: 'completed',
          isSampleData: false,
        });
      }
    }

    const snoozeUpdates = Array.from(snoozeUpdateMap.values()).filter(
      (u) => !dismissedIds.has(u.alarmId) && !cancelledSnoozeIds.has(u.alarmId)
    );

    if (
      newHistory.length === 0 &&
      snoozeUpdates.length === 0 &&
      dismissedIds.size === 0 &&
      cancelledSnoozeIds.size === 0
    ) {
      return false;
    }

    if (snoozeUpdates.length > 0 || dismissedIds.size > 0 || cancelledSnoozeIds.size > 0) {
      setSnoozedAlarms((prev) => {
        const filtered = prev.filter(
          (s) =>
            !dismissedIds.has(s.alarmId) &&
            !cancelledSnoozeIds.has(s.alarmId) &&
            !snoozeUpdates.some((u) => u.alarmId === s.alarmId)
        );
        return [...filtered, ...snoozeUpdates];
      });
      setSnoozeUsedByAlarmId((prev) => {
        const next = { ...prev };
        for (const [id, inc] of Object.entries(snoozeIncrements)) {
          next[id] = (next[id] || 0) + inc;
        }
        for (const id of dismissedIds) {
          delete next[id];
        }
        for (const id of cancelledSnoozeIds) {
          delete next[id];
        }
        return next;
      });
    }

    if (newHistory.length > 0 || dismissedIds.size > 0) {
      setDb((prev) => {
        const completedCount = newHistory.filter((h) => h.outcome === 'completed').length;
        return {
          ...prev,
          alarms:
            dismissedIds.size > 0
              ? prev.alarms.map((a) =>
                  dismissedIds.has(a.id) && (a.repeatDays.length === 0 || Boolean(a.customDate))
                    ? { ...a, enabled: false }
                    : a
                )
              : prev.alarms,
          alarmHistory: pruneAlarmHistory30Days([...newHistory, ...prev.alarmHistory]),
          analyticsRecords:
            completedCount > 0
              ? recordDailyDelta(prev, { alarmsCompleted: completedCount })
              : prev.analyticsRecords,
        };
      });
    }

    if (stopInAppRing) {
      setRingingAlarm((curr) => {
        if (!curr) return null;
        if (dismissedIds.has(curr.id) || snoozeUpdates.some((u) => u.alarmId === curr.id)) {
          setIsPreviewRing(false);
          return null;
        }
        return curr;
      });
    }

    if (latestDismissedAlarm && (latestDismissedAlarm.wakeUpCheckMinutes ?? 0) > 0) {
      const expiresAtMs =
        latestDismissedTimestampMs + (latestDismissedAlarm.wakeUpCheckMinutes as number) * 60_000;
      if (expiresAtMs > Date.now()) {
        setWakeUpCheckPending({
          alarm: latestDismissedAlarm,
          expiresAtMs,
        });
      }
    }
    if (
      latestDismissedAlarm &&
      !((latestDismissedAlarm.focusOnDismissMinutes ?? 0) > 0) &&
      Date.now() - latestDismissedTimestampMs < 2 * 60 * 60_000
    ) {
      setMorningBrief({
        alarmLabel: latestDismissedAlarm.label || 'Morning Alarm',
        dismissedAtMs: latestDismissedTimestampMs,
        waterLogged: false,
      });
    }

    return true;
  });

  const buildPowerNapAlarm = (nowMs: number): AlarmConfiguration => {
    const nowTime = new Date(nowMs);
    const napHHMM = `${String(nowTime.getHours()).padStart(2, '0')}:${String(
      nowTime.getMinutes()
    ).padStart(2, '0')}`;
    return {
      id: 'nap_timer',
      label: 'Power Nap Done',
      time: napHHMM,
      enabled: true,
      repeatDays: [],
      dismissMethod: 'normal',
      challengesEnabled: false,
      enableMathChallenge: false,
      enableMemoryChallenge: false,
      enableQrChallenge: false,
      difficulty: 'Easy',
      soundId: 'dawn_birdsong_chime',
      vibration: true,
      vibrationMode: 'pulse',
      alertMode: 'sound_vibration',
      volumePercent: 90,
      gradualVolume: true,
      snoozeEnabled: false,
      backupAlarmEnabled: false,
      backupDelayMinutes: 0,
      registeredQrPayload: '',
    };
  };

  const cleanupAlarmSideEffects = (alarmId: string) => {
    void cancelNativeSnooze(alarmId);
    setSnoozedAlarms((prev) => prev.filter((s) => s.alarmId !== alarmId));
    setSnoozeUsedByAlarmId((prev) => {
      const next = { ...prev };
      delete next[alarmId];
      return next;
    });
    setWakeUpCheckPending((curr) => (curr?.alarm.id === alarmId ? null : curr));
    setRingingAlarm((curr) => {
      if (curr?.id === alarmId) {
        void stopNativeActiveAlarm();
        setIsPreviewRing(false);
        return null;
      }
      return curr;
    });
  };

  // Initialize native Android notification channels, splash screen fade, & hardware back button (Capacitor APK only)
  useEffect(() => {
    void initNativeNotifications(({ kind }) => {
      if (kind === 'alarm') {
        setActiveSection('alarm');
      } else if (kind === 'focus' && !navStateRef.current.ringingAlarm) {
        setActiveSection('focus');
      }
    });
    void hideNativeSplashScreen();

    const removeBack = registerNativeBackButton(() => {
      const curr = navStateRef.current;
      const focus = activeFocusRef.current;

      // Never dismiss ringing alarm or Strict/Kiosk Focus Lock via Back button
      if (curr.ringingAlarm) return true;
      if (
        focus &&
        (focus.mode === 'Strict' ||
          focus.mode === 'DedicatedKiosk' ||
          focus.emergencyBreak?.active)
      ) {
        // Close nested in-lock modals/tools first, while always keeping the app sealed
        window.dispatchEvent(new CustomEvent('learvexa:focus-back-intercept', { cancelable: true }));
        return true;
      }
      if (curr.focusFullscreenOpen) {
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
        setFocusFullscreenOpen(false);
        return true;
      }
      if (curr.mobileMoreOpen) {
        setMobileMoreOpen(false);
        return true;
      }
      // Allow active modules (e.g. PDF Reader, nested modals/drawers) to pop back one level first
      const backEvt = new CustomEvent('learvexa:back-intercept', { cancelable: true });
      window.dispatchEvent(backEvt);
      if (backEvt.defaultPrevented) {
        return true;
      }
      if (curr.activeSection !== 'dashboard') {
        setActiveSection('dashboard');
        return true;
      }
      // On Dashboard -> minimize app cleanly so timers/alarms stay alive
      return false;
    });

    const removeShortcuts = registerNativeShortcutListener(({ tab, alarmId, action, skipSplash }) => {
      if (skipSplash) {
        setShowSplash(false);
      }
      if (tab === 'focus') {
        if (!navStateRef.current.ringingAlarm) {
          setActiveSection('focus');
        }
      } else if (tab === 'alarm') {
        setActiveSection('alarm');
        const isWakeUpCheckShortcut = Boolean(alarmId?.startsWith('wakeup_check_'));
        const baseId = alarmId?.startsWith('snooze_')
          ? alarmId.slice(7)
          : isWakeUpCheckShortcut
          ? alarmId!.slice(13)
          : alarmId;
        void applyPendingNativeAlarmEvents.current();
        if (action === 'ring') {
          setShowSplash(false);
          focusCompletionRingEngine.stop();
          focusAmbientEngine.stop();
          sleepAudioEngine.stop();
          void stopNativeActiveAlarm();
          if (isWakeUpCheckShortcut && baseId) {
            setWakeUpCheckPending((curr) => (curr?.alarm.id === baseId ? null : curr));
          }
          if (baseId === 'nap_timer') {
            setActiveNapEndsAtMs(null);
            setIsPreviewRing(false);
            setRingingAlarm(buildPowerNapAlarm(Date.now()));
          } else if (baseId && baseId !== 'test_lockscreen') {
            const currentAlarms = alarmsRef.current;
            const matched = currentAlarms.find((a) => a.id === baseId);
            if (matched) {
              setIsPreviewRing(false);
              setRingingAlarm(matched);
            }
          }
        } else if (action === 'dismissed') {
          setShowSplash(false);
          void stopNativeActiveAlarm();
          void clearNativePendingMission();
          setIsPreviewRing(false);
          setRingingAlarm(null);
          if (isWakeUpCheckShortcut && baseId) {
            setWakeUpCheckPending((curr) => (curr?.alarm.id === baseId ? null : curr));
          }
          if (baseId === 'nap_timer') {
            setActiveNapEndsAtMs(null);
          } else if (baseId !== 'test_lockscreen' && !isWakeUpCheckShortcut) {
            const matched = baseId
              ? alarmsRef.current.find((a) => a.id === baseId)
              : undefined;
            setMorningBrief((prev) =>
              prev && Date.now() - prev.dismissedAtMs < 60_000
                ? prev
                : {
                    alarmLabel: matched?.label || 'Morning Alarm',
                    dismissedAtMs: Date.now(),
                    waterLogged: false,
                  }
            );
          }
        } else if (action === 'snoozed') {
          void stopNativeActiveAlarm();
          setIsPreviewRing(false);
          setRingingAlarm(null);
          if (isWakeUpCheckShortcut && baseId) {
            setWakeUpCheckPending((curr) => (curr?.alarm.id === baseId ? null : curr));
          }
        }
      } else if (tab === 'notes') {
        if (!navStateRef.current.ringingAlarm) {
          setActiveSection('pdf');
        }
      }
    });

    const removeAppState = registerNativeAppStateListener((isActive) => {
      if (!isActive) {
        lastBgAtMsRef.current = Date.now();
      } else {
        void applyPendingNativeAlarmEvents.current();
        const bgMs = lastBgAtMsRef.current;
        lastBgAtMsRef.current = null;
        if (
          bgMs &&
          Date.now() - bgMs > 10_000 &&
          biometricLockEnabledRef.current &&
          !navStateRef.current.ringingAlarm
        ) {
          setBiometricLocked(true);
        }
      }
    });

    // Drain any outside Stop/Snooze events immediately on cold start before native sync runs
    void applyPendingNativeAlarmEvents.current().finally(() => {
      nativeSyncReadyRef.current = true;
      setNativeSyncTick((t) => t + 1);
    });

    return () => {
      removeBack();
      removeShortcuts();
      removeAppState();
    };
  }, []);

  // Keep native Android exact alarm, snooze & Power Nap schedules synced for background / screen-off delivery
  useEffect(() => {
    if (!nativeSyncReadyRef.current) return;
    void syncNativeAlarmSchedules(
      db.alarms,
      snoozedAlarms,
      db.preferences.notificationsEnabled,
      activeNapEndsAtMs,
      snoozeUsedByAlarmId,
      wakeUpCheckPending
    );
  }, [db.alarms, snoozedAlarms, activeNapEndsAtMs, db.preferences.notificationsEnabled, snoozeUsedByAlarmId, wakeUpCheckPending, nativeSyncTick]);

  // Keep native Android Focus Lock completion / break-end notification synced for background / screen-off delivery
  useEffect(() => {
    const subjectName = activeFocus
      ? db.subjects.find((s) => s.id === activeFocus.subjectId)?.name || 'General Study'
      : 'General Study';
    const focusNotifEnabled =
      db.preferences.notificationsEnabled &&
      db.preferences.focusCompletionNotification !== false;
    void syncNativeFocusSchedule(activeFocus, subjectName, focusNotifEnabled);
  }, [
    activeFocus?.sessionId,
    activeFocus?.subjectId,
    activeFocus?.studyTarget,
    activeFocus?.plannedMinutes,
    activeFocus?.isRunning,
    activeFocus?.isPaused,
    activeFocus?.autoPausedAway,
    activeFocus?.endsAtMs,
    activeFocus?.emergencyBreak?.active,
    activeFocus?.emergencyBreak?.endsAtMs,
    db.subjects,
    db.preferences.notificationsEnabled,
    db.preferences.focusCompletionNotification,
  ]);

  // Keep native Android Screen Pinning + DND mode synced while Strict / DedicatedKiosk Focus Lock is engaged.
  // Always restores saved DND when no Strict/Kiosk session is active (including on app reopen after a crash).
  useEffect(() => {
    const isStrictActive = Boolean(
      activeFocus &&
        (activeFocus.mode === 'Strict' || activeFocus.mode === 'DedicatedKiosk')
    );
    let deferredStopTimer: number | null = null;
    if (isStrictActive && activeFocus) {
      wasStrictLockedRef.current = true;
      void startStrictScreenLock();
      void applyNativeFocusDnd(
        activeFocus.mode === 'DedicatedKiosk' ? 'kiosk' : 'strict'
      );
    } else {
      void restoreNativeFocusDnd();
      if (wasStrictLockedRef.current) {
        wasStrictLockedRef.current = false;
        // Defer Screen Pinning release by one short beat so React finishes presenting the
        // completion screen without stalling the Android UI thread right after screen wakeup.
        deferredStopTimer = window.setTimeout(() => {
          deferredStopTimer = null;
          void stopStrictScreenLock();
        }, 120);
      }
    }
    return () => {
      if (deferredStopTimer !== null) {
        window.clearTimeout(deferredStopTimer);
      }
      if (isStrictActive && wasStrictLockedRef.current) {
        wasStrictLockedRef.current = false;
        void restoreNativeFocusDnd();
        void stopStrictScreenLock();
      }
    };
  }, [activeFocus?.sessionId, activeFocus?.mode]);

  // Keep latest remaining seconds & exact endsAtMs accessible inside visibilitychange sync without re-running every tick
  const blockerRemainingSecRef = useRef<number>(0);
  const blockerEndsAtMsRef = useRef<number | null>(null);
  blockerRemainingSecRef.current = activeFocus?.remainingSeconds ?? 0;
  blockerEndsAtMsRef.current = activeFocus?.endsAtMs ?? null;

  // Sync native Android App Blocker + optional Anti-Bypass Guard with active Focus timer lifecycle
  const blockerEnabledPref = Boolean(db.preferences.focusAppBlockerEnabled);
  const antiBypassPref = Boolean(db.preferences.focusAntiBypassGuard);
  const blockedPackagesKey = (db.preferences.focusBlockedAppPackages || []).join(',');
  useEffect(() => {
    const userPackages = blockedPackagesKey
      ? blockedPackagesKey.split(',').filter(Boolean)
      : [];
    const sessionRunningUnpaused = Boolean(
      activeFocus &&
        activeFocus.isRunning &&
        !activeFocus.isPaused &&
        !activeFocus.autoPausedAway &&
        !activeFocus.emergencyBreak?.active
    );
    const includeUserApps =
      sessionRunningUnpaused &&
      activeFocus?.mode === 'Normal' &&
      blockerEnabledPref &&
      userPackages.length > 0;
    const includeAntiBypass = sessionRunningUnpaused && antiBypassPref;
    const effectivePackages = Array.from(
      new Set([
        ...(includeUserApps ? userPackages : []),
        ...(includeAntiBypass ? ANTI_BYPASS_PACKAGES : []),
      ])
    );
    const blockerActive = effectivePackages.length > 0;

    const pushBlockerState = () => {
      const endsAtMs = blockerActive
        ? blockerEndsAtMsRef.current && blockerEndsAtMsRef.current > Date.now()
          ? blockerEndsAtMsRef.current
          : Date.now() + Math.max(1, blockerRemainingSecRef.current) * 1000
        : 0;
      if (blockerActive) {
        void syncNativeAppBlockerState({
          enabled: true,
          active: true,
          endsAtMs,
          blockedPackages: effectivePackages,
        });
      } else {
        void syncNativeAppBlockerState({
          enabled: blockerEnabledPref || antiBypassPref,
          active: false,
          endsAtMs: 0,
          blockedPackages: userPackages,
        });
      }
    };

    pushBlockerState();

    const onVisibilitySync = () => {
      if (document.visibilityState === 'visible') {
        pushBlockerState();
      }
    };
    document.addEventListener('visibilitychange', onVisibilitySync);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilitySync);
    };
  }, [
    activeFocus?.sessionId,
    activeFocus?.mode,
    activeFocus?.isRunning,
    activeFocus?.isPaused,
    activeFocus?.autoPausedAway,
    activeFocus?.emergencyBreak?.active,
    activeFocus?.endsAtMs,
    blockerEnabledPref,
    antiBypassPref,
    blockedPackagesKey,
  ]);

  // Safety teardown only on true app unmount
  useEffect(() => {
    return () => {
      void stopNativeAppBlocker();
    };
  }, []);

  // Keep screen awake while Focus Lock timer is running (respects Settings preference)
  useEffect(() => {
    const shouldKeepAwake =
      Boolean(activeFocus?.isRunning && !activeFocus?.isPaused && !activeFocus?.autoPausedAway) &&
      db.preferences.keepScreenOnDuringFocus !== false;
    void setKeepScreenOn(shouldKeepAwake);
    const onVisRestore = () => {
      if (shouldKeepAwake && document.visibilityState === 'visible') {
        void setKeepScreenOn(true);
      }
    };
    document.addEventListener('visibilitychange', onVisRestore);
    return () => {
      document.removeEventListener('visibilitychange', onVisRestore);
      if (shouldKeepAwake) {
        void setKeepScreenOn(false);
      }
    };
  }, [
    activeFocus?.isRunning,
    activeFocus?.isPaused,
    activeFocus?.autoPausedAway,
    db.preferences.keepScreenOnDuringFocus,
  ]);

  // Silent ongoing live Focus countdown notification in Android status shade (updates every 30s)
  useEffect(() => {
    const subjectName = activeFocus
      ? db.subjects.find((s) => s.id === activeFocus.subjectId)?.name || 'General Study'
      : 'General Study';
    const enabled = db.preferences.notificationsEnabled;

    void updateOngoingFocusCountdownNotification(activeFocus, subjectName, enabled);
    if (!activeFocus || !enabled || !activeFocus.isRunning || activeFocus.isPaused) {
      return;
    }

    const id = window.setInterval(() => {
      const curr = activeFocusRef.current;
      const subj = curr
        ? db.subjects.find((s) => s.id === curr.subjectId)?.name || 'General Study'
        : 'General Study';
      void updateOngoingFocusCountdownNotification(curr, subj, enabled);
    }, 30_000);
    return () => clearInterval(id);
  }, [
    activeFocus?.sessionId,
    activeFocus?.subjectId,
    activeFocus?.isRunning,
    activeFocus?.isPaused,
    activeFocus?.autoPausedAway,
    activeFocus?.emergencyBreak?.active,
    db.subjects,
    db.preferences.notificationsEnabled,
  ]);

  // Synchronize light/dark/system theme class on <html> and native Android status bar
  useEffect(() => {
    const applyTheme = () => {
      const mode = db.vitalPro.themeMode;
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const isDark = mode === 'system' ? Boolean(prefersDark) : mode !== 'light';
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.style.backgroundColor = isDark ? '#06080B' : '#F6F8FB';
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
      setResolvedIsDark(isDark);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', isDark ? '#06080B' : '#F6F8FB');
      }
      void syncNativeStatusBar(isDark);
    };

    applyTheme();
    if (db.vitalPro.themeMode !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [db.vitalPro.themeMode]);

  const handleSetThemeMode = (themeMode: ThemeMode) => {
    setDb((prev) => ({
      ...prev,
      vitalPro: {
        ...prev.vitalPro,
        themeMode,
      },
    }));
  };

  // Helper to update today's AnalyticsRecord when real activity occurs
  const recordDailyDelta = (
    prev: AppDatabaseState,
    delta: {
      studyMinutes?: number;
      completedSessions?: number;
      interruptedSessions?: number;
      pdfPagesRead?: number;
      alarmsCompleted?: number;
    }
  ): AppDatabaseState['analyticsRecords'] => {
    const today = getTodayDateStr();
    const list = [...prev.analyticsRecords];
    const idx = list.findIndex((r) => r.date === today);
    if (idx >= 0) {
      const existing = list[idx];
      list[idx] = {
        ...existing,
        studyMinutes: existing.studyMinutes + (delta.studyMinutes || 0),
        completedSessions:
          existing.completedSessions + (delta.completedSessions || 0),
        interruptedSessions:
          existing.interruptedSessions + (delta.interruptedSessions || 0),
        pdfPagesRead: existing.pdfPagesRead + (delta.pdfPagesRead || 0),
        alarmsCompleted: existing.alarmsCompleted + (delta.alarmsCompleted || 0),
        isSampleData: false,
      };
    } else {
      list.push({
        date: today,
        studyMinutes: delta.studyMinutes || 0,
        completedSessions: delta.completedSessions || 0,
        interruptedSessions: delta.interruptedSessions || 0,
        pdfPagesRead: delta.pdfPagesRead || 0,
        alarmsCompleted: delta.alarmsCompleted || 0,
        isSampleData: false,
      });
    }
    return list;
  };

  // Wall-clock Focus Countdown + Automatic Emergency Break Resume
  useEffect(() => {
    if (!activeFocus) return;
    const tickFocus = () => {
      const prev = activeFocusRef.current;
      if (!prev) return;
      const { nextState, event } = reconcileFocusState(prev, Date.now());
      if (nextState === prev) return;
      activeFocusRef.current = nextState;
      setActiveFocus(nextState);
      if (event === 'break_ended_resumed') {
        playFocusTransitionChime('resume');
        setFocusFullscreenOpen(true);
        if (
          nextState.mode === 'Strict' ||
          nextState.mode === 'DedicatedKiosk' ||
          db.preferences.focusFullscreenPreferred !== false
        ) {
          try {
            document.documentElement.requestFullscreen?.().catch(() => {});
          } catch {
            // Ignore iframe fullscreen restrictions
          }
        }
      }
    };
    const timer = window.setInterval(tickFocus, 1000);
    const onFocusVisibility = () => {
      if (document.visibilityState === 'visible') {
        tickFocus();
      }
    };
    document.addEventListener('visibilitychange', onFocusVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onFocusVisibility);
    };
  }, [activeFocus !== null, db.preferences.focusFullscreenPreferred]);

  // Auto-finalize Focus session when countdown hits 0
  useEffect(() => {
    if (
      activeFocus &&
      !activeFocus.emergencyBreak?.active &&
      !activeFocus.autoPausedAway &&
      !activeFocus.isRunning &&
      activeFocus.remainingSeconds === 0
    ) {
      handleCompleteFocusSession(undefined, { triggeredByTimerEnd: true });
    }
  }, [
    activeFocus?.remainingSeconds,
    activeFocus?.isRunning,
    activeFocus?.emergencyBreak?.active,
    activeFocus?.autoPausedAway,
  ]);

  // Strict / Kiosk App-Switch Auto-Pause & Auto-Resume (no fake study minutes while away)
  useEffect(() => {
    const resumeIfAway = () => {
      const curr = activeFocusRef.current;
      if (!curr || !curr.autoPausedAway || curr.emergencyBreak?.active) return;

      const { nextState, awaySeconds } = resumeFromAppSwitchState(curr, Date.now());
      activeFocusRef.current = nextState;
      setActiveFocus(nextState);
      if (awaySeconds >= 2) {
        setFocusAwayNotice(
          `App switch detected — timer auto-paused for ${formatAwayDuration(
            awaySeconds
          )} while you were away and resumed automatically.`
        );
        playFocusTransitionChime('resume');
      }
    };

    let cancelled = false;
    const pauseIfStrictAway = async () => {
      const curr = activeFocusRef.current;
      if (!curr) return;
      const isStrict = curr.mode === 'Strict' || curr.mode === 'DedicatedKiosk';
      if (
        db.preferences.focusAutoPauseOnSwitch === false ||
        !isStrict ||
        curr.emergencyBreak?.active ||
        !curr.isRunning ||
        curr.isPaused ||
        curr.autoPausedAway
      ) {
        return;
      }

      // On Android, turning the screen OFF (Power button / screen timeout) triggers
      // visibilityState === 'hidden' just like switching apps. Check PowerManager.isInteractive()
      // so long 1-2h screen-off study timers keep running undisturbed and fire their exact alarm.
      if (isNativeCapacitor()) {
        // Wait briefly so Android's PowerManager.isInteractive() finishes transitioning
        // to false after a Power-button screen-off fade instead of falsely auto-pausing.
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, 280);
        });
        if (cancelled) return;
        const interactive = await isNativeScreenInteractive();
        if (cancelled || !interactive) return;
        if (document.visibilityState !== 'hidden') return;
        const latest = activeFocusRef.current;
        if (
          !latest ||
          latest.sessionId !== curr.sessionId ||
          latest.emergencyBreak?.active ||
          !latest.isRunning ||
          latest.isPaused ||
          latest.autoPausedAway
        ) {
          return;
        }
        const pausedState = pauseForAppSwitchState(latest, Date.now());
        activeFocusRef.current = pausedState;
        saveActiveFocusState(pausedState);
        setActiveFocus(pausedState);
        return;
      }

      const pausedState = pauseForAppSwitchState(curr, Date.now());
      activeFocusRef.current = pausedState;
      saveActiveFocusState(pausedState);
      setActiveFocus(pausedState);
    };

    // Recover gracefully if user returned by reopening the app after an away auto-pause
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      activeFocusRef.current?.autoPausedAway
    ) {
      resumeIfAway();
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void pauseIfStrictAway();
      } else if (document.visibilityState === 'visible') {
        resumeIfAway();
      }
    };

    const onPageHide = () => {
      void pauseIfStrictAway();
    };

    const onPageShow = () => {
      if (document.visibilityState === 'visible') {
        resumeIfAway();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [db.preferences.focusAutoPauseOnSwitch]);

  const hasActiveFocus = activeFocus !== null;
  // Automatic Scheduled Time Focus Lock Watcher (auto-opens & locks entire app at set times)
  useEffect(() => {
    const checkSchedules = () => {
      if (activeFocusRef.current || navStateRef.current.ringingAlarm) return;
      const due = evaluateDueScheduledAutoLock(db, Date.now());
      if (!due) return;

      markAutoLockKeyHandled(due.triggerKey);
      focusCompletionRingEngine.stop();
      focusCompletionRingEngine.unlock();
      focusAmbientEngine.stop();
      focusLifecycleRef.current = 'focusing';
      setFocusCompletionAlert(null);
      const nextSession = createFocusSessionState({
        subjectId: due.subjectId,
        studyTarget: due.studyTarget,
        mode: due.mode,
        plannedMinutes: due.plannedMinutes,
        remainingSecondsOverride: due.remainingSeconds,
        scheduledRuleId: due.triggerKey,
        allowPdfInsideLock: due.allowPdfInsideLock,
        maxEmergencyBreaks: db.preferences.focusMaxEmergencyBreaks ?? 2,
      });

      activeFocusRef.current = nextSession;
      setActiveFocus(nextSession);
      setFocusFullscreenOpen(true);
      setActiveSection('focus');
      playFocusTransitionChime('lock');

      if (
        due.mode === 'Strict' ||
        due.mode === 'DedicatedKiosk' ||
        due.autoFullscreen ||
        db.preferences.focusFullscreenPreferred !== false
      ) {
        try {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } catch {
          // Ignore iframe fullscreen restrictions
        }
      }
    };

    checkSchedules();
    const interval = window.setInterval(checkSchedules, 2000);
    const onVisCheck = () => {
      if (document.visibilityState === 'visible') checkSchedules();
    };
    document.addEventListener('visibilitychange', onVisCheck);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisCheck);
    };
  }, [
    hasActiveFocus,
    db.focusSchedules,
    db.timetable,
    db.preferences.focusAutoLockTimetable,
    db.preferences.focusFullscreenPreferred,
  ]);

  const dispatchWakeNotification = (alarm: AlarmConfiguration) => {
    if (!db.preferences.notificationsEnabled) return;
    if (isNativeCapacitor()) {
      if (document.visibilityState === 'visible') return;
      void sendImmediateNativeNotification(
        `LEARVEXA Smart Alarm · ${alarm.label}`,
        `Scheduled for ${alarm.time}. Open LEARVEXA to complete or snooze.`,
        'learvexa_alarms_v1',
        `wake_${alarm.id}_${alarm.time}`,
        { kind: 'alarm', alarmId: alarm.id }
      );
      return;
    }
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(`LEARVEXA Smart Alarm · ${alarm.label}`, {
          body: `Scheduled for ${alarm.time}. Open LEARVEXA to complete or snooze.`,
          icon: '/pwa-192x192.png',
          badge: '/icon.svg',
        });
      } catch {
        // Ignore notification errors inside restricted frames
      }
    }
  };

  // Detect missed alarms that occurred while tab/app was closed earlier today
  useEffect(() => {
    const checkMissedAlarms = () => {
      const nowMs = Date.now();
      const today = getTodayDateStr();
      const todayDay = getCurrentDayOfWeek();
      let lastCheckRaw = 0;
      try {
        lastCheckRaw = Number(localStorage.getItem(LAST_ALARM_CHECK_KEY) || '0') || 0;
        localStorage.setItem(LAST_ALARM_CHECK_KEY, String(nowMs));
      } catch {
        // Ignore storage quota / access errors
      }

      if (!lastCheckRaw || nowMs - lastCheckRaw < 120_000) return;

      const startOfToday = new Date(`${today}T00:00:00`).getTime();
      const windowStart = Math.max(startOfToday, lastCheckRaw);

      setDb((prev) => {
        const missedEntries: AlarmHistory[] = [];
        for (const alarm of prev.alarms) {
          if (!alarm.enabled) continue;
          if (alarm.customDate) {
            if (alarm.customDate !== today) continue;
          } else if (alarm.repeatDays.length > 0 && !alarm.repeatDays.includes(todayDay)) {
            continue;
          }

          const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((alarm.time || '').trim());
          if (!timeMatch) continue;
          const hh = Number(timeMatch[1]);
          const mm = Number(timeMatch[2]);
          const scheduledDate = new Date(`${today}T00:00:00`);
          scheduledDate.setHours(hh, mm, 0, 0);
          const scheduledMs = scheduledDate.getTime();

          if (scheduledMs >= windowStart && scheduledMs <= nowMs - 120_000) {
            const handledOutside = nativeHandledTodayRef.current.has(alarm.id);
            const alreadyLoggedToday =
              handledOutside ||
              prev.alarmHistory.some((h) => {
                if (h.alarmId !== alarm.id) return false;
                if (h.triggeredDate) return h.triggeredDate === today;
                const d = new Date(h.triggeredAt);
                if (Number.isNaN(d.getTime())) return false;
                const localKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
                  2,
                  '0'
                )}-${String(d.getDate()).padStart(2, '0')}`;
                return localKey === today;
              });
            if (!alreadyLoggedToday) {
              missedEntries.push({
                id: `ah_miss_${alarm.id}_${scheduledMs}`,
                alarmId: alarm.id,
                alarmLabel: alarm.label,
                triggeredAt: scheduledDate.toISOString(),
                dismissedAt: new Date(nowMs).toISOString(),
                triggeredDate: today,
                mathScore: 'Missed',
                memoryLevelReached: 0,
                qrVerified: false,
                outcome: 'missed',
                isSampleData: false,
              });
            }
          }
        }
        if (missedEntries.length === 0) return prev;
        const newestMissed = missedEntries[0];
        const matchedAlarm = prev.alarms.find((a) => a.id === newestMissed.alarmId);
        const nextNotice = {
          alarmLabel: newestMissed.alarmLabel || 'Morning Alarm',
          time: matchedAlarm?.time || '',
        };
        queueMicrotask(() => {
          setMissedAlarmNotice((curr) =>
            curr &&
            curr.alarmLabel === nextNotice.alarmLabel &&
            curr.time === nextNotice.time
              ? curr
              : nextNotice
          );
        });
        return {
          ...prev,
          alarmHistory: pruneAlarmHistory30Days([...missedEntries, ...prev.alarmHistory]),
        };
      });
    };

    const runCheck = () => {
      if (hasNativeLockScreenAlarmEngine()) {
        void applyPendingNativeAlarmEvents.current().finally(() => {
          checkMissedAlarms();
        });
      } else {
        checkMissedAlarms();
      }
    };

    runCheck();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        runCheck();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Live Smart Alarm + Snooze Queue watcher while app is open
  useEffect(() => {
    const checkAlarms = () => {
      const nowMs = Date.now();
      if (nativeSyncReadyRef.current) {
        try {
          localStorage.setItem(LAST_ALARM_CHECK_KEY, String(nowMs));
        } catch {
          // Ignore storage quota / access errors
        }
      }
      if (ringingAlarm) return;

      // When the native Android lock-screen alarm engine (LearvexaAlarm) is active with
      // notifications enabled, it already rings scheduled, snoozed & nap alarms outside the
      // WebView — skip duplicate in-app ringing.
      const nativeHandlesScheduledAlarms =
        hasNativeLockScreenAlarmEngine() && db.preferences.notificationsEnabled;

      // Wait 45s before clearing overdue native nap/snooze entries so JS state never races ahead
      // of OS AlarmManager delivery and cancels an imminent PendingIntent during sync.
      const nativeGraceThresholdMs = nativeHandlesScheduledAlarms ? nowMs - 45_000 : nowMs;

      // 0. Check Power Nap completion timer
      if (activeNapEndsAtMs !== null && activeNapEndsAtMs <= nativeGraceThresholdMs) {
        const napAlarm = buildPowerNapAlarm(nowMs);
        setActiveNapEndsAtMs(null);
        if (!nativeHandlesScheduledAlarms) {
          sleepAudioEngine.stop();
          setIsPreviewRing(false);
          setRingingAlarm(napAlarm);
          setActiveSection('alarm');
          dispatchWakeNotification(napAlarm);
          return;
        }
      }

      // 0b. Check Wake-Up Check expiration (re-rings alarm if user fell back asleep)
      if (wakeUpCheckPending && wakeUpCheckPending.expiresAtMs <= nativeGraceThresholdMs) {
        const reRingAlarm = wakeUpCheckPending.alarm;
        setWakeUpCheckPending(null);
        if (!nativeHandlesScheduledAlarms) {
          sleepAudioEngine.stop();
          setIsPreviewRing(false);
          setRingingAlarm(reRingAlarm);
          setActiveSection('alarm');
          dispatchWakeNotification(reRingAlarm);
          return;
        }
      }

      // 1. Check due snoozed alarms first
      const dueSnooze = snoozedAlarms.find((s) => s.wakeAtMs <= nativeGraceThresholdMs);
      if (dueSnooze) {
        const matched = db.alarms.find((a) => a.id === dueSnooze.alarmId);
        setSnoozedAlarms((prev) => prev.filter((s) => s.alarmId !== dueSnooze.alarmId));
        if (matched && !nativeHandlesScheduledAlarms) {
          sleepAudioEngine.stop();
          setIsPreviewRing(false);
          setRingingAlarm(matched);
          setActiveSection('alarm');
          dispatchWakeNotification(matched);
          return;
        }
      }

      // 2. Check scheduled alarms for current minute (prune stale previous-day keys at midnight)
      const now = new Date(nowMs);
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const todayDate = getTodayDateStr();
      const todayDay = getCurrentDayOfWeek();
      if (triggeredAlarmKeysRef.current.size > 40) {
        for (const k of Array.from(triggeredAlarmKeysRef.current)) {
          if (!k.startsWith(`${todayDate}_`)) {
            triggeredAlarmKeysRef.current.delete(k);
          }
        }
      }

      const due = db.alarms.find((a) => {
        if (!a.enabled || a.time !== hhmm) return false;
        if (a.customDate) {
          if (a.customDate !== todayDate) return false;
        } else if (a.repeatDays.length > 0 && !a.repeatDays.includes(todayDay)) {
          return false;
        }
        return !triggeredAlarmKeysRef.current.has(`${todayDate}_${hhmm}_${a.id}`);
      });

      if (due) {
        triggeredAlarmKeysRef.current.add(`${todayDate}_${hhmm}_${due.id}`);
        if (!nativeHandlesScheduledAlarms) {
          sleepAudioEngine.stop();
          setIsPreviewRing(false);
          setRingingAlarm(due);
          setActiveSection('alarm');
          dispatchWakeNotification(due);
        }
      }
    };
    checkAlarms();
    const interval = window.setInterval(checkAlarms, 1500);
    const onAlarmVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkAlarms();
      }
    };
    document.addEventListener('visibilitychange', onAlarmVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onAlarmVisibility);
    };
  }, [
    db.alarms,
    db.preferences.notificationsEnabled,
    ringingAlarm,
    snoozedAlarms,
    activeNapEndsAtMs,
    wakeUpCheckPending,
  ]);

  useEffect(() => {
    if (!wakeUpCheckPending) return;
    setWakeUpCheckNowMs(Date.now());
    const id = window.setInterval(() => setWakeUpCheckNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [wakeUpCheckPending]);

  const handleStartFocusSession = (config: {
    subjectId: string;
    studyTarget: string;
    mode: FocusModeType;
    plannedMinutes: number;
    remainingSecondsOverride?: number;
    allowPdfInsideLock?: boolean;
  }) => {
    void triggerNativeHaptic('LIGHT');
    focusCompletionRingEngine.stop();
    focusCompletionRingEngine.unlock();
    focusAmbientEngine.stop();
    focusLifecycleRef.current = 'focusing';
    lastFocusEndMsRef.current = 0;
    setFocusCompletionAlert(null);
    playFocusTransitionChime('lock');
    setLastCompletedFocusReport(null);
    setFocusAwayNotice('');
    setActiveFocus(
      createFocusSessionState({
        ...config,
        maxEmergencyBreaks: db.preferences.focusMaxEmergencyBreaks ?? 2,
      })
    );
    setFocusFullscreenOpen(true);
  };

  const handleDismissFocusCompletionAlert = () => {
    focusCompletionRingEngine.stop();
    void cancelAllNativeFocusNotifications();
    void cancelNativeFocusNotificationsBridge();
    focusLifecycleRef.current = 'idle';
    setFocusCompletionAlert(null);
  };

  const handleCompleteFocusSession = (
    notes?: string,
    options?: { triggeredByTimerEnd?: boolean }
  ) => {
    const currFocus = activeFocusRef.current;
    if (!currFocus) return;
    const nowMs = Date.now();
    // Idempotent guard + short debounce window prevents double-trigger / ghost completion rings
    if (
      focusLifecycleRef.current === 'unlocking' ||
      focusLifecycleRef.current === 'completed' ||
      completedFocusIdsRef.current.has(currFocus.sessionId) ||
      nowMs - lastFocusEndMsRef.current < 2500
    ) {
      return;
    }
    focusLifecycleRef.current = 'unlocking';
    completedFocusIdsRef.current.add(currFocus.sessionId);
    lastFocusEndMsRef.current = nowMs;

    // Immediately stop ambient audio & restore DND before firing completion alert/tone
    // so Strict/Kiosk DND never silences the completion sound.
    focusAmbientEngine.stop();
    focusCompletionRingEngine.stop();
    void restoreNativeFocusDnd();
    if (currFocus.scheduledRuleId) {
      markAutoLockKeyHandled(currFocus.scheduledRuleId);
    }
    const elapsedSeconds = Math.max(
      0,
      (currFocus.initialRemainingSeconds ?? currFocus.plannedMinutes * 60) -
        currFocus.remainingSeconds
    );
    const actualMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
    const subjectName =
      db.subjects.find((s) => s.id === currFocus.subjectId)?.name || 'General Study';
    const awayNote =
      currFocus.tabSwitches > 0
        ? `App switches: ${currFocus.tabSwitches} (${formatAwayDuration(
            currFocus.totalAwaySeconds || 0
          )} auto-paused)`
        : '';
    const mergedNotes = [notes, awayNote].filter(Boolean).join(' · ') || undefined;
    const newSession: FocusSession = {
      id: `fs_${nowMs}`,
      subjectId: currFocus.subjectId,
      studyTarget: currFocus.studyTarget,
      mode: currFocus.mode,
      plannedMinutes: currFocus.plannedMinutes,
      actualMinutes,
      startTime: currFocus.startedAtIso,
      endTime: new Date(nowMs).toISOString(),
      status: 'completed' as const,
      interruptions: currFocus.interruptions,
      notes: mergedNotes,
      isSampleData: false,
    };

    const completedLongAgoWhileHidden =
      typeof currFocus.endsAtMs === 'number' &&
      nowMs - currFocus.endsAtMs > 5000;

    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    activeFocusRef.current = null;
    setActiveFocus(null);
    setFocusFullscreenOpen(false);
    setFocusAwayNotice('');
    setLastCompletedFocusReport(newSession);
    setActiveSection('focus');
    focusLifecycleRef.current = 'completed';

    setDb((prev) => ({
      ...prev,
      focusSessions: pruneFocusSessions30Days([newSession, ...prev.focusSessions]),
      analyticsRecords: recordDailyDelta(prev, {
        studyMinutes: actualMinutes,
        completedSessions: 1,
      }),
    }));

    // Only play completion chime on natural timer end when no alarm is currently ringing
    if (options?.triggeredByTimerEnd && !navStateRef.current.ringingAlarm) {
      void triggerNativeHaptic('HEAVY');
      const soundOn = db.preferences.focusCompletionSound !== false;
      const notifOn = db.preferences.focusCompletionNotification !== false;
      const vibrateOn = db.preferences.focusCompletionVibration !== false;

      if (soundOn || vibrateOn) {
        focusCompletionRingEngine.start({
          withSound: soundOn,
          withVibration: vibrateOn,
          toneId: db.preferences.focusCompletionToneId ?? 'classic_chime',
          maxDurationMs: 45000,
          onAutoStop: () => {
            setFocusCompletionAlert((prev) =>
              prev && prev.sessionId === newSession.id
                ? { ...prev, ringing: false }
                : prev
            );
          },
        });
      }

      // Skip firing a duplicate immediate notification when the exact scheduled
      // screen-off native notification on learvexa_focus_v2 already fired.
      if (notifOn && !(isNativeCapacitor() && completedLongAgoWhileHidden)) {
        void dispatchBrowserNotification(
          `Focus Lock Complete · ${subjectName}`,
          `${actualMinutes}m session finished: ${currFocus.studyTarget}`,
          'learvexa-focus-complete',
          {
            requireInteraction: true,
            vibrate: vibrateOn ? [300, 140, 300, 140, 450] : undefined,
            channelId: getFocusAlertChannelId(),
          }
        );
      }

      setFocusCompletionAlert({
        sessionId: newSession.id,
        subjectName,
        studyTarget: currFocus.studyTarget,
        actualMinutes,
        mode: currFocus.mode,
        ringing: soundOn || vibrateOn,
      });
    } else {
      void cancelAllNativeFocusNotifications();
      void cancelNativeFocusNotificationsBridge();
      focusLifecycleRef.current = 'idle';
    }
  };

  const handleEmergencyExitFocus = (reason: string) => {
    const currFocus = activeFocusRef.current;
    if (!currFocus) return;
    const nowMs = Date.now();
    if (
      focusLifecycleRef.current === 'unlocking' ||
      completedFocusIdsRef.current.has(currFocus.sessionId)
    ) {
      return;
    }
    focusLifecycleRef.current = 'unlocking';
    completedFocusIdsRef.current.add(currFocus.sessionId);
    lastFocusEndMsRef.current = nowMs;

    focusAmbientEngine.stop();
    focusCompletionRingEngine.stop();
    void restoreNativeFocusDnd();
    void cancelAllNativeFocusNotifications();
    void cancelNativeFocusNotificationsBridge();
    if (currFocus.scheduledRuleId) {
      markAutoLockKeyHandled(currFocus.scheduledRuleId);
    }
    const elapsedSeconds = Math.max(
      0,
      (currFocus.initialRemainingSeconds ?? currFocus.plannedMinutes * 60) -
        currFocus.remainingSeconds
    );
    const actualMinutes = Math.round(elapsedSeconds / 60);
    const newSession: FocusSession = {
      id: `fs_${nowMs}`,
      subjectId: currFocus.subjectId,
      studyTarget: currFocus.studyTarget,
      mode: currFocus.mode,
      plannedMinutes: currFocus.plannedMinutes,
      actualMinutes,
      startTime: currFocus.startedAtIso,
      endTime: new Date(nowMs).toISOString(),
      status: 'emergency_exit' as const,
      interruptions: currFocus.interruptions + 1,
      notes: `Emergency exit: ${reason}`,
      isSampleData: false,
    };
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    activeFocusRef.current = null;
    setActiveFocus(null);
    setFocusFullscreenOpen(false);
    setFocusAwayNotice('');
    focusLifecycleRef.current = 'idle';
    setDb((prev) => ({
      ...prev,
      focusSessions: pruneFocusSessions30Days([newSession, ...prev.focusSessions]),
      analyticsRecords: recordDailyDelta(prev, {
        studyMinutes: actualMinutes,
        interruptedSessions: 1,
      }),
    }));
  };

  const handleStartEmergencyBreak = (durationMinutes: number, reason: string) => {
    setActiveFocus((prev) =>
      prev ? startEmergencyBreakState(prev, durationMinutes, reason) : prev
    );
  };

  const handleEndEmergencyBreakEarly = () => {
    playFocusTransitionChime('resume');
    setActiveFocus((prev) => (prev ? resumeFromEmergencyBreakState(prev) : prev));
  };

  const handleQuickStartFromDashboard = () => {
    if (activeFocus) {
      setActiveSection('focus');
      setFocusFullscreenOpen(true);
      return;
    }
    setActiveSection('focus');
  };

  const handleNavigate = (section: NavSection) => {
    const vitalToSubMap: Partial<Record<NavSection, HealthSubSectionId>> = {
      'vital-command': 'dashboard',
      'vital-run': 'run_walk',
      'vital-studio': 'yoga',
      'vital-breathing': 'breathing',
      'vital-study-care': 'posture',
      'vital-health': 'sleep',
      'vital-analytics': 'analytics',
      'vital-notifications': 'settings',
    };
    if (section === 'health') {
      setActiveSection('health');
    } else if (vitalToSubMap[section]) {
      setActiveSection('health');
      setHealthSubSection(vitalToSubMap[section]!);
    } else {
      if (section === 'analytics') {
        setAnalyticsMode('discipline');
      }
      setActiveSection(section);
    }
    setMobileMoreOpen(false);
    void triggerNativeHaptic('LIGHT');
    try {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch {
      // Ignore
    }
  };

  const handleOpenExamTracker = (initialTab: 'upcoming' | 'history' = 'upcoming') => {
    setExamTrackerTab(initialTab);
    setAnalyticsMode('exam');
    setActiveSection('analytics');
    setMobileMoreOpen(false);
    try {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch {
      // Ignore
    }
  };

  const handleSaveExam = (exam: ExamRecord) => {
    setDb((prev) => {
      const current = prev.exams || [];
      const exists = current.some((e) => e.id === exam.id);
      const exams = exists
        ? current.map((e) => (e.id === exam.id ? exam : e))
        : [exam, ...current];
      return { ...prev, exams };
    });
  };

  const handleDeleteExam = (examId: string) => {
    setDb((prev) => ({
      ...prev,
      exams: (prev.exams || []).filter((e) => e.id !== examId),
    }));
  };

  // Atomic One-Session-Per-Day Library Attendance Handlers
  const handleLibraryCheckIn = () => {
    const today = getTodayDateStr();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    setDb((prev) => {
      const existing = prev.libraryAttendance.find(
        (r) => r.attendanceDate === today
      );
      if (existing) return prev;

      return {
        ...prev,
        libraryAttendance: [
          {
            attendanceId: `att_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
            attendanceDate: today,
            attendanceDay: getDayOfWeekFromDateStr(today),
            checkInTimestamp: nowMs,
            checkOutTimestamp: null,
            durationSeconds: 0,
            attendanceStatus: 'PRESENT',
            durationCategory: 'TIME_PASS',
            missingCheckOut: false,
            isPaused: false,
            pausedAtTimestamp: null,
            totalPausedSeconds: 0,
            breakCount: 0,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          ...prev.libraryAttendance,
        ],
      };
    });
  };

  const handleLibraryTogglePause = () => {
    const today = getTodayDateStr();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    setDb((prev) => ({
      ...prev,
      libraryAttendance: prev.libraryAttendance.map((r) => {
        if (r.attendanceDate !== today || r.checkOutTimestamp !== null) return r;
        if (r.isPaused && r.pausedAtTimestamp) {
          const addedPause = Math.max(
            0,
            Math.floor((nowMs - r.pausedAtTimestamp) / 1000)
          );
          const totalPausedSeconds = Math.max(0, (r.totalPausedSeconds || 0) + addedPause);
          const gross = Math.max(0, Math.floor((nowMs - r.checkInTimestamp) / 1000));
          const effSecs = Math.max(0, gross - totalPausedSeconds);
          return {
            ...r,
            isPaused: false,
            pausedAtTimestamp: null,
            totalPausedSeconds,
            durationSeconds: effSecs,
            durationCategory: classifyDurationCategory(effSecs, prev.attendanceSettings),
            updatedAt: nowIso,
          };
        }
        const gross = Math.max(0, Math.floor((nowMs - r.checkInTimestamp) / 1000));
        const effSecs = Math.max(0, gross - Math.max(0, r.totalPausedSeconds || 0));
        return {
          ...r,
          isPaused: true,
          pausedAtTimestamp: nowMs,
          breakCount: (r.breakCount || 0) + 1,
          durationSeconds: effSecs,
          durationCategory: classifyDurationCategory(effSecs, prev.attendanceSettings),
          updatedAt: nowIso,
        };
      }),
    }));
  };

  const handleLibraryCheckOut = () => {
    const today = getTodayDateStr();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    setDb((prev) => {
      const target = prev.libraryAttendance.find(
        (r) => r.attendanceDate === today && r.checkOutTimestamp === null
      );
      if (!target) return prev;

      const totalPausedSeconds = getRecordPausedSeconds(target, today, nowMs);
      const grossSeconds = Math.max(
        0,
        Math.floor((nowMs - target.checkInTimestamp) / 1000)
      );
      const durationSeconds = Math.max(0, grossSeconds - totalPausedSeconds);
      const durationCategory = classifyDurationCategory(
        durationSeconds,
        prev.attendanceSettings
      );

      return {
        ...prev,
        libraryAttendance: prev.libraryAttendance.map((r) =>
          r.attendanceId === target.attendanceId
            ? {
                ...r,
                checkOutTimestamp: nowMs,
                isPaused: false,
                pausedAtTimestamp: null,
                totalPausedSeconds,
                durationSeconds,
                attendanceStatus: 'PRESENT',
                durationCategory,
                missingCheckOut: false,
                updatedAt: nowIso,
              }
            : r
        ),
      };
    });
  };

  const handleLibraryReopenToday = () => {
    const today = getTodayDateStr();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    setDb((prev) => ({
      ...prev,
      libraryAttendance: prev.libraryAttendance.map((r) => {
        if (r.attendanceDate !== today || r.checkOutTimestamp === null) return r;
        const gapPaused = Math.max(
          0,
          Math.floor((nowMs - r.checkOutTimestamp) / 1000)
        );
        const totalPausedSeconds = Math.max(0, (r.totalPausedSeconds || 0) + gapPaused);
        return {
          ...r,
          checkOutTimestamp: null,
          isPaused: false,
          pausedAtTimestamp: null,
          totalPausedSeconds,
          breakCount: gapPaused >= 60 ? (r.breakCount || 0) + 1 : r.breakCount || 0,
          missingCheckOut: false,
          updatedAt: nowIso,
        };
      }),
    }));
  };

  const handleAuthorizeAttendanceCorrection = (
    attendanceId: string,
    checkOutTimeHHMM: string | null,
    note: string
  ) => {
    const nowIso = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      libraryAttendance: prev.libraryAttendance.map((rec) => {
        if (rec.attendanceId !== attendanceId) return rec;
        if (checkOutTimeHHMM === null) {
          return {
            ...rec,
            checkOutTimestamp: rec.checkInTimestamp,
            isPaused: false,
            pausedAtTimestamp: null,
            durationSeconds: 0,
            attendanceStatus: 'PRESENT',
            durationCategory: 'TIME_PASS',
            missingCheckOut: true,
            correctionNote: note,
            updatedAt: nowIso,
          };
        }
        const checkOutMs = Math.max(
          rec.checkInTimestamp,
          parseSameDayHHMM(rec.attendanceDate, checkOutTimeHHMM)
        );
        const grossSeconds = Math.max(
          0,
          Math.floor((checkOutMs - rec.checkInTimestamp) / 1000)
        );
        const paused = Math.max(0, rec.totalPausedSeconds || 0);
        const durationSeconds = Math.max(0, grossSeconds - paused);
        const durationCategory = classifyDurationCategory(
          durationSeconds,
          prev.attendanceSettings
        );
        return {
          ...rec,
          checkOutTimestamp: checkOutMs,
          isPaused: false,
          pausedAtTimestamp: null,
          durationSeconds,
          attendanceStatus: 'PRESENT',
          durationCategory,
          missingCheckOut: false,
          correctionNote: note,
          updatedAt: nowIso,
        };
      }),
    }));
  };

  const handleSaveAttendanceEntry = (payload: {
    attendanceId?: string;
    dateStr: string;
    checkInHHMM: string;
    checkOutHHMM: string | null;
    breakMinutes: number;
    sessionNote: string;
  }) => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const checkInMs = parseSameDayHHMM(payload.dateStr, payload.checkInHHMM);
    const totalPausedSeconds = Math.max(0, Math.round(payload.breakMinutes * 60));
    const checkOutMs = payload.checkOutHHMM
      ? Math.max(checkInMs, parseSameDayHHMM(payload.dateStr, payload.checkOutHHMM))
      : null;
    const grossSeconds = checkOutMs
      ? Math.max(0, Math.floor((checkOutMs - checkInMs) / 1000))
      : 0;
    const durationSeconds = checkOutMs
      ? Math.max(0, grossSeconds - totalPausedSeconds)
      : 0;

    setDb((prev) => {
      const durationCategory = classifyDurationCategory(
        durationSeconds,
        prev.attendanceSettings
      );
      const existing = prev.libraryAttendance.find((r) =>
        payload.attendanceId
          ? r.attendanceId === payload.attendanceId
          : r.attendanceDate === payload.dateStr
      );
      if (existing) {
        return {
          ...prev,
          libraryAttendance: prev.libraryAttendance.map((r) =>
            r.attendanceId === existing.attendanceId
              ? {
                  ...r,
                  checkInTimestamp: checkInMs,
                  checkOutTimestamp: checkOutMs,
                  isPaused: checkOutMs ? false : r.isPaused,
                  pausedAtTimestamp: checkOutMs ? null : r.pausedAtTimestamp,
                  totalPausedSeconds,
                  durationSeconds,
                  durationCategory,
                  attendanceStatus: 'PRESENT',
                  missingCheckOut: false,
                  sessionNote: payload.sessionNote.trim() || undefined,
                  updatedAt: nowIso,
                }
              : r
          ),
        };
      }
      return {
        ...prev,
        libraryAttendance: [
          {
            attendanceId: `att_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
            attendanceDate: payload.dateStr,
            attendanceDay: getDayOfWeekFromDateStr(payload.dateStr),
            checkInTimestamp: checkInMs,
            checkOutTimestamp: checkOutMs,
            isPaused: false,
            pausedAtTimestamp: null,
            totalPausedSeconds,
            breakCount: totalPausedSeconds > 0 ? 1 : 0,
            durationSeconds,
            attendanceStatus: 'PRESENT',
            durationCategory,
            missingCheckOut: false,
            sessionNote: payload.sessionNote.trim() || undefined,
            correctionNote: 'Manually added',
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          ...prev.libraryAttendance,
        ],
      };
    });
  };

  const handleDeleteAttendanceRecord = (attendanceId: string) => {
    setDb((prev) => ({
      ...prev,
      libraryAttendance: prev.libraryAttendance.filter(
        (r) => r.attendanceId !== attendanceId
      ),
    }));
  };

  const activeFocusSubjectName = activeFocus
    ? db.subjects.find((s) => s.id === activeFocus.subjectId)?.name || 'General Study'
    : '';

  const smartNotifs = useSmartNotifications(db);
  const handleSendSampleAlert = () => {
    void smartNotifs.pushNotification({
      category: 'timetable',
      title: 'LEARVEXA Live Alert Active',
      body: 'Timetable classes, exam countdowns, hydration cues, and attendance streaks are monitored automatically.',
      targetSection: 'dashboard',
      dedupeKey: `test_${Date.now()}`,
    });
  };

  const isDistractionLess = db.preferences.distractionLessMode !== false;
  const isStrictFocusActive = Boolean(
    activeFocus &&
      (activeFocus.mode === 'Strict' ||
        activeFocus.mode === 'DedicatedKiosk' ||
        activeFocus.emergencyBreak?.active)
  );
  const nextArmedLock = !activeFocus ? getNextArmedAutoLock(db) : null;

  const handleToggleDistractionLess = () => {
    setDb((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        distractionLessMode: !(prev.preferences.distractionLessMode !== false),
      },
    }));
  };

  const enabledMainSet = getEnabledMainModules(db.preferences);
  const visibleNavItems = MAIN_NAV_ITEMS.filter((item) =>
    enabledMainSet.has(item.id)
  );
  const mobilePrimaryTabs = visibleNavItems.slice(0, 4);
  const mobileSecondaryTabs = visibleNavItems.slice(4);
  const showBrandTagline =
    !isDistractionLess && db.preferences.showBrandTagline !== false;

  return (
    <div className="min-h-[100dvh] w-full max-w-full bg-[#050607] text-[#F5F7F7] flex flex-col lg:flex-row overflow-x-clip">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0D1012] border-r border-white/[0.07] px-3.5 py-5 justify-between z-30 overflow-y-auto">
        <div className="space-y-5">
          <div className="px-2 space-y-3">
            <div className="min-w-0">
              <LearvexaLogo size="md" />
              {showBrandTagline && (
                <p className="mt-2 text-[11px] text-[#929B9B] font-medium leading-snug">
                  {LEARVEXA_BRAND.tagline}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  handleSetThemeMode(resolvedIsDark ? 'light' : 'dark');
                }}
                aria-label={resolvedIsDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {resolvedIsDark ? (
                  <>
                    <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Light Mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 text-[#438BFF] shrink-0" />
                    <span>Dark Mode</span>
                  </>
                )}
              </button>
              <NotificationBellControl
                variant="compact"
                notifications={smartNotifs.notifications}
                unreadCount={smartNotifs.unreadCount}
                permissionState={smartNotifs.permissionState}
                notificationsEnabled={db.preferences.notificationsEnabled}
                onRequestPermission={smartNotifs.requestPermission}
                onTestAlert={handleSendSampleAlert}
                onNavigate={(sec) => {
                  if (sec === 'analytics') {
                    handleOpenExamTracker('upcoming');
                  } else {
                    handleNavigate(sec);
                  }
                }}
                onMarkRead={smartNotifs.markRead}
                onRemoveNotification={smartNotifs.removeNotification}
                onMarkAllRead={smartNotifs.markAllRead}
                onClearHistory={smartNotifs.clearHistory}
              />
            </div>
          </div>

          <nav className="space-y-3" aria-label="Main navigation">
            {NAV_GROUP_ORDER.map((group) => {
              const items = visibleNavItems.filter((item) => item.group === group.id);
              if (items.length === 0) return null;
              return (
                <div key={group.id} className="space-y-1">
                  {group.label && (
                    <div className="px-3 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#929B9B]/75">
                      {group.label}
                    </div>
                  )}
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeSection === item.id;
                    const isHealthTab = item.id === 'health';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`w-full min-h-[38px] px-3 rounded-xl text-[13px] font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap ${
                          isActive
                            ? isHealthTab
                              ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/35'
                              : 'bg-[#00D68F]/12 text-[#00D68F] border border-[#00D68F]/25'
                            : 'text-[#929B9B] hover:text-[#F5F7F7] hover:bg-[#121719] border border-transparent'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isHealthTab && !isActive ? 'text-cyan-400' : ''
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5 mt-4">
          {/* Next Armed Auto-Lock Countdown in Sidebar */}
          {nextArmedLock && (
            <button
              type="button"
              onClick={() => handleNavigate('focus')}
              className="w-full text-left rounded-xl bg-[#121719] border border-white/[0.08] hover:border-[#00D68F]/40 px-3 py-2.5 space-y-0.5"
            >
              <div className="text-[10px] font-medium text-[#00D68F]">
                Auto-Lock Armed
              </div>
              <div className="text-xs font-mono tabular-nums text-[#F5F7F7]">
                Starts {nextArmedLock.rule.startTime} (in {nextArmedLock.startsInMinutes}m)
              </div>
            </button>
          )}
          {/* Active Focus Mini Status in Sidebar */}
          {activeFocus && (
            <button
              type="button"
              onClick={() => {
                setActiveSection('focus');
                setFocusFullscreenOpen(true);
              }}
              className="w-full text-left rounded-xl bg-[#121719] border border-[#00D68F]/40 p-3.5 space-y-1"
            >
              <div className="text-[11px] font-medium text-[#00D68F]">
                Focus Active
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#F5F7F7]">
                {activeFocus.remainingSeconds >= 3600
                  ? `${String(Math.floor(activeFocus.remainingSeconds / 3600)).padStart(2, '0')}:${String(Math.floor((activeFocus.remainingSeconds % 3600) / 60)).padStart(2, '0')}:${String(activeFocus.remainingSeconds % 60).padStart(2, '0')}`
                  : `${String(Math.floor(activeFocus.remainingSeconds / 60)).padStart(2, '0')}:${String(activeFocus.remainingSeconds % 60).padStart(2, '0')}`}
              </div>
              <div className="text-[11px] text-[#929B9B] truncate">
                {activeFocusSubjectName}
              </div>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowFirstTimeGuide(true)}
            className="w-full min-h-[38px] px-3 rounded-xl bg-[#121719] hover:bg-[#171D20] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7] flex items-center gap-2 transition-colors"
          >
            <HelpCircle className="w-4 h-4 text-[#00D68F]" />
            Quick Guide
          </button>
          <PWAInstallButton variant="sidebar" />
          <div className="pt-2 border-t border-white/[0.06] flex items-center justify-center gap-1.5 text-[11px] text-[#929B9B] whitespace-nowrap">
            <span>Made in India</span>
            <Heart className="w-3 h-3 text-rose-500 fill-rose-500 shrink-0" aria-label="heart" />
          </div>
        </div>
      </aside>

      {/* Mobile Native Top App Bar */}
      <header className="lg:hidden sticky top-0 z-30 min-h-[56px] pt-[env(safe-area-inset-top)] px-3.5 py-1.5 premium-glass-bar border-b border-white/[0.07] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {activeSection !== 'dashboard' ? (
            <>
              <button
                type="button"
                onClick={() => handleNavigate('dashboard')}
                className="min-h-[44px] min-w-[44px] -ml-1.5 inline-flex items-center justify-center rounded-xl text-[#F5F7F7] active:scale-95 transition-transform shrink-0"
                aria-label="Back to Home"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="font-display text-base font-semibold tracking-tight text-[#F5F7F7] truncate">
                {MAIN_NAV_ITEMS.find((i) => i.id === activeSection)?.label || 'LEARVEXA'}
              </span>
            </>
          ) : (
            <div className="min-w-0 py-0.5">
              <LearvexaLogo size="sm" />
              {showBrandTagline && (
                <span className="block mt-0.5 text-[9px] text-[#929B9B] font-medium truncate">
                  {LEARVEXA_BRAND.tagline}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowFirstTimeGuide(true)}
            aria-label="Open Quick Guide"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#121719] border border-white/[0.08] text-[#929B9B] hover:text-[#00D68F] inline-flex items-center justify-center active:scale-95 transition-transform shrink-0"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              handleSetThemeMode(resolvedIsDark ? 'light' : 'dark');
            }}
            aria-label={resolvedIsDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#121719] border border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center justify-center active:scale-95 transition-transform shrink-0"
          >
            {resolvedIsDark ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-[#438BFF]" />
            )}
          </button>
          <NotificationBellControl
            variant="compact"
            notifications={smartNotifs.notifications}
            unreadCount={smartNotifs.unreadCount}
            permissionState={smartNotifs.permissionState}
            notificationsEnabled={db.preferences.notificationsEnabled}
            onRequestPermission={smartNotifs.requestPermission}
            onTestAlert={handleSendSampleAlert}
            onNavigate={(sec) => {
              if (sec === 'analytics') {
                handleOpenExamTracker('upcoming');
              } else {
                handleNavigate(sec);
              }
            }}
            onMarkRead={smartNotifs.markRead}
            onRemoveNotification={smartNotifs.removeNotification}
            onMarkAllRead={smartNotifs.markAllRead}
            onClearHistory={smartNotifs.clearHistory}
          />
          <PWAInstallButton variant="compact" />
        </div>
      </header>

      {!isStrictFocusActive && !isDistractionLess && (
        <NotificationToastBanner
          toast={smartNotifs.activeToast}
          onDismiss={smartNotifs.dismissToast}
          onOpen={(item) => {
            smartNotifs.markRead(item.id);
            smartNotifs.dismissToast();
            if (item.category === 'exam') {
              handleOpenExamTracker('upcoming');
            } else {
              handleNavigate(item.targetSection);
            }
          }}
        />
      )}
      {!isStrictFocusActive && <OfflineIndicator />}
      {!isStrictFocusActive && <PWAUpdateBanner />}

      {!isStrictFocusActive && storageSaveFailed && (
        <div
          role="alert"
          className="fixed top-[calc(3.75rem+env(safe-area-inset-top))] inset-x-3 sm:left-auto sm:right-4 sm:max-w-md z-50 rounded-xl bg-[#1A1212] border border-red-500/40 px-4 py-3 text-xs text-[#FEE2E2] shadow-xl flex items-start justify-between gap-3"
        >
          <span className="leading-relaxed">
            Device storage is full — recent changes could not be saved. Export a backup in Settings or remove old files to free space.
          </span>
          <button
            type="button"
            onClick={() => setStorageSaveFailed(false)}
            className="shrink-0 text-[#FCA5A5] hover:text-white font-semibold px-1"
            aria-label="Dismiss storage warning"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1 lg:pl-64 w-full max-w-full min-w-0 overflow-x-clip">
        <div className="w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-10 overflow-x-clip">
          <ErrorBoundary resetKey={activeSection}>
          {activeSection === 'dashboard' && (
            <DashboardView
              db={db}
              activeFocusState={
                activeFocus
                  ? {
                      isRunning: activeFocus.isRunning,
                      remainingSeconds: activeFocus.remainingSeconds,
                      subjectName: activeFocusSubjectName,
                      studyTarget: activeFocus.studyTarget,
                    }
                  : null
              }
              onNavigate={handleNavigate}
              onOpenExamTracker={handleOpenExamTracker}
              onSaveExam={handleSaveExam}
              onDeleteExam={handleDeleteExam}
              onQuickStartFocus={handleQuickStartFromDashboard}
              onLibraryCheckIn={handleLibraryCheckIn}
              onLibraryCheckOut={handleLibraryCheckOut}
              onToggleAlarm={(alarmId: string) => {
                const target = alarmsRef.current.find((a) => a.id === alarmId);
                if (target?.enabled) {
                  cleanupAlarmSideEffects(alarmId);
                }
                setDb((prev) => ({
                  ...prev,
                  alarms: prev.alarms.map((a) =>
                    a.id === alarmId ? { ...a, enabled: !a.enabled } : a
                  ),
                }));
              }}
              onUpdateCardOrder={(dashboardCardOrder: DashboardCardId[]) => {
                setDb((prev) => ({
                  ...prev,
                  preferences: {
                    ...prev.preferences,
                    dashboardCardOrder,
                  },
                }));
              }}
              onToggleDistractionLess={handleToggleDistractionLess}
            />
          )}

          {activeSection === 'focus' && (
            <FocusLockView
              db={db}
              activeSession={activeFocus}
              lastCompletedSession={lastCompletedFocusReport}
              completionAlertOpen={Boolean(focusCompletionAlert)}
              onDismissLastReport={() => setLastCompletedFocusReport(null)}
              onSetFullscreenOpen={setFocusFullscreenOpen}
              onStartSession={handleStartFocusSession}
              onSaveFocusSchedule={(rule: ScheduledFocusRule) => {
                setDb((prev) => {
                  const list = prev.focusSchedules || [];
                  const exists = list.some((r) => r.id === rule.id);
                  return {
                    ...prev,
                    focusSchedules: exists
                      ? list.map((r) => (r.id === rule.id ? rule : r))
                      : [rule, ...list],
                  };
                });
              }}
              onDeleteFocusSchedule={(ruleId: string) => {
                setDb((prev) => ({
                  ...prev,
                  focusSchedules: (prev.focusSchedules || []).filter(
                    (r) => r.id !== ruleId
                  ),
                }));
              }}
              onDeleteFocusSession={(sessionId: string) => {
                setDb((prev) => ({
                  ...prev,
                  focusSessions: prev.focusSessions.filter((s) => s.id !== sessionId),
                }));
              }}
              onClearFocusHistory={() => {
                setDb((prev) => ({
                  ...prev,
                  focusSessions: prev.focusSessions.filter((s) => s.isSampleData),
                }));
              }}
              onAddSubject={(subject: Subject) => {
                setDb((prev) => ({
                  ...prev,
                  subjects: [...prev.subjects, subject],
                }));
              }}
              onUpdateCompletionAlertPrefs={(patch) => {
                setDb((prev) => ({
                  ...prev,
                  preferences: {
                    ...prev.preferences,
                    ...patch,
                  },
                }));
              }}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'alarm' && (
            <SmartAlarmView
              db={db}
              ringingAlarm={ringingAlarm}
              isPreviewRing={isPreviewRing}
              onPreviewAlarm={(alarm) => {
                setIsPreviewRing(true);
                setRingingAlarm(alarm);
              }}
              snoozedAlarms={snoozedAlarms}
              snoozeUsedByAlarmId={snoozeUsedByAlarmId}
              activeNapEndsAtMs={activeNapEndsAtMs}
              onStartPowerNap={(minutes) =>
                setActiveNapEndsAtMs(Date.now() + minutes * 60_000)
              }
              onCancelPowerNap={() => {
                setActiveNapEndsAtMs(null);
                void stopNativeActiveAlarm();
              }}
              onStartFocusAfterAlarm={(minutes, label) => {
                setWakeUpCheckPending(null);
                setMorningBrief(null);
                handleStartFocusSession({
                  subjectId: db.subjects[0]?.id || 'general',
                  studyTarget: `${label} Session`,
                  mode: 'Strict',
                  plannedMinutes: minutes,
                  allowPdfInsideLock: true,
                });
                setActiveSection('focus');
              }}
              onSnoozeAlarm={(alarm, minutes) => {
                if (isPreviewRing) {
                  setIsPreviewRing(false);
                  setRingingAlarm(null);
                  return;
                }
                const wakeAtMs = Date.now() + minutes * 60_000;
                const today = getTodayDateStr();
                setSnoozeUsedByAlarmId((prev) => ({
                  ...prev,
                  [alarm.id]: (prev[alarm.id] || 0) + 1,
                }));
                setSnoozedAlarms((prev) => [
                  ...prev.filter((s) => s.alarmId !== alarm.id),
                  {
                    alarmId: alarm.id,
                    alarmLabel: alarm.label,
                    wakeAtMs,
                    snoozeMinutes: minutes,
                  },
                ]);
                setDb((prev) => ({
                  ...prev,
                  alarmHistory: pruneAlarmHistory30Days([
                    {
                      id: `ah_${Date.now()}`,
                      alarmId: alarm.id,
                      alarmLabel: alarm.label,
                      triggeredAt: new Date().toISOString(),
                      dismissedAt: new Date().toISOString(),
                      triggeredDate: today,
                      snoozedMinutes: minutes,
                      mathScore: 'Snoozed',
                      memoryLevelReached: 0,
                      qrVerified: false,
                      outcome: 'snoozed',
                      isSampleData: false,
                    },
                    ...prev.alarmHistory,
                  ]),
                }));
                void stopNativeActiveAlarm();
                setRingingAlarm(null);
              }}
              onCancelSnooze={(alarmId) => {
                void cancelNativeSnooze(alarmId);
                setSnoozedAlarms((prev) => prev.filter((s) => s.alarmId !== alarmId));
                setSnoozeUsedByAlarmId((prev) => {
                  const next = { ...prev };
                  delete next[alarmId];
                  return next;
                });
              }}
              onDismissAlarm={(
                historyEntry: Omit<AlarmHistory, 'id'>,
                sourceAlarm?: AlarmConfiguration
              ) => {
                if (isPreviewRing) {
                  setIsPreviewRing(false);
                  setRingingAlarm(null);
                  return;
                }
                const today = getTodayDateStr();
                const isNapTimer =
                  sourceAlarm?.id === 'nap_timer' ||
                  historyEntry.alarmId === 'nap_timer';
                if (isNapTimer) {
                  setActiveNapEndsAtMs(null);
                }
                setDb((prev) => {
                  const target = isNapTimer
                    ? undefined
                    : prev.alarms.find((a) => a.id === historyEntry.alarmId);
                  const shouldAutoDisableOneTime =
                    target &&
                    (target.repeatDays.length === 0 || Boolean(target.customDate)) &&
                    (historyEntry.outcome === 'completed' ||
                      historyEntry.outcome === 'emergency_dismissed');
                  return {
                    ...prev,
                    alarms: shouldAutoDisableOneTime
                      ? prev.alarms.map((a) =>
                          a.id === target.id ? { ...a, enabled: false } : a
                        )
                      : prev.alarms,
                    alarmHistory: pruneAlarmHistory30Days([
                      {
                        ...historyEntry,
                        id: `ah_${Date.now()}`,
                        triggeredDate: historyEntry.triggeredDate || today,
                        isSampleData: false,
                      },
                      ...prev.alarmHistory,
                    ]),
                    analyticsRecords: recordDailyDelta(prev, {
                      alarmsCompleted:
                        !isNapTimer && historyEntry.outcome === 'completed' ? 1 : 0,
                    }),
                  };
                });
                setSnoozedAlarms((prev) =>
                  prev.filter((s) => s.alarmId !== historyEntry.alarmId)
                );
                setSnoozeUsedByAlarmId((prev) => {
                  const next = { ...prev };
                  delete next[historyEntry.alarmId];
                  return next;
                });
                if (
                  !isNapTimer &&
                  historyEntry.outcome === 'completed' &&
                  sourceAlarm &&
                  (sourceAlarm.wakeUpCheckMinutes ?? 0) > 0
                ) {
                  setWakeUpCheckPending({
                    alarm: sourceAlarm,
                    expiresAtMs:
                      Date.now() +
                      (sourceAlarm.wakeUpCheckMinutes as number) * 60_000,
                  });
                }
                if (
                  !isNapTimer &&
                  historyEntry.outcome === 'completed' &&
                  !((sourceAlarm?.focusOnDismissMinutes ?? 0) > 0)
                ) {
                  setMorningBrief({
                    alarmLabel: sourceAlarm?.label || historyEntry.alarmLabel || 'Morning Alarm',
                    dismissedAtMs: Date.now(),
                    waterLogged: false,
                  });
                }
                void cancelNativeSnooze(historyEntry.alarmId);
                void stopNativeActiveAlarm();
                setIsPreviewRing(false);
                setRingingAlarm(null);
              }}
              onSaveMorningMissionTasks={(tasks: MorningMissionTask[]) => {
                setDb((prev) => ({ ...prev, morningMissionTasks: tasks }));
              }}
              onToggleMorningMissionTaskToday={(taskId: string) => {
                const today = getTodayDateStr();
                setDb((prev) => {
                  const logs = prev.morningMissionLogs || [];
                  const existing = logs.find((l) => l.date === today);
                  if (!existing) {
                    return {
                      ...prev,
                      morningMissionLogs: [
                        { date: today, completedTaskIds: [taskId] },
                        ...logs,
                      ],
                    };
                  }
                  const hasTask = existing.completedTaskIds.includes(taskId);
                  const nextIds = hasTask
                    ? existing.completedTaskIds.filter((id) => id !== taskId)
                    : [...existing.completedTaskIds, taskId];
                  return {
                    ...prev,
                    morningMissionLogs: logs.map((l) =>
                      l.date === today ? { ...l, completedTaskIds: nextIds } : l
                    ),
                  };
                });
              }}
              onSaveAlarmProSettings={(alarmProSettings: AlarmProSettings) => {
                setDb((prev) => ({ ...prev, alarmProSettings }));
              }}
              onSaveAlarm={(alarm) => {
                // Allow a newly saved/updated alarm to ring if scheduled for the current minute
                const now = new Date();
                const currKey = `${getTodayDateStr()}_${String(now.getHours()).padStart(
                  2,
                  '0'
                )}:${String(now.getMinutes()).padStart(2, '0')}_${alarm.id}`;
                triggeredAlarmKeysRef.current.delete(currKey);
                if (!alarm.enabled) {
                  cleanupAlarmSideEffects(alarm.id);
                }
                setDb((prev) => {
                  const exists = prev.alarms.some((a) => a.id === alarm.id);
                  const alarms = exists
                    ? prev.alarms.map((a) => (a.id === alarm.id ? alarm : a))
                    : [alarm, ...prev.alarms];
                  return { ...prev, alarms };
                });
              }}
              onDeleteAlarm={(id) => {
                cleanupAlarmSideEffects(id);
                setDb((prev) => ({
                  ...prev,
                  alarms: prev.alarms.filter((a) => a.id !== id),
                }));
              }}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'scanner' && (
            <DocumentScannerView
              onSendToPdfLibrary={(doc: PDFDocumentRecord) => {
                setDb((prev) => ({
                  ...prev,
                  pdfDocuments: [doc, ...prev.pdfDocuments],
                }));
              }}
            />
          )}

          {activeSection === 'pdf' && (
            <PdfLibraryView
              db={db}
              onAddPdfDocument={(doc: PDFDocumentRecord) => {
                setDb((prev) => ({
                  ...prev,
                  pdfDocuments: [doc, ...prev.pdfDocuments],
                }));
              }}
              onRenamePdfDocument={(docId: string, newTitle: string) => {
                setDb((prev) => ({
                  ...prev,
                  pdfDocuments: prev.pdfDocuments.map((d) =>
                    d.id === docId ? { ...d, title: newTitle } : d
                  ),
                }));
              }}
              onDeletePdfDocument={(docId: string) => {
                setDb((prev) => {
                  const nextProg = { ...prev.pdfProgress };
                  delete nextProg[docId];
                  return {
                    ...prev,
                    pdfDocuments: prev.pdfDocuments.filter((d) => d.id !== docId),
                    pdfProgress: nextProg,
                  };
                });
              }}
              onUpdatePdfProgress={(progress: PDFProgress, pagesDelta: number) => {
                setDb((prev) => ({
                  ...prev,
                  pdfDocuments: prev.pdfDocuments.map((d) =>
                    d.id === progress.documentId
                      ? { ...d, lastOpenedAt: new Date().toISOString() }
                      : d
                  ),
                  pdfProgress: {
                    ...prev.pdfProgress,
                    [progress.documentId]: progress,
                  },
                  analyticsRecords:
                    pagesDelta > 0
                      ? recordDailyDelta(prev, { pdfPagesRead: pagesDelta })
                      : prev.analyticsRecords,
                }));
              }}
              onAddStudyNote={(
                note: Omit<StudyNote, 'id' | 'createdAt' | 'updatedAt'>
              ) => {
                const nowIso = new Date().toISOString();
                setDb((prev) => ({
                  ...prev,
                  studyNotes: [
                    {
                      ...note,
                      id: `note_${Date.now()}`,
                      createdAt: nowIso,
                      updatedAt: nowIso,
                    },
                    ...prev.studyNotes,
                  ],
                }));
              }}
              onUpdateStudyNote={(updated: StudyNote) => {
                setDb((prev) => ({
                  ...prev,
                  studyNotes: prev.studyNotes.map((n) =>
                    n.id === updated.id ? updated : n
                  ),
                }));
              }}
              onDeleteStudyNote={(noteId: string) => {
                setDb((prev) => ({
                  ...prev,
                  studyNotes: prev.studyNotes.filter((n) => n.id !== noteId),
                }));
              }}
              onSaveFlashcard={(card: FlashcardItem) => {
                setDb((prev) => {
                  const list = prev.flashcards || [];
                  const exists = list.some((c) => c.id === card.id);
                  return {
                    ...prev,
                    flashcards: exists
                      ? list.map((c) => (c.id === card.id ? card : c))
                      : [card, ...list],
                  };
                });
              }}
              onDeleteFlashcard={(cardId: string) => {
                setDb((prev) => ({
                  ...prev,
                  flashcards: (prev.flashcards || []).filter(
                    (c) => c.id !== cardId
                  ),
                }));
              }}
            />
          )}

          {activeSection === 'timetable' && (
            <TimetableView
              db={db}
              onSaveEntry={(entry: TimetableEntry) => {
                setDb((prev) => {
                  const exists = prev.timetable.some((t) => t.id === entry.id);
                  const timetable = exists
                    ? prev.timetable.map((t) => (t.id === entry.id ? entry : t))
                    : [...prev.timetable, entry];
                  return { ...prev, timetable };
                });
              }}
              onDeleteEntry={(id: string) => {
                setDb((prev) => ({
                  ...prev,
                  timetable: prev.timetable.filter((t) => t.id !== id),
                }));
              }}
              onReorderEntry={(id: string, direction: 'up' | 'down') => {
                setDb((prev) => {
                  const sorted = [...prev.timetable].sort(
                    (a, b) => a.orderIndex - b.orderIndex
                  );
                  const idx = sorted.findIndex((t) => t.id === id);
                  if (idx < 0) return prev;
                  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
                  if (targetIdx < 0 || targetIdx >= sorted.length) return prev;
                  const temp = sorted[idx];
                  sorted[idx] = sorted[targetIdx];
                  sorted[targetIdx] = temp;
                  const reindexed = sorted.map((item, i) => ({
                    ...item,
                    orderIndex: i,
                  }));
                  return { ...prev, timetable: reindexed };
                });
              }}
              onAddSubject={(subject: Subject) => {
                setDb((prev) => ({
                  ...prev,
                  subjects: [...prev.subjects, subject],
                }));
              }}
              onDeleteSubject={(subjectId: string) => {
                setDb((prev) => ({
                  ...prev,
                  subjects: prev.subjects.filter((s) => s.id !== subjectId),
                  preferences:
                    prev.preferences.defaultSubjectId === subjectId
                      ? { ...prev.preferences, defaultSubjectId: undefined }
                      : prev.preferences,
                }));
              }}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'attendance' && (
            <LibraryAttendanceView
              db={db}
              onCheckIn={handleLibraryCheckIn}
              onTogglePause={handleLibraryTogglePause}
              onCheckOut={handleLibraryCheckOut}
              onReopenToday={handleLibraryReopenToday}
              onAuthorizeCorrection={handleAuthorizeAttendanceCorrection}
              onSaveEntry={handleSaveAttendanceEntry}
              onDeleteEntry={handleDeleteAttendanceRecord}
              onUpdateAttendanceSettings={(attendanceSettings) => {
                setDb((prev) => ({
                  ...prev,
                  attendanceSettings,
                }));
              }}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'study-plan' && (
            <StudyPlanMasterView
              db={db}
              onSaveStudyPlan={(plan) => {
                setDb((prev) => ({
                  ...prev,
                  studyPlans: [plan],
                  activeStudyPlanId: plan.id,
                }));
              }}
              onDeleteStudyPlan={(planId) => {
                setDb((prev) => {
                  const nextPlans = (prev.studyPlans || []).filter(
                    (p) => p.id !== planId
                  );
                  return {
                    ...prev,
                    studyPlans: nextPlans,
                    activeStudyPlanId:
                      prev.activeStudyPlanId === planId
                        ? nextPlans[0]?.id ?? null
                        : prev.activeStudyPlanId,
                  };
                });
              }}
              onSelectActiveStudyPlan={(planId) => {
                setDb((prev) => ({
                  ...prev,
                  activeStudyPlanId: planId,
                }));
              }}
              onStartFocusTask={({ subjectName, taskTitle, estimatedMinutes }) => {
                const matchedSubject = db.subjects.find(
                  (s) => s.name.toLowerCase() === subjectName.toLowerCase()
                );
                handleStartFocusSession({
                  subjectId: matchedSubject?.id || db.subjects[0]?.id || 'general',
                  studyTarget: taskTitle,
                  mode: db.preferences.focusDefaultMode || 'Strict',
                  plannedMinutes: Math.max(15, Math.min(240, estimatedMinutes || 60)),
                  allowPdfInsideLock: true,
                });
                setActiveSection('focus');
              }}
            />
          )}

          {activeSection === 'calculator' && (
            <CalculatorView
              db={db}
              onAddCalculation={(item: CalculationHistoryItem) => {
                setDb((prev) => ({
                  ...prev,
                  calculatorHistory: [item, ...prev.calculatorHistory].slice(0, 50),
                }));
              }}
              onClearHistory={() => {
                setDb((prev) => ({ ...prev, calculatorHistory: [] }));
              }}
            />
          )}

          {activeSection === 'calc-speed' && <CalcSpeedMasterView />}

          {(activeSection === 'analytics' || activeSection === 'omr') && (
            <AnalyticsView
              db={db}
              initialMode={activeSection === 'omr' ? 'mock-test' : analyticsMode}
              initialExamTab={examTrackerTab}
              onUpdateWeights={(weights: DisciplineWeights) => {
                setDb((prev) => ({ ...prev, disciplineWeights: weights }));
              }}
              onSaveExam={handleSaveExam}
              onDeleteExam={handleDeleteExam}
              onSaveMockTest={(attempt: MockTestAttempt) => {
                setDb((prev) => ({
                  ...prev,
                  mockTests: [attempt, ...(prev.mockTests || [])],
                }));
              }}
              onDeleteMockTest={(attemptId: string) => {
                setDb((prev) => ({
                  ...prev,
                  mockTests: (prev.mockTests || []).filter(
                    (m) => m.id !== attemptId
                  ),
                }));
              }}
            />
          )}

          {activeSection === 'job-utility' && (
            <JobUtilityCenterView
              db={db}
              onNavigate={handleNavigate}
              onSaveResume={(profile) => {
                setDb((prev) => {
                  const exists = prev.resumeProfiles.some((r) => r.id === profile.id);
                  return {
                    ...prev,
                    resumeProfiles: exists
                      ? prev.resumeProfiles.map((r) => (r.id === profile.id ? profile : r))
                      : [profile, ...prev.resumeProfiles],
                  };
                });
              }}
              onDeleteResume={(id) => {
                setDb((prev) => ({
                  ...prev,
                  resumeProfiles: prev.resumeProfiles.filter((r) => r.id !== id),
                }));
              }}
              onSavePreset={(preset) => {
                setDb((prev) => {
                  const exists = prev.govtPresets.some((p) => p.id === preset.id);
                  return {
                    ...prev,
                    govtPresets: exists
                      ? prev.govtPresets.map((p) => (p.id === preset.id ? preset : p))
                      : [...prev.govtPresets, preset],
                  };
                });
              }}
              onDeletePreset={(id) => {
                setDb((prev) => ({
                  ...prev,
                  govtPresets: prev.govtPresets.filter((p) => p.id !== id),
                }));
              }}
              onAddJobDoc={(doc) => {
                setDb((prev) => ({
                  ...prev,
                  jobDocuments: [doc, ...prev.jobDocuments],
                }));
              }}
              onUpdateJobDoc={(doc) => {
                setDb((prev) => ({
                  ...prev,
                  jobDocuments: prev.jobDocuments.map((d) => (d.id === doc.id ? doc : d)),
                }));
              }}
              onDeleteJobDoc={(id) => {
                setDb((prev) => ({
                  ...prev,
                  jobDocuments: prev.jobDocuments.filter((d) => d.id !== id),
                }));
              }}
              onSaveChecklist={(applicationChecklist) => {
                setDb((prev) => ({ ...prev, applicationChecklist }));
              }}
            />
          )}

          {/* Single Consolidated Health Module inside VYRONIQ */}
          {activeSection === 'health' && (
            <HealthHubView
              db={db}
              activeSubSection={healthSubSection}
              onSelectSubSection={setHealthSubSection}
              onNavigateMainApp={handleNavigate}
              onUpdateWidgets={(dashboardWidgets) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: { ...prev.vitalPro, dashboardWidgets },
                }))
              }
              onUpdatePreferredMetrics={(preferredMetrics) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: { ...prev.vitalPro, preferredMetrics },
                }))
              }
              onSaveRun={(run) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: { ...prev.vitalPro, runs: [run, ...prev.vitalPro.runs] },
                }))
              }
              onDeleteRun={(runId) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    runs: prev.vitalPro.runs.filter((r) => r.id !== runId),
                  },
                }))
              }
              onSaveYogaLog={(log) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    yogaLogs: [log, ...prev.vitalPro.yogaLogs],
                  },
                }))
              }
              onDeleteYogaLog={(id) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    yogaLogs: prev.vitalPro.yogaLogs.filter((y) => y.id !== id),
                  },
                }))
              }
              onSaveBreathingLog={(log) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    breathingLogs: [log, ...prev.vitalPro.breathingLogs],
                  },
                }))
              }
              onDeleteBreathingLog={(id) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    breathingLogs: prev.vitalPro.breathingLogs.filter((b) => b.id !== id),
                  },
                }))
              }
              onSaveActivityLog={(log) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    activityLogs: [log, ...prev.vitalPro.activityLogs],
                  },
                }))
              }
              onDeleteActivityLog={(id) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    activityLogs: prev.vitalPro.activityLogs.filter((a) => a.id !== id),
                  },
                }))
              }
              onAddSleepLog={(log) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    sleepLogs: [log, ...prev.vitalPro.sleepLogs],
                  },
                }))
              }
              onUpdateSleepLog={(log) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    sleepLogs: prev.vitalPro.sleepLogs.map((s) =>
                      s.id === log.id ? log : s
                    ),
                  },
                }))
              }
              onDeleteSleepLog={(id) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    sleepLogs: prev.vitalPro.sleepLogs.filter((s) => s.id !== id),
                  },
                }))
              }
              onAddHydrationLog={(log) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    hydrationLogs: [log, ...prev.vitalPro.hydrationLogs],
                  },
                }))
              }
              onUpdateHydrationLog={(log) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    hydrationLogs: prev.vitalPro.hydrationLogs.map((h) =>
                      h.id === log.id ? log : h
                    ),
                  },
                }))
              }
              onDeleteHydrationLog={(id) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    hydrationLogs: prev.vitalPro.hydrationLogs.filter((h) => h.id !== id),
                  },
                }))
              }
              onAddNutritionLog={(entry) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    nutritionLogs: [entry, ...(prev.vitalPro.nutritionLogs || [])],
                  },
                }))
              }
              onUpdateNutritionLog={(entry) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    nutritionLogs: (prev.vitalPro.nutritionLogs || []).map((n) =>
                      n.id === entry.id ? entry : n
                    ),
                  },
                }))
              }
              onDeleteNutritionLog={(id) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    nutritionLogs: (prev.vitalPro.nutritionLogs || []).filter(
                      (n) => n.id !== id
                    ),
                  },
                }))
              }
              onAddJournalEntry={(entry) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    wellnessJournal: [entry, ...prev.vitalPro.wellnessJournal],
                  },
                }))
              }
              onUpdateJournalEntry={(entry) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    wellnessJournal: prev.vitalPro.wellnessJournal.map((j) =>
                      j.id === entry.id ? entry : j
                    ),
                  },
                }))
              }
              onDeleteJournalEntry={(id) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    wellnessJournal: prev.vitalPro.wellnessJournal.filter(
                      (j) => j.id !== id
                    ),
                  },
                }))
              }
              onUpdateVitalSettings={(settings) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: { ...prev.vitalPro, settings },
                }))
              }
              onToggleMorningRoutineToday={(itemId, date) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    morningRoutine: (prev.vitalPro.morningRoutine || []).map((item) => {
                      if (item.id !== itemId) return item;
                      const done = item.completedDates.includes(date);
                      return {
                        ...item,
                        completedDates: done
                          ? item.completedDates.filter((d) => d !== date)
                          : [...item.completedDates, date],
                      };
                    }),
                  },
                }))
              }
              onAddMorningRoutineItem={(title, durationMinutes) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    morningRoutine: [
                      ...(prev.vitalPro.morningRoutine || []),
                      {
                        id: `mr_${Date.now()}`,
                        title,
                        durationMinutes,
                        completedDates: [],
                      },
                    ],
                  },
                }))
              }
              onDeleteMorningRoutineItem={(itemId) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    morningRoutine: (prev.vitalPro.morningRoutine || []).filter(
                      (item) => item.id !== itemId
                    ),
                  },
                }))
              }
              onUpdateNotifications={(notifications) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...prev.vitalPro,
                    settings: {
                      ...prev.vitalPro.settings,
                      notifications,
                    },
                  },
                }))
              }
              onClearVitalProData={() =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...createInitialVitalProState(),
                    themeMode: prev.vitalPro.themeMode,
                  },
                }))
              }
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              db={db}
              onUpdateProfile={(profile: UserProfile) => {
                setDb((prev) => ({ ...prev, profile }));
              }}
              onUpdatePreferences={(preferences) => {
                setDb((prev) => ({ ...prev, preferences }));
              }}
              onUpdateAttendanceSettings={(attendanceSettings: AttendanceSettings) => {
                setDb((prev) => ({ ...prev, attendanceSettings }));
              }}
              onUpdateThemeMode={handleSetThemeMode}
              onUpdateVitalSettings={(settings) =>
                setDb((prev) => ({
                  ...prev,
                  vitalPro: { ...prev.vitalPro, settings },
                }))
              }
              onAddSubject={(subject: Subject) => {
                setDb((prev) => ({
                  ...prev,
                  subjects: [...prev.subjects, subject],
                }));
              }}
              onDeleteSubject={(subjectId: string) => {
                setDb((prev) => ({
                  ...prev,
                  subjects: prev.subjects.filter((s) => s.id !== subjectId),
                  preferences:
                    prev.preferences.defaultSubjectId === subjectId
                      ? { ...prev.preferences, defaultSubjectId: undefined }
                      : prev.preferences,
                }));
              }}
              onImportDatabase={(nextState) => setDb(migrateDatabase(nextState))}
              onClearSampleData={() => {
                setDb((prev) => ({
                  ...prev,
                  timetable: prev.timetable.filter((t) => !t.isSampleData),
                  focusSessions: prev.focusSessions.filter((f) => !f.isSampleData),
                  alarmHistory: prev.alarmHistory.filter((h) => !h.isSampleData),
                  analyticsRecords: prev.analyticsRecords.filter(
                    (r) => !r.isSampleData
                  ),
                  preferences: { ...prev.preferences, showSampleBaseline: false },
                }));
              }}
              onClearVitalProData={() => {
                setDb((prev) => ({
                  ...prev,
                  vitalPro: {
                    ...createInitialVitalProState(),
                    themeMode: prev.vitalPro.themeMode,
                  },
                }));
              }}
              onResetSettingsOnly={() => {
                const fresh = createInitialSampleState();
                const freshVital = createInitialVitalProState();
                setDb((prev) => ({
                  ...prev,
                  preferences: { ...fresh.preferences },
                  attendanceSettings: { ...fresh.attendanceSettings },
                  disciplineWeights: { ...fresh.disciplineWeights },
                  vitalPro: {
                    ...prev.vitalPro,
                    themeMode: freshVital.themeMode,
                    dashboardWidgets: freshVital.dashboardWidgets.map((w) => ({
                      ...w,
                    })),
                    preferredMetrics: [...freshVital.preferredMetrics],
                    settings: { ...freshVital.settings },
                  },
                }));
              }}
              onResetAllData={() => {
                clearAllJobDocBlobs().catch(() => {});
                setDb(createInitialSampleState());
              }}
            />
          )}
          </ErrorBoundary>
          <footer className="mt-10 pt-5 border-t border-white/[0.06] flex items-center justify-center gap-1.5 text-[11px] text-[#929B9B]/80 lg:hidden whitespace-nowrap">
            <span>Made in India</span>
            <Heart className="w-3 h-3 text-rose-500 fill-rose-500 shrink-0" aria-label="heart" />
          </footer>
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 min-h-[64px] pb-[env(safe-area-inset-bottom)] premium-glass-bar border-t border-white/[0.08] grid grid-cols-5 items-center"
      >
        {mobilePrimaryTabs.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`relative min-h-[52px] flex flex-col items-center justify-center gap-1 active:scale-95 transition-all ${
                isActive ? 'text-[#00D68F]' : 'text-[#929B9B]'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 w-7 h-[2.5px] rounded-full bg-[#00D68F] shadow-[0_0_12px_rgba(0,214,143,0.75)]" />
              )}
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                {item.shortLabel}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMoreOpen(true)}
          className={`relative min-h-[50px] flex flex-col items-center justify-center gap-1 active:scale-95 transition-all ${
            mobileSecondaryTabs.some((t) => t.id === activeSection)
              ? activeSection === 'health'
                ? 'text-cyan-400'
                : 'text-[#00D68F]'
              : 'text-[#929B9B]'
          }`}
        >
          {mobileSecondaryTabs.some((t) => t.id === activeSection) && (
            <span
              className={`absolute top-0 w-6 h-0.5 rounded-full ${
                activeSection === 'health' ? 'bg-cyan-400' : 'bg-[#00D68F]'
              }`}
            />
          )}
          <Menu className="w-5 h-5" />
          <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
            More
          </span>
        </button>
      </nav>

      {/* Mobile Bottom Sheet for Remaining Navigation Modules */}
      {mobileMoreOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMoreOpen(false);
          }}
          className="lg:hidden fixed inset-0 z-50 bg-[#06080B]/70 backdrop-blur-md flex items-end"
        >
          <div
            ref={moreSheetRef}
            onTouchStart={(e) => {
              const el = moreSheetRef.current;
              if (!el || el.scrollTop > 4 || e.touches.length !== 1) return;
              moreSheetDragRef.current = {
                startY: e.touches[0].clientY,
                deltaY: 0,
                active: true,
              };
            }}
            onTouchMove={(e) => {
              const drag = moreSheetDragRef.current;
              const el = moreSheetRef.current;
              if (!drag?.active || !el || e.touches.length !== 1) return;
              const dy = e.touches[0].clientY - drag.startY;
              if (dy > 0) {
                drag.deltaY = dy;
                el.style.transition = 'none';
                el.style.transform = `translate3d(0, ${Math.min(dy, 260)}px, 0)`;
              }
            }}
            onTouchEnd={() => {
              const drag = moreSheetDragRef.current;
              const el = moreSheetRef.current;
              moreSheetDragRef.current = null;
              if (!drag?.active || !el) return;
              el.style.transition = 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)';
              if (drag.deltaY > 90) {
                el.style.transform = 'translate3d(0, 100%, 0)';
                window.setTimeout(() => setMobileMoreOpen(false), 160);
              } else {
                el.style.transform = 'translate3d(0, 0, 0)';
              }
            }}
            className="mobile-sheet-enter w-full max-h-[86dvh] overflow-y-auto rounded-t-3xl bg-[#121719] border-t border-white/[0.1] px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 will-change-transform"
          >
            <div className="w-10 h-1.5 bg-white/25 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#F5F7F7]">
                  All Modules
                </h2>
                <p className="text-[11px] text-[#929B9B]">
                  Tap any tool to switch instantly
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#929B9B]"
                aria-label="Close modules menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeFocus && (
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setActiveSection('focus');
                  setFocusFullscreenOpen(true);
                }}
                className="w-full rounded-2xl bg-[#00D68F]/12 border border-[#00D68F]/35 px-4 py-3 flex items-center justify-between gap-3 active:scale-[0.98] transition-transform"
              >
                <div className="text-left min-w-0">
                  <div className="text-[11px] font-semibold text-[#00D68F]">
                    Focus Timer Running
                  </div>
                  <div className="text-xs text-[#F5F7F7] truncate">
                    {activeFocusSubjectName}
                  </div>
                </div>
                <span className="text-lg font-bold font-mono tabular-nums text-[#F5F7F7]">
                  {activeFocus.remainingSeconds >= 3600
                    ? `${String(Math.floor(activeFocus.remainingSeconds / 3600)).padStart(2, '0')}:${String(Math.floor((activeFocus.remainingSeconds % 3600) / 60)).padStart(2, '0')}:${String(activeFocus.remainingSeconds % 60).padStart(2, '0')}`
                    : `${String(Math.floor(activeFocus.remainingSeconds / 60)).padStart(2, '0')}:${String(activeFocus.remainingSeconds % 60).padStart(2, '0')}`}
                </span>
              </button>
            )}

            <div className="space-y-4 pb-2">
              {NAV_GROUP_ORDER.map((group) => {
                const items = mobileSecondaryTabs.filter(
                  (item) => item.group === group.id
                );
                if (items.length === 0) return null;
                return (
                  <div key={group.id} className="space-y-2">
                    {group.label && (
                      <div className="px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#929B9B]/80">
                        {group.label}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2.5">
                      {items.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeSection === item.id;
                        const isHealth = item.id === 'health';
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleNavigate(item.id)}
                            className={`min-h-[50px] px-3.5 rounded-2xl border flex items-center gap-2.5 text-left active:scale-[0.98] transition-transform ${
                              isActive
                                ? isHealth
                                  ? 'bg-cyan-500/15 border-cyan-500 text-cyan-400'
                                  : 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                                : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                            }`}
                          >
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isHealth ? 'text-cyan-400' : ''
                              }`}
                            />
                            <span className="text-xs font-medium truncate">
                              {item.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Global Ironclad Focus Lock Shield Portal */}
      {activeFocus && (
        <FocusLockOverlay
          db={db}
          activeSession={activeFocus}
          fullscreenOpen={focusFullscreenOpen}
          onSetFullscreenOpen={setFocusFullscreenOpen}
          onTogglePause={() =>
            setActiveFocus((prev) => (prev ? togglePauseFocusState(prev) : prev))
          }
          onCompleteSession={handleCompleteFocusSession}
          onStartEmergencyBreak={handleStartEmergencyBreak}
          onEndEmergencyBreakEarly={handleEndEmergencyBreakEarly}
          onEmergencyExit={handleEmergencyExitFocus}
          awayNotice={focusAwayNotice}
          onDismissAwayNotice={() => setFocusAwayNotice('')}
          onUpdateAmbientPrefs={(patch) => {
            setDb((prev) => ({
              ...prev,
              preferences: {
                ...prev.preferences,
                ...patch,
              },
            }));
          }}
          onUpdateOrientationMode={(focusOrientationMode) => {
            setDb((prev) => ({
              ...prev,
              preferences: {
                ...prev.preferences,
                focusOrientationMode,
              },
            }));
          }}
          onSaveQuickNote={(subjectId, title, content) => {
            const nowIso = new Date().toISOString();
            setDb((prev) => ({
              ...prev,
              studyNotes: [
                {
                  id: `note_${Date.now()}`,
                  subjectId,
                  title,
                  content,
                  createdAt: nowIso,
                  updatedAt: nowIso,
                },
                ...prev.studyNotes,
              ],
            }));
          }}
          onAddPdfDocument={(doc: PDFDocumentRecord) => {
            setDb((prev) => ({
              ...prev,
              pdfDocuments: [doc, ...prev.pdfDocuments],
            }));
          }}
          onRenamePdfDocument={(docId: string, newTitle: string) => {
            setDb((prev) => ({
              ...prev,
              pdfDocuments: prev.pdfDocuments.map((d) =>
                d.id === docId ? { ...d, title: newTitle } : d
              ),
            }));
          }}
          onDeletePdfDocument={(docId: string) => {
            setDb((prev) => {
              const nextProg = { ...prev.pdfProgress };
              delete nextProg[docId];
              return {
                ...prev,
                pdfDocuments: prev.pdfDocuments.filter((d) => d.id !== docId),
                pdfProgress: nextProg,
              };
            });
          }}
          onUpdatePdfProgress={(progress: PDFProgress, pagesDelta: number) => {
            setDb((prev) => ({
              ...prev,
              pdfDocuments: prev.pdfDocuments.map((d) =>
                d.id === progress.documentId
                  ? { ...d, lastOpenedAt: new Date().toISOString() }
                  : d
              ),
              pdfProgress: {
                ...prev.pdfProgress,
                [progress.documentId]: progress,
              },
              analyticsRecords:
                pagesDelta > 0
                  ? recordDailyDelta(prev, { pdfPagesRead: pagesDelta })
                  : prev.analyticsRecords,
            }));
          }}
          onAddStudyNote={(
            note: Omit<StudyNote, 'id' | 'createdAt' | 'updatedAt'>
          ) => {
            const nowIso = new Date().toISOString();
            setDb((prev) => ({
              ...prev,
              studyNotes: [
                {
                  ...note,
                  id: `note_${Date.now()}`,
                  createdAt: nowIso,
                  updatedAt: nowIso,
                },
                ...prev.studyNotes,
              ],
            }));
          }}
          onUpdateStudyNote={(updated: StudyNote) => {
            setDb((prev) => ({
              ...prev,
              studyNotes: prev.studyNotes.map((n) =>
                n.id === updated.id ? updated : n
              ),
            }));
          }}
          onDeleteStudyNote={(noteId: string) => {
            setDb((prev) => ({
              ...prev,
              studyNotes: prev.studyNotes.filter((n) => n.id !== noteId),
            }));
          }}
          onSaveFlashcard={(card: FlashcardItem) => {
            setDb((prev) => {
              const list = prev.flashcards || [];
              const exists = list.some((c) => c.id === card.id);
              return {
                ...prev,
                flashcards: exists
                  ? list.map((c) => (c.id === card.id ? card : c))
                  : [card, ...list],
              };
            });
          }}
          onDeleteFlashcard={(cardId: string) => {
            setDb((prev) => ({
              ...prev,
              flashcards: (prev.flashcards || []).filter(
                (c) => c.id !== cardId
              ),
            }));
          }}
          onAddCalculation={(item: CalculationHistoryItem) => {
            setDb((prev) => ({
              ...prev,
              calculatorHistory: [item, ...prev.calculatorHistory].slice(0, 50),
            }));
          }}
          onClearCalcHistory={() => {
            setDb((prev) => ({ ...prev, calculatorHistory: [] }));
          }}
        />
      )}

      {biometricLocked && !ringingAlarm && (
        <BiometricLockScreen onUnlocked={() => setBiometricLocked(false)} />
      )}
      {focusCompletionAlert && (
        <div className="alarm-backdrop-enter fixed inset-0 z-[120] flex items-center justify-center bg-black/82 p-4">
          <div className="alarm-card-enter w-full max-w-md rounded-3xl bg-[#121719] border border-[#00D68F]/40 shadow-2xl p-6 sm:p-7 text-center space-y-5 overflow-hidden relative">
            <div
              aria-hidden="true"
              className="focus-complete-halo pointer-events-none absolute left-1/2 top-10 -translate-x-1/2 h-44 w-44 rounded-full blur-2xl"
            />
            <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
              {focusCompletionAlert.ringing && (
                <>
                  <span
                    aria-hidden="true"
                    className="focus-complete-pulse pointer-events-none absolute inset-1 rounded-full border-2 border-[#00D68F]/55"
                  />
                  <span
                    aria-hidden="true"
                    className="focus-complete-pulse-delayed pointer-events-none absolute inset-1 rounded-full border-2 border-cyan-400/50"
                  />
                </>
              )}
              <div className="focus-complete-ring relative w-[78px] h-[78px] rounded-full p-[3px] shadow-[0_0_24px_-4px_rgba(0,214,143,0.45)]">
                <div className="w-full h-full rounded-full bg-[#121719] flex items-center justify-center">
                  <BellRing
                    className={`w-8 h-8 text-[#00D68F] ${
                      focusCompletionAlert.ringing ? 'alarm-bell-ring' : ''
                    }`}
                  />
                </div>
              </div>
            </div>
            <div className="relative space-y-1.5">
              <p className="text-xs font-semibold tracking-wide text-[#00D68F]">
                {focusCompletionAlert.ringing
                  ? 'Focus Session Complete · Ringing'
                  : 'Focus Session Complete'}
              </p>
              <h2 className="text-xl font-semibold text-[#F5F7F7]">
                {focusCompletionAlert.subjectName}
              </h2>
              <p className="text-sm text-[#929B9B]">
                {focusCompletionAlert.studyTarget}
              </p>
              <p className="text-xs font-mono tabular-nums text-[#F5F7F7]/80 pt-1">
                {focusCompletionAlert.actualMinutes}m completed · {focusCompletionAlert.mode} mode
              </p>
            </div>
            <div className="relative flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleDismissFocusCompletionAlert}
                className={`flex-1 min-h-[46px] rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold hover:bg-[#00C07F] transition-colors ${
                  focusCompletionAlert.ringing ? 'alarm-cta-pulse' : ''
                }`}
              >
                {focusCompletionAlert.ringing ? 'Stop Ring & Done' : 'Done'}
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDismissFocusCompletionAlert();
                  setActiveSection('focus');
                }}
                className="min-h-[46px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.12] text-sm font-medium text-[#F5F7F7] hover:bg-white/[0.04] transition-colors"
              >
                Start Next
              </button>
            </div>
          </div>
        </div>
      )}

      {wakeUpCheckPending && !ringingAlarm && !isStrictFocusActive && (
        <div className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:right-6 md:max-w-sm z-[105] rounded-2xl bg-[#121719] border border-[#00D68F]/45 shadow-2xl px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#00D68F]">Wake-Up Check</p>
            <p className="text-xs text-[#929B9B] truncate">
              {wakeUpCheckPending.alarm.label} ·{' '}
              <span className="font-mono tabular-nums text-[#F5F7F7]">
                {Math.max(
                  0,
                  Math.ceil((wakeUpCheckPending.expiresAtMs - wakeUpCheckNowMs) / 1000)
                )}
                s
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setWakeUpCheckPending(null)}
            className="shrink-0 min-h-[38px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold hover:bg-[#00C07F] transition-colors"
          >
            I&apos;m Awake!
          </button>
        </div>
      )}

      {morningBrief && !ringingAlarm && !isStrictFocusActive && (() => {
        const today = getTodayDateStr();
        const todayDay = getCurrentDayOfWeek();
        const nowObj = new Date();
        const nowHHMM = `${String(nowObj.getHours()).padStart(2, '0')}:${String(
          nowObj.getMinutes()
        ).padStart(2, '0')}`;
        const todayTarget = db.dailyTargets.find((t) => t.date === today);
        const activePlan =
          db.studyPlans.find((p) => p.id === db.activeStudyPlanId) || null;
        const pendingPlanTasks = activePlan
          ? (activePlan.days.find((d) => d.date === today)?.tasks || []).filter(
              (t) => t.status === 'pending'
            ).length
          : 0;
        const nextSlot = [...db.timetable]
          .filter(
            (slot) =>
              (slot.dayOfWeek === todayDay || slot.dayOfWeek === 'Daily') &&
              slot.status === 'pending' &&
              slot.endTime > nowHHMM
          )
          .sort((a, b) => a.startTime.localeCompare(b.startTime))[0];

        const handleLogMorningWater = () => {
          if (morningBrief.waterLogged) return;
          const timeHHMM = `${String(new Date().getHours()).padStart(2, '0')}:${String(
            new Date().getMinutes()
          ).padStart(2, '0')}`;
          const logId = `hyd_${Date.now()}`;
          setDb((prev) => ({
            ...prev,
            vitalPro: {
              ...prev.vitalPro,
              hydrationLogs: [
                {
                  id: logId,
                  date: today,
                  amountMl: 250,
                  timeHHMM,
                  beverage: 'Water',
                  createdAt: new Date().toISOString(),
                },
                ...prev.vitalPro.hydrationLogs,
              ],
            },
          }));
          setMorningBrief((prev) => (prev ? { ...prev, waterLogged: true } : prev));
        };

        return (
          <div
            className={`fixed left-4 right-4 md:left-auto md:right-6 md:w-full md:max-w-sm z-[115] rounded-2xl bg-[#121719] border border-[#00D68F]/40 shadow-2xl p-4 space-y-3 ${
              wakeUpCheckPending ? 'bottom-40 md:bottom-24' : 'bottom-20 md:bottom-6'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/25 flex items-center justify-center shrink-0">
                  <Sunrise className="w-4 h-4 text-[#00D68F]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#00D68F]">Morning Brief</p>
                  <p className="text-xs text-[#F5F7F7] font-medium truncate">
                    Good start · {morningBrief.alarmLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close Morning Brief"
                onClick={() => setMorningBrief(null)}
                className="p-1 rounded-lg text-[#929B9B] hover:text-[#F5F7F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] px-3 py-2.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#929B9B]">Today&apos;s target</span>
                <span className="font-mono tabular-nums text-[#F5F7F7] font-medium">
                  {todayTarget
                    ? `${todayTarget.completedMinutes}/${todayTarget.targetMinutes}m`
                    : `${db.preferences.focusDefaultDurationMinutes ?? 45}m focus`}
                </span>
              </div>
              {pendingPlanTasks > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#929B9B]">Pending study tasks</span>
                  <span className="font-mono tabular-nums text-[#F5F7F7] font-medium">
                    {pendingPlanTasks}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#929B9B]">Next slot</span>
                <span className="text-[#F5F7F7] font-medium truncate max-w-[190px]">
                  {nextSlot ? `${nextSlot.startTime} · ${nextSlot.title}` : 'Open schedule'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMorningBrief(null);
                  setActiveSection('focus');
                }}
                className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold hover:bg-[#00C07F] transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <Target className="w-3.5 h-3.5" />
                Start Focus
              </button>
              <button
                type="button"
                disabled={morningBrief.waterLogged}
                onClick={handleLogMorningWater}
                className={`flex-1 min-h-[38px] px-3 rounded-xl border text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 ${
                  morningBrief.waterLogged
                    ? 'bg-[#00D68F]/10 border-[#00D68F]/35 text-[#00D68F]'
                    : 'bg-[#0D1012] border-white/[0.1] text-[#F5F7F7] hover:bg-white/[0.04]'
                }`}
              >
                <Droplets className="w-3.5 h-3.5" />
                {morningBrief.waterLogged ? '250ml Logged' : '+250ml Water'}
              </button>
            </div>
          </div>
        );
      })()}

      {missedAlarmNotice && !ringingAlarm && !isStrictFocusActive && !morningBrief && (
        <div className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:right-6 md:max-w-sm z-[112] rounded-2xl bg-[#121719] border border-amber-500/40 shadow-2xl px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-amber-400">Missed Alarm</p>
            <p className="text-xs text-[#929B9B] truncate">
              {missedAlarmNotice.alarmLabel}
              {missedAlarmNotice.time ? ` (${missedAlarmNotice.time})` : ''} — check battery &amp; volume settings.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMissedAlarmNotice(null);
                setActiveSection('alarm');
              }}
              className="min-h-[34px] px-2.5 rounded-lg bg-amber-400 text-[#050607] text-[11px] font-semibold hover:bg-amber-300"
            >
              Inspect
            </button>
            <button
              type="button"
              aria-label="Dismiss missed alarm notice"
              onClick={() => setMissedAlarmNotice(null)}
              className="p-1.5 rounded-lg text-[#929B9B] hover:text-[#F5F7F7]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {showFirstTimeGuide && !isStrictFocusActive && (
        <FirstTimeGuideModal
          profile={db.profile}
          currentPresetModules={db.preferences.enabledNavSections}
          onApplySetup={(patch) => {
            setDb((prev) => ({
              ...prev,
              profile: {
                ...prev.profile,
                ...(patch.fullName !== undefined ? { fullName: patch.fullName } : {}),
                ...(patch.examGoal !== undefined ? { examGoal: patch.examGoal } : {}),
                ...(patch.dailyStudyTargetMinutes !== undefined
                  ? { dailyStudyTargetMinutes: patch.dailyStudyTargetMinutes }
                  : {}),
                ...(patch.preferredWakeTime !== undefined
                  ? { preferredWakeTime: patch.preferredWakeTime }
                  : {}),
              },
              preferences: {
                ...prev.preferences,
                ...(patch.dailyStudyTargetMinutes !== undefined
                  ? { dailyStudyGoalHours: Math.round(patch.dailyStudyTargetMinutes / 60) }
                  : {}),
                ...(patch.enabledNavSections
                  ? { enabledNavSections: patch.enabledNavSections }
                  : {}),
              },
            }));
          }}
          onClose={() => setShowFirstTimeGuide(false)}
        />
      )}

      {showSplash && !isStrictFocusActive && (
        <LearvexaSplashScreen onDone={() => setShowSplash(false)} />
      )}
    </div>
  );
}
