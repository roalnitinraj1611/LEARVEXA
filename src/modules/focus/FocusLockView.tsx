import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellOff,
  BellRing,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Headphones,
  HelpCircle,
  History,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Play,
  Plus,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  ActiveFocusState,
  AmbientSoundId,
  AppDatabaseState,
  DayOfWeek,
  FocusBackgroundPresetId,
  FocusCompletionToneId,
  FocusModeType,
  FocusSession,
  NavSection,
  ScheduledFocusRule,
  Subject,
} from '../../core/types';
import { formatMinutesAsHours } from '../../core/storage';
import { SetupModal } from '../../components/SetupModal';
import { ProBadge } from '../../components/ProBadge';
import {
  computeWindowDurationMinutes,
  focusCompletionRingEngine,
  getNextArmedAutoLock,
  getTodayDateKey,
  parseTimeToMinutes,
  playFocusTransitionChime,
} from '../../core/focusLockEngine';
import {
  FOCUS_AMBIENT_SOUNDS,
  FOCUS_COMPLETION_TONES,
  focusAmbientEngine,
  getAmbientSoundInfo,
  getCompletionToneInfo,
} from '../../core/focusAmbientEngine';
import {
  DEFAULT_FOCUS_BG_PRESET,
  FOCUS_BG_PRESETS,
  isRainyPreset,
} from '../../core/focusProBackground';
import {
  FocusTimePicker,
  addMinutesToHHMM,
  formatHHMMTo12Hour,
  getCurrentHHMM,
} from './FocusTimePicker';
import { isNativeCapacitor } from '../../core/nativeNotifications';
import {
  getNativeDndStatus,
  NativeDndStatus,
  openNativeDndSettings,
} from '../../core/nativeAndroid';
import { FlexibleAppBlockerCard } from './FlexibleAppBlockerCard';
import {
  FocusGuideVariant,
  FocusPermissionGuideSheet,
  hasSeenFocusGuide,
  markFocusGuideSeen,
} from './FocusPermissionGuideSheet';

interface FocusLockViewProps {
  db: AppDatabaseState;
  activeSession: ActiveFocusState | null;
  lastCompletedSession: FocusSession | null;
  completionAlertOpen?: boolean;
  onDismissLastReport: () => void;
  onSetFullscreenOpen: (open: boolean) => void;
  onStartSession: (config: {
    subjectId: string;
    studyTarget: string;
    mode: FocusModeType;
    plannedMinutes: number;
    remainingSecondsOverride?: number;
    allowPdfInsideLock?: boolean;
  }) => void;
  onSaveFocusSchedule: (rule: ScheduledFocusRule) => void;
  onDeleteFocusSchedule: (ruleId: string) => void;
  onDeleteFocusSession?: (sessionId: string) => void;
  onClearFocusHistory?: () => void;
  onAddSubject?: (subject: Subject) => void;
  onUpdateCompletionAlertPrefs: (patch: {
    focusCompletionSound?: boolean;
    focusCompletionToneId?: FocusCompletionToneId;
    focusCompletionNotification?: boolean;
    focusCompletionVibration?: boolean;
    focusAmbientSound?: AmbientSoundId;
    focusAmbientVolume?: number;
    focusBgPreset?: FocusBackgroundPresetId;
    focusRainEffectEnabled?: boolean;
    focusAppBlockerEnabled?: boolean;
    focusBlockedAppPackages?: string[];
    focusBlockedAppLabels?: Record<string, string>;
  }) => void;
  onNavigate: (section: NavSection) => void;
}

type FocusTab = 'focus' | 'schedules' | 'history';

const PRESET_DURATIONS = [25, 45, 60, 90, 120];
const QUICK_END_OFFSETS = [
  { label: '+30m', minutes: 30 },
  { label: '+45m', minutes: 45 },
  { label: '+1h', minutes: 60 },
  { label: '+1.5h', minutes: 90 },
  { label: '+2h', minutes: 120 },
  { label: '+3h', minutes: 180 },
];
const WEEK_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const FOCUS_PRESETS: Array<{
  id: string;
  title: string;
  minutes: number;
  mode: FocusModeType;
  ambient: AmbientSoundId;
  tone: FocusCompletionToneId;
  desc: string;
}> = [
  {
    id: 'exam_sprint',
    title: 'Exam Sprint',
    minutes: 90,
    mode: 'Strict',
    ambient: 'vip_brown_shield',
    tone: 'vip_zen_gong',
    desc: '90m · Brown Shield',
  },
  {
    id: 'recall_revision',
    title: 'Revision',
    minutes: 50,
    mode: 'Strict',
    ambient: 'vip_binaural_theta',
    tone: 'vip_crystal_bowl',
    desc: '50m · Theta 6 Hz',
  },
  {
    id: 'speed_practice',
    title: 'Quick Sprint',
    minutes: 25,
    mode: 'Strict',
    ambient: 'vip_binaural_alpha',
    tone: 'vip_royal_bell',
    desc: '25m · Alpha 10 Hz',
  },
];

export const FocusLockView: React.FC<FocusLockViewProps> = ({
  db,
  activeSession,
  lastCompletedSession,
  completionAlertOpen = false,
  onDismissLastReport,
  onSetFullscreenOpen,
  onStartSession,
  onSaveFocusSchedule,
  onDeleteFocusSchedule,
  onDeleteFocusSession,
  onClearFocusHistory,
  onAddSubject,
  onUpdateCompletionAlertPrefs,
  onNavigate,
}) => {
  const resolveDefaultSubjectId = () => {
    const pref = db.preferences.defaultSubjectId;
    if (pref === 'general') return 'general';
    if (pref && db.subjects.some((s) => s.id === pref)) return pref;
    return db.subjects[0]?.id || 'general';
  };

  const [activeTab, setActiveTab] = useState<FocusTab>('focus');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [selectedSubjectId, setSelectedSubjectId] = useState(resolveDefaultSubjectId);
  const [showQuickAddSubject, setShowQuickAddSubject] = useState(false);
  const [quickSubjectName, setQuickSubjectName] = useState('');
  const [studyTarget, setStudyTarget] = useState('');
  const [mode, setMode] = useState<FocusModeType>(
    () => db.preferences.focusDefaultMode ?? 'Strict'
  );
  const [durationMinutes, setDurationMinutes] = useState(
    () => db.preferences.focusDefaultDurationMinutes ?? 60
  );
  const [durationHoursInput, setDurationHoursInput] = useState(() =>
    String(Math.floor((db.preferences.focusDefaultDurationMinutes ?? 60) / 60))
  );
  const [durationMinsInput, setDurationMinsInput] = useState(() =>
    String((db.preferences.focusDefaultDurationMinutes ?? 60) % 60)
  );
  const [useCustomWindow, setUseCustomWindow] = useState(false);
  const [customStart, setCustomStart] = useState(() => getCurrentHHMM());
  const [customEnd, setCustomEnd] = useState(() =>
    addMinutesToHHMM(getCurrentHHMM(), 60)
  );
  const [startPinnedToNow, setStartPinnedToNow] = useState(true);
  const [showCustomStartEditor, setShowCustomStartEditor] = useState(false);
  const [allowPdfInsideLock, setAllowPdfInsideLock] = useState(true);
  const [scheduleSavedBanner, setScheduleSavedBanner] = useState('');
  const [confirmDeleteRuleId, setConfirmDeleteRuleId] = useState<string | null>(null);

  // Auto-Lock Schedule Creator State
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [schedTitle, setSchedTitle] = useState('');
  const [schedSubjectId, setSchedSubjectId] = useState(resolveDefaultSubjectId);
  const [schedTarget, setSchedTarget] = useState('');
  const [schedStart, setSchedStart] = useState(() => getCurrentHHMM());
  const [schedEnd, setSchedEnd] = useState(() =>
    addMinutesToHHMM(getCurrentHHMM(), 60)
  );
  const [schedDays, setSchedDays] = useState<DayOfWeek[]>([]);
  const [schedMode, setSchedMode] = useState<FocusModeType>('Strict');
  const [schedAllowPdf, setSchedAllowPdf] = useState(true);

  // Wall-clock Rest Timer State (survives backgrounding + plays chime at 00:00)
  const [breakDurationMins, setBreakDurationMins] = useState(10);
  const [breakSecondsLeft, setBreakSecondsLeft] = useState(10 * 60);
  const [breakEndsAtMs, setBreakEndsAtMs] = useState<number | null>(null);
  const [breakDoneBanner, setBreakDoneBanner] = useState(false);

  const [notifPermission, setNotifPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      return 'unsupported';
    }
    return Notification.permission;
  });
  const [openSetting, setOpenSetting] = useState<'sound' | 'alerts' | 'image' | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [previewingAmbientId, setPreviewingAmbientId] = useState<AmbientSoundId | null>(null);
  const [activeProtocolId, setActiveProtocolId] = useState<string | null>(null);
  const ambientPreviewTimerRef = useRef<number | null>(null);
  const setupVolumeTimerRef = useRef<number | null>(null);
  const [dndStatus, setDndStatus] = useState<NativeDndStatus | null>(null);
  const [guideVariant, setGuideVariant] = useState<FocusGuideVariant | null>(null);
  const pendingStartAfterGuideRef = useRef<boolean>(false);

  const selectedAmbientId: AmbientSoundId =
    db.preferences.focusAmbientSound ?? 'none';
  const ambientVolume = db.preferences.focusAmbientVolume ?? 45;
  const [localSetupVolume, setLocalSetupVolume] = useState(ambientVolume);
  const localSetupVolumeRef = useRef(ambientVolume);
  localSetupVolumeRef.current = localSetupVolume;
  const onUpdateCompletionAlertPrefsRef = useRef(onUpdateCompletionAlertPrefs);
  onUpdateCompletionAlertPrefsRef.current = onUpdateCompletionAlertPrefs;
  const selectedCompletionToneId: FocusCompletionToneId =
    db.preferences.focusCompletionToneId ?? 'classic_chime';

  useEffect(() => {
    setLocalSetupVolume(ambientVolume);
  }, [ambientVolume]);

  useEffect(() => {
    return () => {
      if (setupVolumeTimerRef.current !== null) {
        window.clearTimeout(setupVolumeTimerRef.current);
        setupVolumeTimerRef.current = null;
        onUpdateCompletionAlertPrefsRef.current({
          focusAmbientVolume: localSetupVolumeRef.current,
        });
      }
    };
  }, []);

  const [reportAutoSkipLeft, setReportAutoSkipLeft] = useState(5);
  const onDismissLastReportRef = useRef(onDismissLastReport);
  onDismissLastReportRef.current = onDismissLastReport;

  // Auto-skip the post-session Breathing / Eye Care banner 5s after it becomes visible
  useEffect(() => {
    if (!lastCompletedSession || activeSession || completionAlertOpen) {
      setReportAutoSkipLeft(5);
      return;
    }
    let remaining = 5;
    setReportAutoSkipLeft(remaining);
    const id = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        window.clearInterval(id);
        setReportAutoSkipLeft(0);
        onDismissLastReportRef.current();
      } else {
        setReportAutoSkipLeft(remaining);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [lastCompletedSession?.id, activeSession !== null, completionAlertOpen]);

  // Keep "Ends around" & upcoming schedule countdown live
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Check native Android Do Not Disturb access status and re-check on return from Settings
  useEffect(() => {
    if (!isNativeCapacitor()) return;
    let active = true;
    const refreshDnd = () => {
      void getNativeDndStatus().then((status) => {
        if (active) setDndStatus(status);
      });
    };
    refreshDnd();
    const onVis = () => {
      if (document.visibilityState === 'visible') refreshDnd();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const activeSessionRef = useRef<ActiveFocusState | null>(activeSession);
  activeSessionRef.current = activeSession;

  useEffect(() => {
    return () => {
      if (ambientPreviewTimerRef.current !== null) {
        window.clearTimeout(ambientPreviewTimerRef.current);
        ambientPreviewTimerRef.current = null;
      }
      if (!activeSessionRef.current) {
        focusAmbientEngine.stop();
      }
    };
  }, []);

  // Wall-clock Rest Timer tick + background visibility recovery
  useEffect(() => {
    if (breakEndsAtMs === null) return;
    const syncBreak = () => {
      const rem = Math.ceil((breakEndsAtMs - Date.now()) / 1000);
      if (rem <= 0) {
        setBreakEndsAtMs(null);
        setBreakSecondsLeft(0);
        setBreakDoneBanner(true);
        playFocusTransitionChime('resume');
      } else {
        setBreakSecondsLeft(rem);
      }
    };
    syncBreak();
    const id = window.setInterval(syncBreak, 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncBreak();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [breakEndsAtMs]);

  useEffect(() => {
    const pref = db.preferences.defaultSubjectId;
    if (pref === 'general') {
      setSelectedSubjectId('general');
      setSchedSubjectId('general');
    } else if (pref && db.subjects.some((s) => s.id === pref)) {
      setSelectedSubjectId(pref);
      setSchedSubjectId(pref);
    }
  }, [db.preferences.defaultSubjectId, db.subjects]);

  // Keep Start pinned to live present time
  useEffect(() => {
    if (!useCustomWindow || !startPinnedToNow) return;
    const syncNow = () => {
      const nowHHMM = getCurrentHHMM();
      setCustomStart((prev) => (prev === nowHHMM ? prev : nowHHMM));
    };
    syncNow();
    const interval = window.setInterval(syncNow, 15_000);
    return () => clearInterval(interval);
  }, [useCustomWindow, startPinnedToNow]);

  const handlePreviewAmbient = (id: AmbientSoundId) => {
    if (ambientPreviewTimerRef.current !== null) {
      window.clearTimeout(ambientPreviewTimerRef.current);
      ambientPreviewTimerRef.current = null;
    }
    if (id === 'none' || previewingAmbientId === id) {
      focusAmbientEngine.stop();
      setPreviewingAmbientId(null);
      return;
    }
    setPreviewingAmbientId(id);
    focusAmbientEngine.preview(id, localSetupVolume, 4500);
    ambientPreviewTimerRef.current = window.setTimeout(() => {
      setPreviewingAmbientId((curr) => (curr === id ? null : curr));
    }, 4600);
  };

  const handleApplyPreset = (preset: (typeof FOCUS_PRESETS)[number]) => {
    setUseCustomWindow(false);
    setDurationMinutes(preset.minutes);
    setDurationHoursInput(String(Math.floor(preset.minutes / 60)));
    setDurationMinsInput(String(preset.minutes % 60));
    setMode(preset.mode);
    setActiveProtocolId(preset.id);
    onUpdateCompletionAlertPrefs({
      focusAmbientSound: preset.ambient,
      focusCompletionToneId: preset.tone,
      focusCompletionSound: true,
    });
  };

  const handleRequestNotifPermission = async () => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      setNotifPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      // Ignore blocked permission requests
    }
  };

  const handleToggleCustomWindow = () => {
    setActiveProtocolId(null);
    if (!useCustomWindow) {
      const nowHHMM = getCurrentHHMM();
      setCustomStart(nowHHMM);
      setCustomEnd(addMinutesToHHMM(nowHHMM, durationMinutes));
      setStartPinnedToNow(true);
      setShowCustomStartEditor(false);
      setUseCustomWindow(true);
    } else {
      setUseCustomWindow(false);
    }
  };

  const handleSnapStartToNow = () => {
    const nowHHMM = getCurrentHHMM();
    setCustomStart(nowHHMM);
    setStartPinnedToNow(true);
    setShowCustomStartEditor(false);
    if (customEnd === nowHHMM) {
      setCustomEnd(addMinutesToHHMM(nowHHMM, 60));
    }
  };

  const handleChangeCustomStart = (nextHHMM: string) => {
    setCustomStart(nextHHMM);
    setStartPinnedToNow(false);
  };

  const handleQuickEndOffset = (deltaMinutes: number) => {
    const baseStart = startPinnedToNow ? getCurrentHHMM() : customStart;
    if (startPinnedToNow) setCustomStart(baseStart);
    setCustomEnd(addMinutesToHHMM(baseStart, deltaMinutes));
  };

  const getCustomWindowPlan = (): {
    isFutureToday: boolean;
    crossesMidnight: boolean;
    plannedMinutes: number;
    remainingSecondsNow: number;
  } => {
    const now = new Date(nowTick);
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const effectiveStart = startPinnedToNow ? getCurrentHHMM(now) : customStart;
    const startSec = parseTimeToMinutes(effectiveStart) * 60;
    const endSec = parseTimeToMinutes(customEnd) * 60;
    const plannedMinutes = computeWindowDurationMinutes(effectiveStart, customEnd);
    const crossesMidnight = endSec <= startSec;
    const insideOvernightTail = crossesMidnight && nowSec < endSec;

    if (!startPinnedToNow && !insideOvernightTail && startSec > nowSec + 30) {
      return {
        isFutureToday: true,
        crossesMidnight,
        plannedMinutes,
        remainingSecondsNow: plannedMinutes * 60,
      };
    }

    let rem = crossesMidnight
      ? nowSec >= startSec
        ? 86400 - nowSec + endSec
        : endSec - nowSec
      : endSec - nowSec;

    if (rem <= 0) rem = plannedMinutes * 60;
    return {
      isFutureToday: false,
      crossesMidnight,
      plannedMinutes,
      remainingSecondsNow: Math.max(60, rem),
    };
  };

  const applyPresetDuration = (mins: number) => {
    const safe = Math.max(1, Math.min(720, mins));
    setActiveProtocolId(null);
    setDurationMinutes(safe);
    setDurationHoursInput(String(Math.floor(safe / 60)));
    setDurationMinsInput(String(safe % 60));
  };

  const handleHoursInputChange = (raw: string) => {
    const cleaned = raw.replace(/\D/g, '').slice(0, 2);
    setActiveProtocolId(null);
    setDurationHoursInput(cleaned);
    const hrs = Math.min(12, cleaned === '' ? 0 : Number(cleaned));
    const mins = durationMinsInput === '' ? 0 : Number(durationMinsInput);
    setDurationMinutes(Math.min(720, Math.max(0, hrs * 60 + mins)));
  };

  const handleMinutesInputChange = (raw: string) => {
    const cleaned = raw.replace(/\D/g, '').slice(0, 3);
    setActiveProtocolId(null);
    setDurationMinsInput(cleaned);
    const hrs = Math.min(12, durationHoursInput === '' ? 0 : Number(durationHoursInput));
    const mins = cleaned === '' ? 0 : Number(cleaned);
    setDurationMinutes(Math.min(720, Math.max(0, hrs * 60 + mins)));
  };

  const normalizeDurationInputs = () => {
    const hrs = durationHoursInput === '' ? 0 : Number(durationHoursInput);
    const mins = durationMinsInput === '' ? 0 : Number(durationMinsInput);
    const total = Math.max(1, Math.min(720, hrs * 60 + mins));
    setDurationMinutes(total);
    setDurationHoursInput(String(Math.floor(total / 60)));
    setDurationMinsInput(String(total % 60));
  };

  const selectedSubjectName =
    db.subjects.find((s) => s.id === selectedSubjectId)?.name || 'General Study';

  const executeStartSession = () => {
    const cleanTarget = studyTarget.trim() || `${selectedSubjectName} Session`;

    if (useCustomWindow) {
      const effectiveStart = startPinnedToNow ? getCurrentHHMM() : customStart;
      if (effectiveStart === customEnd) {
        setScheduleSavedBanner('Start time and end time cannot be the same.');
        return;
      }
      const plan = getCustomWindowPlan();
      if (plan.isFutureToday) {
        const newRule: ScheduledFocusRule = {
          id: `fsched_${Date.now()}`,
          title: cleanTarget,
          subjectId: selectedSubjectId,
          studyTarget: cleanTarget,
          startTime: effectiveStart,
          endTime: customEnd,
          days: [],
          oneTimeDate: getTodayDateKey(),
          mode: mode === 'Normal' ? 'Strict' : mode,
          enabled: true,
          autoFullscreen: true,
          allowPdfInsideLock,
          createdAt: new Date().toISOString(),
        };
        onSaveFocusSchedule(newRule);
        setUseCustomWindow(false);
        setScheduleSavedBanner(
          `One-time lock armed for today (${formatHHMMTo12Hour(effectiveStart)} – ${formatHHMMTo12Hour(customEnd)}).`
        );
        return;
      }

      onStartSession({
        subjectId: selectedSubjectId,
        studyTarget: cleanTarget,
        mode,
        plannedMinutes: plan.plannedMinutes,
        remainingSecondsOverride: plan.remainingSecondsNow,
        allowPdfInsideLock,
      });
    } else {
      onStartSession({
        subjectId: selectedSubjectId,
        studyTarget: cleanTarget,
        mode,
        plannedMinutes: durationMinutes,
        allowPdfInsideLock,
      });
    }

    if (mode !== 'Normal' || db.preferences.focusFullscreenPreferred !== false) {
      try {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } catch {
        // Ignore if blocked by WebView or iframe policy
      }
    }
    onSetFullscreenOpen(true);
  };

  const handleStart = () => {
    if (ambientPreviewTimerRef.current !== null) {
      window.clearTimeout(ambientPreviewTimerRef.current);
      ambientPreviewTimerRef.current = null;
    }
    setPreviewingAmbientId(null);
    focusAmbientEngine.stop();
    if (setupVolumeTimerRef.current !== null) {
      window.clearTimeout(setupVolumeTimerRef.current);
      setupVolumeTimerRef.current = null;
      onUpdateCompletionAlertPrefs({ focusAmbientVolume: localSetupVolume });
    }
    if (!useCustomWindow && durationMinutes < 1) {
      normalizeDurationInputs();
      return;
    }

    const isImmediateStart = !(useCustomWindow && getCustomWindowPlan().isFutureToday);
    if (isImmediateStart && (mode === 'Strict' || mode === 'DedicatedKiosk')) {
      const pinVariant: FocusGuideVariant =
        mode === 'DedicatedKiosk' ? 'kiosk_pin' : 'strict_pin';
      if (!hasSeenFocusGuide(pinVariant)) {
        pendingStartAfterGuideRef.current = true;
        setGuideVariant(pinVariant);
        return;
      }
    }

    executeStartSession();
  };

  const handleSaveNewSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (schedStart === schedEnd) {
      setScheduleSavedBanner('Start time and end time cannot be the same.');
      return;
    }
    const subName =
      db.subjects.find((s) => s.id === schedSubjectId)?.name || 'General Study';
    const cleanTitle = schedTitle.trim() || `${subName} Focus`;
    onSaveFocusSchedule({
      id: `fsched_${Date.now()}`,
      title: cleanTitle,
      subjectId: schedSubjectId,
      studyTarget: schedTarget.trim() || cleanTitle,
      startTime: schedStart,
      endTime: schedEnd,
      days: schedDays,
      mode: schedMode === 'Normal' ? 'Strict' : schedMode,
      enabled: true,
      autoFullscreen: true,
      allowPdfInsideLock: schedAllowPdf,
      createdAt: new Date().toISOString(),
    });
    setSchedTitle('');
    setSchedTarget('');
    setSchedDays([]);
    setShowScheduleModal(false);
    setScheduleSavedBanner(
      `Auto-lock saved (${formatHHMMTo12Hour(schedStart)} – ${formatHHMMTo12Hour(schedEnd)}).`
    );
  };

  const handleToggleRestTimer = () => {
    setBreakDoneBanner(false);
    if (breakEndsAtMs !== null) {
      const rem = Math.max(0, Math.ceil((breakEndsAtMs - Date.now()) / 1000));
      setBreakSecondsLeft(rem);
      setBreakEndsAtMs(null);
      return;
    }
    const startSecs = breakSecondsLeft === 0 ? breakDurationMins * 60 : breakSecondsLeft;
    setBreakSecondsLeft(startSecs);
    setBreakEndsAtMs(Date.now() + startSecs * 1000);
  };

  const handleResetRestTimer = () => {
    setBreakEndsAtMs(null);
    setBreakDoneBanner(false);
    setBreakSecondsLeft(breakDurationMins * 60);
  };

  const visibleHistory = useMemo(
    () =>
      db.preferences.showSampleBaseline
        ? db.focusSessions
        : db.focusSessions.filter((s) => !s.isSampleData),
    [db.focusSessions, db.preferences.showSampleBaseline]
  );

  const historyStats = useMemo(() => {
    const todayKey = getTodayDateKey(nowTick);
    let todayCount = 0;
    let totalMinutes = 0;
    let completedCount = 0;
    for (const s of visibleHistory) {
      totalMinutes += s.actualMinutes || 0;
      if (s.status === 'completed') completedCount += 1;
      const ms = s.startTime ? new Date(s.startTime).getTime() : NaN;
      const d = Number.isFinite(ms) ? getTodayDateKey(ms) : '';
      if (d === todayKey) todayCount += 1;
    }
    return { todayCount, totalMinutes, completedCount };
  }, [visibleHistory, nowTick]);

  const activeSubject = db.subjects.find(
    (s) => s.id === (activeSession?.subjectId || selectedSubjectId)
  );
  const nextArmed = getNextArmedAutoLock(db, nowTick);
  const customPlan = useCustomWindow ? getCustomWindowPlan() : null;
  const schedules = db.focusSchedules || [];
  const endsAroundLabel = formatHHMMTo12Hour(
    addMinutesToHHMM(getCurrentHHMM(new Date(nowTick)), Math.max(1, durationMinutes))
  );
  const effectiveCustomStart = startPinnedToNow ? getCurrentHHMM(new Date(nowTick)) : customStart;
  const isCustomWindowSameTime = useCustomWindow && effectiveCustomStart === customEnd;
  const activeBgPreset: FocusBackgroundPresetId =
    db.preferences.focusBgPreset ?? DEFAULT_FOCUS_BG_PRESET;
  const activeBgName =
    activeBgPreset === 'custom'
      ? db.preferences.focusBgCustomName || 'Custom Photo'
      : FOCUS_BG_PRESETS.find((p) => p.id === activeBgPreset)?.name ?? 'Mossy Forest Rain';

  const alertsSummary = useMemo(() => {
    const channels: string[] = [];
    if (db.preferences.focusCompletionSound !== false) channels.push('Ring');
    if (db.preferences.focusCompletionNotification !== false) channels.push('Alert');
    if (db.preferences.focusCompletionVibration !== false) channels.push('Vibrate');
    if (channels.length === 0) return 'Muted';
    return `${channels.join(', ')} · ${getCompletionToneInfo(selectedCompletionToneId).name}`;
  }, [
    db.preferences.focusCompletionSound,
    db.preferences.focusCompletionNotification,
    db.preferences.focusCompletionVibration,
    selectedCompletionToneId,
  ]);

  const formatSessionTimestamp = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const dateKey = getTodayDateKey(d.getTime());
    const todayKey = getTodayDateKey(nowTick);
    const yesterdayKey = getTodayDateKey(nowTick - 86_400_000);
    const timeLabel = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (dateKey === todayKey) return `Today · ${timeLabel}`;
    if (dateKey === yesterdayKey) return `Yesterday · ${timeLabel}`;
    const dayLabel = d.toLocaleDateString([], { day: 'numeric', month: 'short' });
    return `${dayLabel} · ${timeLabel}`;
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Clean Header + 3-Tab Segmented Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F7F7]">Focus Lock</h1>
          <p className="text-xs text-[#929B9B] mt-0.5">
            Distraction-free study sessions &amp; automatic lock windows
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Focus Lock sections"
          className="inline-flex p-1 rounded-xl bg-[#121719] border border-white/[0.08] self-start sm:self-auto w-full sm:w-auto"
        >
          {(
            [
              { id: 'focus', label: 'Focus', count: 0, icon: Lock },
              { id: 'schedules', label: 'Schedules', count: schedules.length, icon: CalendarClock },
              { id: 'history', label: 'History', count: visibleHistory.length, icon: History },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 sm:flex-none min-h-[38px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  selected
                    ? 'bg-[#00D68F]/15 text-[#00D68F] font-semibold'
                    : 'text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span className="text-[10px] font-mono tabular-nums opacity-75">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Session Mini Banner (when Normal mode is minimized) */}
      {activeSession && (
        <div className="rounded-2xl bg-[#121719] border border-[#00D68F]/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#00D68F]">
              Active {activeSession.mode} Session
            </p>
            <p className="mt-0.5 text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
              {activeSubject?.name || 'General Study'} · {activeSession.studyTarget}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xl font-bold font-mono tabular-nums text-[#F5F7F7]">
              {activeSession.remainingSeconds >= 3600
                ? `${String(Math.floor(activeSession.remainingSeconds / 3600)).padStart(2, '0')}:${String(Math.floor((activeSession.remainingSeconds % 3600) / 60)).padStart(2, '0')}:${String(activeSession.remainingSeconds % 60).padStart(2, '0')}`
                : `${String(Math.floor(activeSession.remainingSeconds / 60)).padStart(2, '0')}:${String(activeSession.remainingSeconds % 60).padStart(2, '0')}`}
            </span>
            <button
              type="button"
              onClick={() => onSetFullscreenOpen(true)}
              className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Maximize2 className="w-4 h-4" />
              Open Focus Screen
            </button>
          </div>
        </div>
      )}

      {/* Next Armed Auto-Lock Banner (consistent 12h AM/PM) */}
      {nextArmed && !activeSession && (
        <div className="rounded-2xl bg-[#121719] border border-[#00D68F]/30 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#00D68F]/12 border border-[#00D68F]/25 flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4 text-[#00D68F]" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#00D68F]">
                Next Auto-Lock · in {formatMinutesAsHours(nextArmed.startsInMinutes)}
                {nextArmed.rule.oneTimeDate ? ' · Today only' : ''}
              </p>
              <p className="text-xs sm:text-sm font-semibold text-[#F5F7F7] truncate">
                {nextArmed.rule.title} ({formatHHMMTo12Hour(nextArmed.rule.startTime)} –{' '}
                {formatHHMMTo12Hour(nextArmed.rule.endTime)})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('schedules')}
            className="text-xs font-medium text-[#00D68F] hover:underline self-start sm:self-auto shrink-0"
          >
            Manage
          </button>
        </div>
      )}

      {scheduleSavedBanner && (
        <div className="rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/35 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-[#00D68F]">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {scheduleSavedBanner}
          </span>
          <button
            type="button"
            onClick={() => setScheduleSavedBanner('')}
            className="text-xs underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Session Completion Report Banner (auto-skips after 5s) */}
      {lastCompletedSession && !activeSession && (
        <div className="relative overflow-hidden rounded-2xl bg-[#121719] border border-[#00D68F]/35 p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#00D68F]">Session Completed</p>
              <p className="mt-0.5 text-sm sm:text-base font-semibold text-[#F5F7F7] truncate">
                {lastCompletedSession.studyTarget}
              </p>
              <p className="mt-0.5 text-xs text-[#929B9B] font-mono tabular-nums">
                {lastCompletedSession.mode} · {lastCompletedSession.actualMinutes}m /{' '}
                {lastCompletedSession.plannedMinutes}m
                {lastCompletedSession.notes ? ` · ${lastCompletedSession.notes}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissLastReport}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-mono tabular-nums text-[#929B9B] hover:text-[#F5F7F7] self-start sm:self-auto shrink-0"
            >
              Done{!completionAlertOpen && reportAutoSkipLeft > 0 ? ` (${reportAutoSkipLeft}s)` : ''}
            </button>
          </div>
          {db.vitalPro.settings.focusEyeRestPromptEnabled !== false && (
            <div className="pt-3 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs text-[#929B9B]">
                <Wind className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Take a quick 2-minute breathing or eye reset?</span>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onDismissLastReport();
                    onNavigate('vital-breathing');
                  }}
                  className="min-h-[36px] px-3.5 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-xs font-semibold text-cyan-400 hover:bg-cyan-500/25 inline-flex items-center gap-1.5"
                >
                  <Wind className="w-3.5 h-3.5" />
                  Breathing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDismissLastReport();
                    onNavigate('vital-study-care');
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7]"
                >
                  Eye Care
                </button>
              </div>
            </div>
          )}
          {!completionAlertOpen && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 right-0 h-[2px] bg-white/[0.06]"
            >
              <div
                className="h-full bg-[#00D68F]/70 transition-all duration-1000 ease-linear"
                style={{ width: `${Math.max(0, Math.min(100, (reportAutoSkipLeft / 5) * 100))}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* TAB 1: FOCUS SETUP */}
      {activeTab === 'focus' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Clean Core Setup Card */}
          <div className="lg:col-span-7 rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-6 space-y-5">
            {/* Quick 1-Tap Study Presets */}
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#0D1012] border border-white/[0.06]">
              {FOCUS_PRESETS.map((preset) => {
                const active = activeProtocolId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className={`flex-1 min-h-[40px] rounded-lg px-2 py-1.5 text-center transition-colors ${
                      active
                        ? 'bg-[#00D68F]/15 text-[#00D68F]'
                        : 'text-[#929B9B] hover:text-[#F5F7F7]'
                    }`}
                  >
                    <span className="block text-xs font-medium whitespace-nowrap truncate">
                      {preset.title}
                    </span>
                    <span className="block text-[10px] font-mono tabular-nums opacity-75">
                      {preset.minutes}m
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Subject & Target */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-[#929B9B]">Subject</label>
                  {onAddSubject && (
                    <button
                      type="button"
                      onClick={() => setShowQuickAddSubject((v) => !v)}
                      className="text-[11px] font-medium text-[#00D68F] hover:underline"
                    >
                      {showQuickAddSubject ? 'Cancel' : '+ New'}
                    </button>
                  )}
                </div>
                {showQuickAddSubject && onAddSubject ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={quickSubjectName}
                      onChange={(e) => setQuickSubjectName(e.target.value)}
                      placeholder="Subject name"
                      className="flex-1 min-w-0 min-h-[42px] rounded-xl bg-[#0D1012] border border-[#00D68F]/40 px-3 text-sm text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = quickSubjectName.trim();
                        if (!clean) return;
                        const created: Subject = {
                          id: `sub_${Date.now()}`,
                          name: clean,
                          code: clean.slice(0, 4).toUpperCase(),
                          accentColor: '#00D68F',
                          weeklyTargetHours: 8,
                        };
                        onAddSubject(created);
                        setSelectedSubjectId(created.id);
                        setSchedSubjectId(created.id);
                        setQuickSubjectName('');
                        setShowQuickAddSubject(false);
                      }}
                      className="min-h-[42px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold shrink-0"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <select
                    value={selectedSubjectId}
                    onChange={(e) => setSelectedSubjectId(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
                  >
                    <option value="general">General Study</option>
                    {db.subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                  Study Target
                </label>
                <input
                  type="text"
                  value={studyTarget}
                  onChange={(e) => setStudyTarget(e.target.value)}
                  placeholder="e.g., Chapter 4 & 20 MCQs"
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]"
                />
              </div>
            </div>

            {/* Duration or Clock Window */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#929B9B]">Duration</label>
                <button
                  type="button"
                  onClick={handleToggleCustomWindow}
                  className="text-xs font-medium text-[#438BFF] hover:underline whitespace-nowrap"
                >
                  {useCustomWindow ? 'Use Hours & Minutes' : 'Schedule Clock Time'}
                </button>
              </div>

              {!useCustomWindow ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                    {PRESET_DURATIONS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => applyPresetDuration(mins)}
                        className={`min-h-[40px] rounded-xl text-xs font-mono tabular-nums font-semibold border transition-colors ${
                          durationMinutes === mins
                            ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                            : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                        }`}
                      >
                        {formatMinutesAsHours(mins)}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end">
                    <div className="relative">
                      <input
                        id="focus-duration-hours"
                        aria-label="Duration hours"
                        type="text"
                        inputMode="numeric"
                        value={durationHoursInput}
                        onChange={(e) => handleHoursInputChange(e.target.value)}
                        onBlur={normalizeDurationInputs}
                        placeholder="0"
                        className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] pl-3 pr-9 text-sm font-mono tabular-nums font-semibold text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#929B9B]">
                        hr
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        id="focus-duration-mins"
                        aria-label="Duration minutes"
                        type="text"
                        inputMode="numeric"
                        value={durationMinsInput}
                        onChange={(e) => handleMinutesInputChange(e.target.value)}
                        onBlur={normalizeDurationInputs}
                        placeholder="0"
                        className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] pl-3 pr-10 text-sm font-mono tabular-nums font-semibold text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#929B9B]">
                        min
                      </span>
                    </div>
                    <div className="col-span-2 sm:col-span-1 min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 flex items-center justify-between sm:flex-col sm:items-start sm:justify-center">
                      <span className="text-[11px] text-[#929B9B] leading-tight">
                        Ends at
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-[#00D68F] leading-tight">
                        {durationMinutes >= 1 ? endsAroundLabel : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 space-y-3">
                  {!showCustomStartEditor ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#121719] border border-white/[0.08] px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-[#929B9B]">Start:</span>
                        <span className="font-mono tabular-nums font-semibold text-[#F5F7F7]">
                          {startPinnedToNow
                            ? `Now (${formatHHMMTo12Hour(customStart)})`
                            : formatHHMMTo12Hour(customStart)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {!startPinnedToNow && (
                          <button
                            type="button"
                            onClick={handleSnapStartToNow}
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#00D68F]/12 border border-[#00D68F]/35 text-[11px] font-semibold text-[#00D68F]"
                          >
                            Use Now
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowCustomStartEditor(true)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.1] text-[11px] font-medium text-[#929B9B] hover:text-[#F5F7F7]"
                        >
                          {startPinnedToNow ? 'Schedule Later' : 'Change'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <FocusTimePicker
                      label="Start Time"
                      value={customStart}
                      onChange={handleChangeCustomStart}
                      accent="blue"
                      badgeText={startPinnedToNow ? 'Now' : undefined}
                      headerAction={
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleSnapStartToNow}
                            className="min-h-[26px] px-2 rounded-md bg-[#00D68F]/12 border border-[#00D68F]/35 text-[10px] font-semibold text-[#00D68F]"
                          >
                            Now
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowCustomStartEditor(false)}
                            className="min-h-[26px] px-2 rounded-md bg-[#0D1012] border border-white/[0.1] text-[10px] font-medium text-[#929B9B] hover:text-[#F5F7F7]"
                          >
                            Done
                          </button>
                        </div>
                      }
                    />
                  )}

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {QUICK_END_OFFSETS.map((preset) => {
                      const expectedEnd = addMinutesToHHMM(customStart, preset.minutes);
                      const isActive = customEnd === expectedEnd;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => handleQuickEndOffset(preset.minutes)}
                          className={`min-h-[36px] rounded-xl text-xs font-mono tabular-nums font-semibold border transition-colors ${
                            isActive
                              ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                              : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <FocusTimePicker
                    label="End Time"
                    value={customEnd}
                    onChange={setCustomEnd}
                    accent="emerald"
                    badgeText={customPlan?.crossesMidnight ? 'Next Day' : undefined}
                  />

                  <p className="text-[11px] text-[#929B9B] font-mono tabular-nums">
                    {customPlan?.isFutureToday
                      ? `One-time lock today: ${formatHHMMTo12Hour(customStart)} – ${formatHHMMTo12Hour(customEnd)} (${formatMinutesAsHours(customPlan.plannedMinutes)})`
                      : `Now → ${formatHHMMTo12Hour(customEnd)}${customPlan?.crossesMidnight ? ' (Next day)' : ''} · ${formatMinutesAsHours(Math.round((customPlan?.remainingSecondsNow || 3600) / 60))}`}
                  </p>
                </div>
              )}
            </div>

            {/* Lock Mode Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-[#929B9B]">Lock Mode</label>
                <button
                  type="button"
                  onClick={() => {
                    pendingStartAfterGuideRef.current = false;
                    setGuideVariant(
                      mode === 'DedicatedKiosk'
                        ? 'kiosk_pin'
                        : mode === 'Normal'
                        ? 'flexible_info'
                        : 'strict_pin'
                    );
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#929B9B] hover:text-[#00D68F] transition-colors"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  How it works
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'Strict', title: 'Strict Lock', desc: 'Full DND silence' },
                    { id: 'DedicatedKiosk', title: 'Kiosk Lock', desc: 'Calls allowed' },
                    { id: 'Normal', title: 'Flexible', desc: 'Timer only' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setActiveProtocolId(null);
                      setMode(m.id);
                    }}
                    className={`rounded-xl p-2.5 sm:p-3 text-left border transition-colors flex flex-col justify-between gap-1 ${
                      mode === m.id
                        ? 'bg-[#00D68F]/12 border-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.08] hover:border-white/[0.16]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 min-h-[16px]">
                      {m.id !== 'Normal' ? (
                        <>
                          <Lock className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
                          <ProBadge />
                        </>
                      ) : (
                        <span aria-hidden="true" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs sm:text-sm font-semibold text-[#F5F7F7] leading-tight">
                        {m.title}
                      </div>
                      <div className="mt-0.5 text-[10px] sm:text-[11px] text-[#929B9B] leading-snug">
                        {m.desc}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
              {isNativeCapacitor() &&
                mode !== 'Normal' &&
                dndStatus?.supported &&
                !dndStatus.granted && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5">
                    <div className="flex items-start gap-2 min-w-0">
                      <BellOff className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <p className="text-[11px] leading-snug text-[#F5F7F7]">
                        {mode === 'Strict'
                          ? 'Allow Do Not Disturb access to silence all calls and messages during Strict Lock.'
                          : 'Allow Do Not Disturb access so Kiosk Lock keeps calls & messages active while muting other apps.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        pendingStartAfterGuideRef.current = false;
                        setGuideVariant(mode === 'DedicatedKiosk' ? 'dnd_kiosk' : 'dnd_strict');
                      }}
                      className="shrink-0 min-h-[34px] px-3 rounded-lg bg-amber-400 text-[#050607] text-[11px] font-semibold hover:bg-amber-300 transition-colors"
                    >
                      Enable DND
                    </button>
                  </div>
                )}
              {isNativeCapacitor() &&
                mode !== 'Normal' &&
                dndStatus?.supported &&
                dndStatus.granted && (
                  <p className="text-[11px] text-[#00D68F] inline-flex items-center gap-1.5 px-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    {mode === 'Strict'
                      ? 'DND Silence ready — auto-restores when session ends'
                      : 'Priority DND ready — calls & messages stay allowed'}
                  </p>
                )}
              {mode === 'Normal' && (
                <FlexibleAppBlockerCard
                  enabled={Boolean(db.preferences.focusAppBlockerEnabled)}
                  blockedPackages={db.preferences.focusBlockedAppPackages || []}
                  blockedLabels={db.preferences.focusBlockedAppLabels || {}}
                  isSessionActive={Boolean(
                    activeSession &&
                      activeSession.mode === 'Normal' &&
                      activeSession.isRunning &&
                      !activeSession.isPaused &&
                      !activeSession.autoPausedAway &&
                      !activeSession.emergencyBreak?.active
                  )}
                  onChange={(patch) => onUpdateCompletionAlertPrefs(patch)}
                />
              )}
            </div>

            {/* Primary Start Button */}
            <div className="space-y-1.5">
              {isCustomWindowSameTime && (
                <p className="text-xs text-amber-400">
                  Start and end time must be different.
                </p>
              )}
              <button
                type="button"
                disabled={
                  !!activeSession ||
                  isCustomWindowSameTime ||
                  (!useCustomWindow && durationMinutes < 1)
                }
                onClick={handleStart}
                className="w-full min-h-[48px] rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold hover:bg-[#00C07F] disabled:opacity-40 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2"
              >
                {customPlan?.isFutureToday ? (
                  <>
                    <CalendarClock className="w-4 h-4" />
                    {`Arm Today (${formatHHMMTo12Hour(customStart)} – ${formatHHMMTo12Hour(customEnd)})`}
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    {activeSession
                      ? 'Session Running'
                      : useCustomWindow
                      ? `Lock Until ${formatHHMMTo12Hour(customEnd)}`
                      : durationMinutes < 1
                      ? 'Enter Focus Duration'
                      : `Start ${formatMinutesAsHours(durationMinutes)} Focus Lock`}
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right: Unified Session Settings & Rest Timer */}
          <div className="lg:col-span-5 space-y-4">
            {/* Unified Session Settings Card */}
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.06]">
                <h2 className="text-xs font-semibold text-[#F5F7F7]">Session Settings</h2>
              </div>

              <div className="divide-y divide-white/[0.06]">
                {/* 1. Focus Sound */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenSetting((curr) => (curr === 'sound' ? null : 'sound'))}
                    className="w-full min-h-[62px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                    aria-expanded={openSetting === 'sound'}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center shrink-0">
                        <Headphones className="w-4 h-4 text-[#00D68F]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F5F7F7]">Focus Sound</div>
                        <p className="text-[11px] text-[#929B9B] truncate mt-0.5 tabular-nums">
                          {getAmbientSoundInfo(selectedAmbientId).name}
                          {selectedAmbientId !== 'none' ? ` · ${localSetupVolume}%` : ''}
                        </p>
                      </div>
                    </div>
                    {openSetting === 'sound' ? (
                      <ChevronUp className="w-4 h-4 text-[#00D68F] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#929B9B] shrink-0" />
                    )}
                  </button>

                  {openSetting === 'sound' && (
                    <div className="px-4 pb-4 pt-2 border-t border-white/[0.05] bg-[#0D1012]/60 space-y-3">
                      {selectedAmbientId !== 'none' && (
                        <div className="flex items-center gap-2.5">
                          {localSetupVolume === 0 ? (
                            <VolumeX className="w-4 h-4 text-[#929B9B] shrink-0" />
                          ) : (
                            <Volume2 className="w-4 h-4 text-[#00D68F] shrink-0" />
                          )}
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={localSetupVolume}
                            aria-label="Ambient sound volume"
                            onChange={(e) => {
                              const vol = Number(e.target.value);
                              setLocalSetupVolume(vol);
                              if (previewingAmbientId) focusAmbientEngine.setVolume(vol);
                              if (setupVolumeTimerRef.current !== null) {
                                window.clearTimeout(setupVolumeTimerRef.current);
                              }
                              setupVolumeTimerRef.current = window.setTimeout(() => {
                                setupVolumeTimerRef.current = null;
                                onUpdateCompletionAlertPrefs({ focusAmbientVolume: vol });
                              }, 220);
                            }}
                            className="flex-1 accent-[#00D68F]"
                          />
                          <span className="text-[11px] font-mono tabular-nums text-[#F5F7F7] w-9 text-right">
                            {localSetupVolume}%
                          </span>
                        </div>
                      )}

                      <div className="space-y-1 max-h-60 overflow-y-auto pr-0.5">
                        {FOCUS_AMBIENT_SOUNDS.map((sound) => {
                          const selected = selectedAmbientId === sound.id;
                          const isPreviewing = previewingAmbientId === sound.id;
                          return (
                            <div
                              key={sound.id}
                              className={`rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 transition-colors ${
                                selected
                                  ? 'bg-[#00D68F]/12 text-[#F5F7F7]'
                                  : 'hover:bg-white/[0.04] text-[#F5F7F7]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveProtocolId(null);
                                  if (sound.id === 'none' || previewingAmbientId !== sound.id) {
                                    if (ambientPreviewTimerRef.current !== null) {
                                      window.clearTimeout(ambientPreviewTimerRef.current);
                                      ambientPreviewTimerRef.current = null;
                                    }
                                    if (previewingAmbientId !== null) {
                                      focusAmbientEngine.stop();
                                      setPreviewingAmbientId(null);
                                    } else if (sound.id === 'none') {
                                      focusAmbientEngine.stop();
                                    }
                                  }
                                  onUpdateCompletionAlertPrefs({
                                    focusAmbientSound: sound.id,
                                  });
                                }}
                                className="text-left min-w-0 flex-1 flex items-center gap-2"
                              >
                                <span className="min-w-0 flex-1">
                                  <span className="block text-xs font-medium truncate">
                                    {sound.name}
                                  </span>
                                  <span className="block text-[10px] text-[#929B9B] truncate">
                                    {sound.subtitle}
                                  </span>
                                </span>
                                {selected && (
                                  <Check className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
                                )}
                              </button>
                              {sound.id !== 'none' && (
                                <button
                                  type="button"
                                  onClick={() => handlePreviewAmbient(sound.id)}
                                  aria-label={`Preview ${sound.name}`}
                                  className="min-h-[34px] min-w-[34px] rounded-lg bg-[#121719] border border-white/[0.08] flex items-center justify-center text-[#00D68F] shrink-0"
                                >
                                  {isPreviewing ? (
                                    <Square className="w-3 h-3" />
                                  ) : (
                                    <Play className="w-3 h-3" />
                                  )}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Alerts */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenSetting((curr) => (curr === 'alerts' ? null : 'alerts'))}
                    className="w-full min-h-[62px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                    aria-expanded={openSetting === 'alerts'}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center shrink-0">
                        <BellRing className="w-4 h-4 text-[#00D68F]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F5F7F7]">Alerts</div>
                        <p className="text-[11px] text-[#929B9B] truncate mt-0.5">
                          {alertsSummary}
                        </p>
                      </div>
                    </div>
                    {openSetting === 'alerts' ? (
                      <ChevronUp className="w-4 h-4 text-[#00D68F] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#929B9B] shrink-0" />
                    )}
                  </button>

                  {openSetting === 'alerts' && (
                    <div className="px-4 pb-4 pt-2 border-t border-white/[0.05] bg-[#0D1012]/60 space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateCompletionAlertPrefs({
                              focusCompletionSound: db.preferences.focusCompletionSound === false,
                            })
                          }
                          className={`min-h-[38px] rounded-xl text-xs font-medium border transition-colors ${
                            db.preferences.focusCompletionSound !== false
                              ? 'bg-[#00D68F]/12 border-[#00D68F]/50 text-[#00D68F]'
                              : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                          }`}
                        >
                          Ring
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextVal = db.preferences.focusCompletionNotification === false;
                            onUpdateCompletionAlertPrefs({
                              focusCompletionNotification: nextVal,
                            });
                            if (nextVal && notifPermission === 'default') {
                              void handleRequestNotifPermission();
                            }
                          }}
                          className={`min-h-[38px] rounded-xl text-xs font-medium border transition-colors ${
                            db.preferences.focusCompletionNotification !== false
                              ? 'bg-[#00D68F]/12 border-[#00D68F]/50 text-[#00D68F]'
                              : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                          }`}
                        >
                          Alert
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateCompletionAlertPrefs({
                              focusCompletionVibration:
                                db.preferences.focusCompletionVibration === false,
                            })
                          }
                          className={`min-h-[38px] rounded-xl text-xs font-medium border transition-colors ${
                            db.preferences.focusCompletionVibration !== false
                              ? 'bg-[#00D68F]/12 border-[#00D68F]/50 text-[#00D68F]'
                              : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                          }`}
                        >
                          Vibrate
                        </button>
                      </div>

                      <div className="space-y-1 max-h-48 overflow-y-auto pr-0.5">
                        {FOCUS_COMPLETION_TONES.map((tone) => {
                          const selected = selectedCompletionToneId === tone.id;
                          return (
                            <div
                              key={tone.id}
                              className={`rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors ${
                                selected
                                  ? 'bg-[#00D68F]/12 text-[#F5F7F7]'
                                  : 'hover:bg-white/[0.04] text-[#F5F7F7]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveProtocolId(null);
                                  onUpdateCompletionAlertPrefs({
                                    focusCompletionToneId: tone.id,
                                    focusCompletionSound: true,
                                  });
                                }}
                                className="text-left min-w-0 flex-1 flex items-center justify-between gap-2 text-xs font-medium"
                              >
                                <span className="truncate">{tone.name}</span>
                                {selected && (
                                  <Check className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  focusCompletionRingEngine.preview(
                                    db.preferences.focusCompletionVibration !== false,
                                    tone.id
                                  )
                                }
                                aria-label={`Preview ${tone.name}`}
                                className="min-h-[32px] min-w-[32px] rounded-lg bg-[#121719] border border-white/[0.08] flex items-center justify-center text-[#00D68F] shrink-0"
                              >
                                <Play className="w-3 h-3" />
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {db.preferences.focusCompletionNotification !== false &&
                        notifPermission === 'default' && (
                          <button
                            type="button"
                            onClick={() => void handleRequestNotifPermission()}
                            className="w-full min-h-[38px] rounded-xl bg-[#00D68F]/12 border border-[#00D68F]/35 text-xs font-medium text-[#00D68F]"
                          >
                            Allow Browser Notifications
                          </button>
                        )}
                    </div>
                  )}
                </div>

                {/* 3. In-Lock Tools */}
                <div className="min-h-[62px] px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4 text-[#00D68F]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F5F7F7]">In-Lock Tools</div>
                      <p className="text-[11px] text-[#929B9B] truncate mt-0.5">
                        PDF &amp; Ebook Reader {allowPdfInsideLock ? 'On' : 'Off'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={allowPdfInsideLock}
                    aria-label="Allow PDF and Ebook Reader inside Focus Lock"
                    onClick={() => setAllowPdfInsideLock((v) => !v)}
                    className={`relative shrink-0 w-11 h-6 rounded-full transition-colors border ${
                      allowPdfInsideLock
                        ? 'bg-[#00D68F] border-[#00D68F]'
                        : 'bg-[#181E21] border-white/[0.12]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-[18px] h-[18px] rounded-full shadow transition-transform ${
                        allowPdfInsideLock
                          ? 'translate-x-5 bg-[#050607]'
                          : 'translate-x-0 bg-[#929B9B]'
                      }`}
                    />
                  </button>
                </div>

                {/* 4. Background Image */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenSetting((curr) => (curr === 'image' ? null : 'image'))}
                    className="w-full min-h-[62px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                    aria-expanded={openSetting === 'image'}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center shrink-0">
                        <ImageIcon className="w-4 h-4 text-[#00D68F]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F5F7F7]">Background Image</div>
                        <p className="text-[11px] text-[#929B9B] truncate mt-0.5">
                          {activeBgName}
                        </p>
                      </div>
                    </div>
                    {openSetting === 'image' ? (
                      <ChevronUp className="w-4 h-4 text-[#00D68F] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#929B9B] shrink-0" />
                    )}
                  </button>

                  {openSetting === 'image' && (
                    <div className="px-4 pb-4 pt-2.5 border-t border-white/[0.05] bg-[#0D1012]/60 space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        {FOCUS_BG_PRESETS.map((preset) => {
                          const selected = activeBgPreset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                onUpdateCompletionAlertPrefs({ focusBgPreset: preset.id })
                              }
                              className={`relative overflow-hidden rounded-xl border text-left transition-colors ${
                                selected
                                  ? 'border-[#00D68F] ring-1 ring-[#00D68F]/40'
                                  : 'border-white/[0.08] hover:border-white/[0.22]'
                              }`}
                            >
                              <div className="aspect-[16/10] w-full bg-[#121719] relative">
                                {preset.imageUrl ? (
                                  <img
                                    src={preset.imageUrl}
                                    alt={preset.name}
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full bg-[#090C0E] flex items-center justify-center text-[10px] text-[#929B9B]">
                                    Dark
                                  </div>
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                                {selected && (
                                  <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#00D68F] text-[#050607] flex items-center justify-center">
                                    <Check className="w-2.5 h-2.5" />
                                  </span>
                                )}
                                <span className="absolute bottom-1 left-1.5 right-1.5 text-[10px] font-medium text-[#F5F7F7] truncate">
                                  {preset.id === 'minimal_dark' ? 'None' : preset.name}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <label className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#121719] border border-white/[0.06] cursor-pointer">
                        <div className="min-w-0">
                          <span className="block text-xs font-medium text-[#F5F7F7]">
                            Rain Effect
                          </span>
                          <span className="block text-[10px] text-[#929B9B]">
                            Realistic layered raindrops &amp; glass mist
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={
                            db.preferences.focusRainEffectEnabled === true ||
                            (db.preferences.focusRainEffectEnabled === undefined &&
                              isRainyPreset(activeBgPreset))
                          }
                          onChange={(e) =>
                            onUpdateCompletionAlertPrefs({
                              focusRainEffectEnabled: e.target.checked,
                            })
                          }
                          className="accent-[#00D68F] shrink-0"
                        />
                      </label>

                      <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                        <span className="text-[#929B9B]">
                          {activeBgPreset === 'custom'
                            ? `Using custom photo: ${activeBgName}`
                            : 'Want your own wallpaper?'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigate('settings')}
                          className="font-medium text-[#00D68F] hover:underline whitespace-nowrap shrink-0"
                        >
                          Upload in Settings
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Wall-Clock Rest Timer Card */}
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#438BFF]/15 border border-[#438BFF]/30 flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4 text-[#438BFF]" />
                  </div>
                  <div>
                    <p className="text-[11px] text-[#929B9B]">
                      {breakDoneBanner ? 'Rest Complete!' : 'Between-Session Rest'}
                    </p>
                    <p className="text-xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                      {String(Math.floor(breakSecondsLeft / 60)).padStart(2, '0')}:
                      {String(breakSecondsLeft % 60).padStart(2, '0')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleRestTimer}
                  className="min-h-[38px] px-4 rounded-xl bg-[#438BFF] text-white text-xs font-semibold shrink-0"
                >
                  {breakEndsAtMs !== null ? 'Pause' : 'Start Rest'}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                {[5, 10, 15, 20].map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={breakEndsAtMs !== null}
                    onClick={() => {
                      setBreakDurationMins(m);
                      setBreakSecondsLeft(m * 60);
                      setBreakDoneBanner(false);
                    }}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-mono border disabled:opacity-40 ${
                      breakDurationMins === m
                        ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleResetRestTimer}
                  className="ml-auto min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.08] text-xs text-[#929B9B] hover:text-[#F5F7F7]"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SCHEDULES */}
      {activeTab === 'schedules' && (
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Automatic Lock Schedules
              </h2>
              <p className="text-xs text-[#929B9B] mt-0.5">
                Opens Focus Lock automatically during your scheduled study hours
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const nowHHMM = getCurrentHHMM();
                setSchedStart(nowHHMM);
                setSchedEnd(addMinutesToHHMM(nowHHMM, 60));
                setShowScheduleModal(true);
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Slot
            </button>
          </div>

          {schedules.length === 0 ? (
            <div className="rounded-xl bg-[#0D1012] border border-dashed border-white/[0.1] p-6 text-center space-y-1.5">
              <CalendarClock className="w-6 h-6 text-[#929B9B] mx-auto opacity-70" />
              <p className="text-sm font-medium text-[#F5F7F7]">No schedules yet</p>
              <p className="text-xs text-[#929B9B]">
                Add a daily slot to seal the app automatically at your study time.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {schedules.map((rule) => {
                const sub = db.subjects.find((s) => s.id === rule.subjectId);
                const confirming = confirmDeleteRuleId === rule.id;
                const todayKey = getTodayDateKey(nowTick);
                const isExpiredOneTime = Boolean(
                  rule.oneTimeDate && rule.oneTimeDate < todayKey
                );
                const repeatLabel = rule.oneTimeDate
                  ? rule.oneTimeDate === todayKey
                    ? 'Today only'
                    : isExpiredOneTime
                    ? `Expired (${rule.oneTimeDate})`
                    : rule.oneTimeDate
                  : rule.days.length === 0
                  ? 'Daily'
                  : rule.days.join(', ');
                return (
                  <div
                    key={rule.id}
                    className={`py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isExpiredOneTime ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono tabular-nums font-semibold text-[#00D68F]">
                          {formatHHMMTo12Hour(rule.startTime)} –{' '}
                          {formatHHMMTo12Hour(rule.endTime)}
                        </span>
                        <span className={isExpiredOneTime ? 'text-amber-400' : 'text-[#929B9B]'}>
                          · {repeatLabel}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#F5F7F7] truncate mt-0.5">
                        {rule.title} ·{' '}
                        <span className="text-[#929B9B] font-normal">
                          {sub?.name || 'General Study'}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRuleId(null)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs text-[#929B9B]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteFocusSchedule(rule.id);
                              setConfirmDeleteRuleId(null);
                            }}
                            className="min-h-[34px] px-2.5 rounded-lg bg-red-500 text-white text-xs font-semibold"
                          >
                            Delete
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onSaveFocusSchedule({ ...rule, enabled: !rule.enabled })
                            }
                            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border ${
                              rule.enabled
                                ? 'bg-[#00D68F]/15 border-[#00D68F]/40 text-[#00D68F]'
                                : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                            }`}
                          >
                            {rule.enabled ? 'Armed' : 'Off'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRuleId(rule.id)}
                            aria-label={`Delete ${rule.title}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5 sm:p-4">
              <p className="text-[11px] text-[#929B9B]">Today</p>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#F5F7F7] mt-0.5">
                {historyStats.todayCount}
              </p>
            </div>
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5 sm:p-4">
              <p className="text-[11px] text-[#929B9B]">Total Time</p>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#00D68F] mt-0.5">
                {formatMinutesAsHours(historyStats.totalMinutes)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5 sm:p-4">
              <p className="text-[11px] text-[#929B9B]">Completed</p>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#F5F7F7] mt-0.5">
                {historyStats.completedCount}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-base font-semibold text-[#F5F7F7]">Session History</h2>
                <p className="text-[11px] text-[#929B9B] mt-0.5 tabular-nums">
                  {visibleHistory.length} records · Last 30 days (auto-cleaned)
                </p>
              </div>

              {onClearFocusHistory && visibleHistory.length > 0 && (
                <div className="flex items-center gap-1.5">
                  {confirmClearHistory ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmClearHistory(false)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs text-[#929B9B]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClearFocusHistory();
                          setConfirmClearHistory(false);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-red-500 text-white text-xs font-semibold"
                      >
                        Clear All
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(true)}
                      className="min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-xs text-[#929B9B] hover:text-red-400 transition-colors"
                    >
                      Clear History
                    </button>
                  )}
                </div>
              )}
            </div>

            {visibleHistory.length === 0 ? (
              <p className="text-xs text-[#929B9B] py-6 text-center">
                No focus sessions recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06] max-h-[60dvh] overflow-y-auto pr-1">
                {visibleHistory.map((item) => {
                  const sub = db.subjects.find((s) => s.id === item.subjectId);
                  const ts = formatSessionTimestamp(item.startTime);
                  return (
                    <div
                      key={item.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[#F5F7F7] truncate">
                          {sub?.name || 'General Study'}
                        </p>
                        <p className="text-xs text-[#929B9B] truncate mt-0.5">
                          {item.studyTarget}
                        </p>
                        <p className="text-[11px] text-[#929B9B] mt-0.5 tabular-nums">
                          {ts ? `${ts} · ` : ''}
                          {item.mode} · {item.status.replace('_', ' ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono tabular-nums font-semibold text-[#00D68F]">
                          {item.actualMinutes}m
                        </span>
                        {onDeleteFocusSession && (
                          <button
                            type="button"
                            onClick={() => onDeleteFocusSession(item.id)}
                            aria-label={`Delete ${item.studyTarget}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#929B9B] hover:text-red-400 hover:bg-white/[0.04] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Auto-Lock Schedule Modal */}
      <SetupModal
        open={showScheduleModal}
        title="Add Auto-Lock Schedule"
        subtitle="Automatically lock LEARVEXA during this window"
        onClose={() => setShowScheduleModal(false)}
        onSubmit={handleSaveNewSchedule}
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setShowScheduleModal(false)}
              className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={schedStart === schedEnd}
              className="min-h-[42px] flex-1 sm:flex-none px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Save Schedule
            </button>
          </div>
        }
      >
        <input
          type="text"
          value={schedTitle}
          onChange={(e) => setSchedTitle(e.target.value)}
          placeholder="Title (e.g., Morning Deep Study)"
          className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7] placeholder:text-[#929B9B]"
        />
        <div className="space-y-2.5">
          <FocusTimePicker
            label="Start Time"
            value={schedStart}
            onChange={setSchedStart}
            compact
            accent="blue"
            headerAction={
              <button
                type="button"
                onClick={() => setSchedStart(getCurrentHHMM())}
                className="min-h-[24px] px-2 rounded-md bg-[#00D68F]/12 border border-[#00D68F]/35 text-[10px] font-semibold text-[#00D68F]"
              >
                Now
              </button>
            }
          />
          <FocusTimePicker
            label="End Time"
            value={schedEnd}
            onChange={setSchedEnd}
            compact
            accent="emerald"
            headerAction={
              <div className="flex items-center gap-1">
                {[30, 60, 120].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSchedEnd(addMinutesToHHMM(schedStart, m))}
                    className="min-h-[24px] px-1.5 rounded-md bg-[#0D1012] border border-white/[0.1] text-[10px] font-mono text-[#929B9B] hover:text-[#00D68F]"
                  >
                    +{m >= 60 ? `${m / 60}h` : `${m}m`}
                  </button>
                ))}
              </div>
            }
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <select
            value={schedSubjectId}
            onChange={(e) => setSchedSubjectId(e.target.value)}
            className="min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-2.5 text-xs text-[#F5F7F7]"
          >
            <option value="general">General Study</option>
            {db.subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
          <select
            value={schedMode}
            onChange={(e) => setSchedMode(e.target.value as FocusModeType)}
            className="min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-2.5 text-xs text-[#F5F7F7]"
          >
            <option value="Strict">Strict Lock · Full DND</option>
            <option value="DedicatedKiosk">Kiosk Lock · Calls Allowed</option>
          </select>
        </div>
        <input
          type="text"
          value={schedTarget}
          onChange={(e) => setSchedTarget(e.target.value)}
          placeholder="Study target (optional)"
          className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7] placeholder:text-[#929B9B]"
        />
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSchedDays([])}
            className={`min-h-[34px] px-2.5 rounded-lg text-[11px] border ${
              schedDays.length === 0
                ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
            }`}
          >
            Daily
          </button>
          {WEEK_DAYS.map((d) => {
            const active = schedDays.includes(d);
            return (
              <button
                key={d}
                type="button"
                onClick={() =>
                  setSchedDays((prev) =>
                    active ? prev.filter((x) => x !== d) : [...prev, d]
                  )
                }
                className={`min-h-[34px] px-2 rounded-lg text-[11px] border ${
                  active
                    ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                    : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                }`}
              >
                {d}
              </button>
            );
          })}
        </div>
        <label className="flex items-center justify-between text-xs text-[#929B9B]">
          <span>Allow PDF / Ebook Reader inside Lock</span>
          <input
            type="checkbox"
            checked={schedAllowPdf}
            onChange={(e) => setSchedAllowPdf(e.target.checked)}
            className="accent-[#00D68F]"
          />
        </label>
      </SetupModal>

      <FocusPermissionGuideSheet
        variant={guideVariant}
        onDismiss={() => {
          pendingStartAfterGuideRef.current = false;
          setGuideVariant(null);
        }}
        onConfirm={(v) => {
          const shouldStart = pendingStartAfterGuideRef.current;
          pendingStartAfterGuideRef.current = false;
          setGuideVariant(null);
          if (v === 'strict_pin' || v === 'kiosk_pin') {
            markFocusGuideSeen(v);
            if (shouldStart) {
              executeStartSession();
            }
          } else if (v === 'dnd_strict' || v === 'dnd_kiosk') {
            void openNativeDndSettings();
          }
        }}
      />
    </div>
  );
};
