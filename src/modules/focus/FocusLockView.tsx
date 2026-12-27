import React, { useState } from 'react';
import {
  Shield,
  Lock,
  Play,
  Maximize2,
  Clock,
  Info,
  CalendarClock,
  Plus,
  Trash2,
  CheckCircle2,
  Wind,
  BellRing,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Crown,
  Headphones,
  Image as ImageIcon,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ActiveFocusState,
  AmbientSoundId,
  AppDatabaseState,
  DayOfWeek,
  FocusCompletionToneId,
  FocusModeType,
  FocusSession,
  NavSection,
  ScheduledFocusRule,
  Subject,
} from '../../core/types';
import { formatMinutesAsHours } from '../../core/storage';
import { SetupModal } from '../../components/SetupModal';
import {
  computeWindowDurationMinutes,
  focusCompletionRingEngine,
  getNextArmedAutoLock,
  parseTimeToMinutes,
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
  FOCUS_PRO_ACCESS,
} from '../../core/focusProBackground';
import {
  FocusTimePicker,
  addMinutesToHHMM,
  formatHHMMTo12Hour,
  getCurrentHHMM,
} from './FocusTimePicker';

interface FocusLockViewProps {
  db: AppDatabaseState;
  activeSession: ActiveFocusState | null;
  lastCompletedSession: FocusSession | null;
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
  onAddSubject?: (subject: Subject) => void;
  onUpdateCompletionAlertPrefs: (patch: {
    focusCompletionSound?: boolean;
    focusCompletionToneId?: FocusCompletionToneId;
    focusCompletionNotification?: boolean;
    focusCompletionVibration?: boolean;
    focusAmbientSound?: AmbientSoundId;
    focusAmbientVolume?: number;
  }) => void;
  onNavigate: (section: NavSection) => void;
}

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

const VIP_FOCUS_PROTOCOLS: Array<{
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
    title: 'Deep Exam Sprint',
    minutes: 90,
    mode: 'Strict',
    ambient: 'vip_brown_shield',
    tone: 'vip_zen_gong',
    desc: '90m Strict · Brown Shield · Zen Gong',
  },
  {
    id: 'recall_revision',
    title: 'Recall & Revision',
    minutes: 50,
    mode: 'Strict',
    ambient: 'vip_binaural_theta',
    tone: 'vip_crystal_bowl',
    desc: '50m Strict · Theta 6 Hz · Crystal Bowl',
  },
  {
    id: 'speed_practice',
    title: 'Speed Practice',
    minutes: 25,
    mode: 'Strict',
    ambient: 'vip_binaural_alpha',
    tone: 'vip_royal_bell',
    desc: '25m Strict · Alpha 10 Hz · Royal Bell',
  },
];

export const FocusLockView: React.FC<FocusLockViewProps> = ({
  db,
  activeSession,
  lastCompletedSession,
  onDismissLastReport,
  onSetFullscreenOpen,
  onStartSession,
  onSaveFocusSchedule,
  onDeleteFocusSchedule,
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
  const [selectedSubjectId, setSelectedSubjectId] = useState(resolveDefaultSubjectId);
  const [showQuickAddSubject, setShowQuickAddSubject] = useState(false);
  const [quickSubjectName, setQuickSubjectName] = useState('');
  const [studyTarget, setStudyTarget] = useState(
    'Complete 1 chapter & solve core exercises'
  );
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

  // Auto-Lock Schedule Creator State
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [schedTitle, setSchedTitle] = useState('Deep Study Auto-Lock');
  const [schedSubjectId, setSchedSubjectId] = useState(resolveDefaultSubjectId);
  const [schedTarget, setSchedTarget] = useState('Distraction-free revision block');
  const [schedStart, setSchedStart] = useState(() => getCurrentHHMM());
  const [schedEnd, setSchedEnd] = useState(() =>
    addMinutesToHHMM(getCurrentHHMM(), 60)
  );
  const [schedDays, setSchedDays] = useState<DayOfWeek[]>([]);
  const [schedMode, setSchedMode] = useState<FocusModeType>('Strict');
  const [schedAllowPdf, setSchedAllowPdf] = useState(true);

  // Quick Standalone Break Timer State (for between-session recovery)
  const [breakDurationMins, setBreakDurationMins] = useState(10);
  const [breakSecondsLeft, setBreakSecondsLeft] = useState(10 * 60);
  const [breakRunning, setBreakRunning] = useState(false);

  const [notifPermission, setNotifPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      return 'unsupported';
    }
    return Notification.permission;
  });
  const [showSessionSettings, setShowSessionSettings] = useState(false);
  const [showVipStudio, setShowVipStudio] = useState(false);
  const [previewingAmbientId, setPreviewingAmbientId] = useState<AmbientSoundId | null>(null);
  const [activeProtocolId, setActiveProtocolId] = useState<string | null>(null);
  const ambientPreviewTimerRef = React.useRef<number | null>(null);

  const selectedAmbientId: AmbientSoundId =
    db.preferences.focusAmbientSound ?? 'none';
  const ambientVolume = db.preferences.focusAmbientVolume ?? 45;
  const selectedCompletionToneId: FocusCompletionToneId =
    db.preferences.focusCompletionToneId ?? 'classic_chime';

  React.useEffect(() => {
    return () => {
      if (ambientPreviewTimerRef.current !== null) {
        window.clearTimeout(ambientPreviewTimerRef.current);
      }
      if (!activeSession) {
        focusAmbientEngine.stop();
      }
    };
  }, [activeSession]);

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
    focusAmbientEngine.preview(id, ambientVolume, 4500);
    ambientPreviewTimerRef.current = window.setTimeout(() => {
      setPreviewingAmbientId((curr) => (curr === id ? null : curr));
    }, 4600);
  };

  const handleApplyVipProtocol = (protocol: (typeof VIP_FOCUS_PROTOCOLS)[number]) => {
    setUseCustomWindow(false);
    setDurationMinutes(protocol.minutes);
    setDurationHoursInput(String(Math.floor(protocol.minutes / 60)));
    setDurationMinsInput(String(protocol.minutes % 60));
    setMode(protocol.mode);
    setActiveProtocolId(protocol.id);
    onUpdateCompletionAlertPrefs({
      focusAmbientSound: protocol.ambient,
      focusCompletionToneId: protocol.tone,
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
      // Ignore denied/blocked permission requests
    }
  };

  React.useEffect(() => {
    if (!breakRunning) return;
    const t = window.setInterval(() => {
      setBreakSecondsLeft((prev) => {
        if (prev <= 1) {
          setBreakRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [breakRunning]);

  React.useEffect(() => {
    const pref = db.preferences.defaultSubjectId;
    if (pref === 'general') {
      setSelectedSubjectId('general');
      setSchedSubjectId('general');
    } else if (pref && db.subjects.some((s) => s.id === pref)) {
      setSelectedSubjectId(pref);
      setSchedSubjectId(pref);
    }
  }, [db.preferences.defaultSubjectId, db.subjects]);

  // Keep Start synced to real present time while pinned to Now
  React.useEffect(() => {
    if (!useCustomWindow || !startPinnedToNow) return;
    const syncNow = () => {
      const nowHHMM = getCurrentHHMM();
      setCustomStart((prev) => (prev === nowHHMM ? prev : nowHHMM));
    };
    syncNow();
    const interval = window.setInterval(syncNow, 15_000);
    return () => clearInterval(interval);
  }, [useCustomWindow, startPinnedToNow]);

  const handleToggleCustomWindow = () => {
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
    if (startPinnedToNow) {
      setCustomStart(baseStart);
    }
    setCustomEnd(addMinutesToHHMM(baseStart, deltaMinutes));
  };

  // Determine whether custom window is live right now or scheduled in the future today
  const getCustomWindowPlan = (): {
    isFutureToday: boolean;
    crossesMidnight: boolean;
    plannedMinutes: number;
    remainingSecondsNow: number;
  } => {
    const now = new Date();
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const effectiveStart = startPinnedToNow ? getCurrentHHMM(now) : customStart;
    const startSec = parseTimeToMinutes(effectiveStart) * 60;
    const endSec = parseTimeToMinutes(customEnd) * 60;
    const plannedMinutes = computeWindowDurationMinutes(effectiveStart, customEnd);
    const crossesMidnight = endSec <= startSec;

    if (!startPinnedToNow && !crossesMidnight && startSec > nowSec + 30) {
      return {
        isFutureToday: true,
        crossesMidnight: false,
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
    setDurationMinutes(safe);
    setDurationHoursInput(String(Math.floor(safe / 60)));
    setDurationMinsInput(String(safe % 60));
  };

  const handleHoursInputChange = (raw: string) => {
    const cleaned = raw.replace(/\D/g, '').slice(0, 2);
    setDurationHoursInput(cleaned);
    const hrs = Math.min(12, cleaned === '' ? 0 : Number(cleaned));
    const mins = durationMinsInput === '' ? 0 : Number(durationMinsInput);
    setDurationMinutes(Math.min(720, Math.max(0, hrs * 60 + mins)));
  };

  const handleMinutesInputChange = (raw: string) => {
    const cleaned = raw.replace(/\D/g, '').slice(0, 3);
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

  const handleStart = () => {
    if (ambientPreviewTimerRef.current !== null) {
      window.clearTimeout(ambientPreviewTimerRef.current);
      ambientPreviewTimerRef.current = null;
    }
    setPreviewingAmbientId(null);
    focusAmbientEngine.stop();
    if (!useCustomWindow && durationMinutes < 1) {
      normalizeDurationInputs();
      return;
    }
    if (useCustomWindow) {
      const plan = getCustomWindowPlan();
      if (plan.isFutureToday) {
        // Save & arm automatic lock rule for today's upcoming window
        const newRule: ScheduledFocusRule = {
          id: `fsched_${Date.now()}`,
          title: studyTarget.trim() || 'Scheduled Auto-Lock',
          subjectId: selectedSubjectId,
          studyTarget: studyTarget.trim() || 'Scheduled Focus Block',
          startTime: customStart,
          endTime: customEnd,
          days: [],
          mode: mode === 'Normal' ? 'Strict' : mode,
          enabled: true,
          autoFullscreen: true,
          allowPdfInsideLock,
          createdAt: new Date().toISOString(),
        };
        onSaveFocusSchedule(newRule);
        setScheduleSavedBanner(
          `Auto-Lock armed for ${formatHHMMTo12Hour(customStart)} – ${formatHHMMTo12Hour(customEnd)}. App will automatically open & lock at ${formatHHMMTo12Hour(customStart)}.`
        );
        return;
      }

      onStartSession({
        subjectId: selectedSubjectId,
        studyTarget: studyTarget.trim() || 'Focused Study Block',
        mode,
        plannedMinutes: plan.plannedMinutes,
        remainingSecondsOverride: plan.remainingSecondsNow,
        allowPdfInsideLock,
      });
    } else {
      onStartSession({
        subjectId: selectedSubjectId,
        studyTarget: studyTarget.trim() || 'Focused Study Block',
        mode,
        plannedMinutes: durationMinutes,
        allowPdfInsideLock,
      });
    }

    try {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } catch {
      // Ignore if blocked by WebView or iframe policy — overlay still expands edge-to-edge
    }
    onSetFullscreenOpen(true);
  };

  const handleSaveNewSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveFocusSchedule({
      id: `fsched_${Date.now()}`,
      title: schedTitle.trim() || 'Auto-Lock Focus Block',
      subjectId: schedSubjectId,
      studyTarget: schedTarget.trim() || schedTitle.trim() || 'Focused Study',
      startTime: schedStart,
      endTime: schedEnd,
      days: schedDays,
      mode: schedMode === 'Normal' ? 'Strict' : schedMode,
      enabled: true,
      autoFullscreen: true,
      allowPdfInsideLock: schedAllowPdf,
      createdAt: new Date().toISOString(),
    });
    setShowScheduleModal(false);
    setScheduleSavedBanner(
      `Auto-Lock schedule saved (${formatHHMMTo12Hour(schedStart)} – ${formatHHMMTo12Hour(schedEnd)}).`
    );
  };

  const visibleHistory = db.preferences.showSampleBaseline
    ? db.focusSessions
    : db.focusSessions.filter((s) => !s.isSampleData);

  const activeSubject = db.subjects.find(
    (s) => s.id === (activeSession?.subjectId || selectedSubjectId)
  );
  const nextArmed = getNextArmedAutoLock(db);
  const customPlan = useCustomWindow ? getCustomWindowPlan() : null;

  return (
    <div className="space-y-6 pb-8">
      <div className="border-b border-white/[0.08] pb-4">
        <h1 className="text-2xl font-semibold text-[#F5F7F7]">Focus Lock</h1>
      </div>

      {/* Next Armed Auto-Lock Banner */}
      {nextArmed && !activeSession && (
        <div className="rounded-2xl bg-[#121719] border border-[#00D68F]/35 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#00D68F]/12 border border-[#00D68F]/30 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5 text-[#00D68F]" />
            </div>
            <div>
              <p className="text-xs font-medium text-[#00D68F]">
                Auto-Lock Armed · Starts in {formatMinutesAsHours(nextArmed.startsInMinutes)}
              </p>
              <p className="text-sm font-semibold text-[#F5F7F7]">
                {nextArmed.rule.title} ({nextArmed.rule.startTime} – {nextArmed.rule.endTime})
              </p>
            </div>
          </div>
          <span className="text-xs text-[#929B9B] font-mono tabular-nums">
            Locks automatically at {nextArmed.rule.startTime}
          </span>
        </div>
      )}

      {scheduleSavedBanner && (
        <div className="rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/35 px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#00D68F]">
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

      {/* Active Session Mini Banner if Normal Mode minimized */}
      {activeSession && (
        <div className="rounded-2xl bg-[#121719] border border-[#00D68F]/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#00D68F]">
              Active {activeSession.mode} Session
            </p>
            <p className="mt-1 text-base font-semibold text-[#F5F7F7]">
              {activeSubject?.name} · {activeSession.studyTarget}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xl font-bold font-mono tabular-nums text-[#F5F7F7]">
              {String(Math.floor(activeSession.remainingSeconds / 60)).padStart(2, '0')}:
              {String(activeSession.remainingSeconds % 60).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => onSetFullscreenOpen(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Maximize2 className="w-4 h-4" />
              Enter Focus Screen
            </button>
          </div>
        </div>
      )}

      {/* Completion Report Banner */}
      {lastCompletedSession && !activeSession && (
        <div className="rounded-2xl bg-[#121719] border border-[#00D68F]/30 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#00D68F]">Session Completed</p>
              <p className="mt-1 text-base font-semibold text-[#F5F7F7]">
                {lastCompletedSession.studyTarget}
              </p>
              <p className="mt-1 text-xs text-[#929B9B] font-mono tabular-nums">
                Mode: {lastCompletedSession.mode} · Completed{' '}
                {lastCompletedSession.actualMinutes}m of {lastCompletedSession.plannedMinutes}m
                {lastCompletedSession.notes ? ` · ${lastCompletedSession.notes}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissLastReport}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#929B9B] hover:text-[#F5F7F7] self-start sm:self-auto shrink-0"
            >
              Skip / Done
            </button>
          </div>
          {db.vitalPro.settings.focusEyeRestPromptEnabled !== false && (
            <div className="pt-3.5 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs">
                <Wind className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#F5F7F7]">
                    Optional: Breathing &amp; Calm Reset
                  </span>
                  <p className="text-[#929B9B] mt-0.5">
                    Not required — take 2 minutes to relax your mind and eyes, or jump straight back when ready.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onDismissLastReport();
                    onNavigate('vital-breathing');
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Wind className="w-3.5 h-3.5" />
                  Breathing &amp; Calm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDismissLastReport();
                    onNavigate('vital-study-care');
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] whitespace-nowrap"
                >
                  Eye &amp; Posture Care
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Session Configuration */}
        <div className="lg:col-span-7 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#F5F7F7]">
              Instant Lock or Time Window
            </h2>
            <span className="text-xs text-[#929B9B]">
              Zero-escape in Strict &amp; Kiosk modes
            </span>
          </div>

          {/* Subject & Target */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-medium text-[#929B9B]">
                  Subject / Category (Optional)
                </label>
                {onAddSubject && (
                  <button
                    type="button"
                    onClick={() => setShowQuickAddSubject((v) => !v)}
                    className="text-[11px] font-medium text-[#00D68F] hover:underline"
                  >
                    {showQuickAddSubject ? 'Cancel' : '+ Add Subject'}
                  </button>
                )}
              </div>
              {showQuickAddSubject && onAddSubject ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickSubjectName}
                    onChange={(e) => setQuickSubjectName(e.target.value)}
                    placeholder="e.g., Polity, Physics, Coding..."
                    className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#0D1012] border border-[#00D68F]/40 px-3 text-sm text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none"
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
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold shrink-0"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={selectedSubjectId}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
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
              <label className="block text-xs font-medium text-[#929B9B] mb-2">
                Study Target
              </label>
              <input
                type="text"
                value={studyTarget}
                onChange={(e) => setStudyTarget(e.target.value)}
                placeholder="e.g., Solve 15 Graph problems"
                className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]"
              />
            </div>
          </div>

          {/* Duration Selector */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="text-xs font-medium text-[#929B9B]">
                Focus Duration
              </label>
              <button
                type="button"
                onClick={handleToggleCustomWindow}
                className="text-xs font-medium text-[#438BFF] hover:underline whitespace-nowrap"
              >
                {useCustomWindow
                  ? 'Enter Hours & Minutes'
                  : 'Schedule Clock Time'}
              </button>
            </div>

            {!useCustomWindow ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end">
                  <div>
                    <label
                      htmlFor="focus-duration-hours"
                      className="block text-[11px] text-[#929B9B] mb-1"
                    >
                      Hours
                    </label>
                    <div className="relative">
                      <input
                        id="focus-duration-hours"
                        type="text"
                        inputMode="numeric"
                        value={durationHoursInput}
                        onChange={(e) => handleHoursInputChange(e.target.value)}
                        onBlur={normalizeDurationInputs}
                        placeholder="0"
                        className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.1] pl-3.5 pr-10 text-base font-mono tabular-nums font-semibold text-[#F5F7F7] placeholder:text-[#929B9B]/60 focus:outline-none focus:border-[#00D68F]"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#929B9B]">
                        hr
                      </span>
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="focus-duration-mins"
                      className="block text-[11px] text-[#929B9B] mb-1"
                    >
                      Minutes
                    </label>
                    <div className="relative">
                      <input
                        id="focus-duration-mins"
                        type="text"
                        inputMode="numeric"
                        value={durationMinsInput}
                        onChange={(e) => handleMinutesInputChange(e.target.value)}
                        onBlur={normalizeDurationInputs}
                        placeholder="0"
                        className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.1] pl-3.5 pr-11 text-base font-mono tabular-nums font-semibold text-[#F5F7F7] placeholder:text-[#929B9B]/60 focus:outline-none focus:border-[#00D68F]"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#929B9B]">
                        min
                      </span>
                    </div>
                  </div>
                  <div className="col-span-2 sm:col-span-1 min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 flex flex-col justify-center">
                    <span className="text-[10px] text-[#929B9B] leading-tight">
                      Ends around
                    </span>
                    <span className="text-xs font-mono tabular-nums font-semibold text-[#00D68F] leading-tight">
                      {durationMinutes >= 1
                        ? formatHHMMTo12Hour(
                            addMinutesToHHMM(getCurrentHHMM(), durationMinutes)
                          )
                        : 'Enter time'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {PRESET_DURATIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => applyPresetDuration(mins)}
                      className={`min-h-[38px] rounded-xl text-xs font-mono tabular-nums font-medium border transition-colors ${
                        durationMinutes === mins
                          ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                      }`}
                    >
                      {formatMinutesAsHours(mins)}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 space-y-3">
                {/* Start Time — defaults to Present Time (Now) */}
                {!showCustomStartEditor ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#121719] border border-white/[0.08] px-3.5 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-[#00D68F] shrink-0" />
                      <div className="text-xs">
                        <span className="text-[#929B9B]">Start: </span>
                        <span className="font-mono tabular-nums font-semibold text-[#F5F7F7]">
                          {startPinnedToNow
                            ? `Now (${formatHHMMTo12Hour(customStart)})`
                            : formatHHMMTo12Hour(customStart)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!startPinnedToNow && (
                        <button
                          type="button"
                          onClick={handleSnapStartToNow}
                          className="min-h-[40px] sm:min-h-[30px] px-2.5 rounded-lg bg-[#00D68F]/12 border border-[#00D68F]/35 text-[11px] font-semibold text-[#00D68F]"
                        >
                          Use Now
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowCustomStartEditor(true)}
                        className="min-h-[40px] sm:min-h-[30px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.1] text-[11px] font-medium text-[#929B9B] hover:text-[#F5F7F7]"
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

                {/* Quick End presets from Start time */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#929B9B]">Quick End Duration (from Start)</span>
                    <span className="font-mono tabular-nums font-semibold text-[#00D68F]">
                      {formatMinutesAsHours(customPlan?.plannedMinutes || 60)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {QUICK_END_OFFSETS.map((preset) => {
                      const expectedEnd = addMinutesToHHMM(customStart, preset.minutes);
                      const isActive = customEnd === expectedEnd;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => handleQuickEndOffset(preset.minutes)}
                          className={`min-h-[38px] rounded-xl text-xs font-mono tabular-nums font-semibold border transition-colors ${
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
                </div>

                {/* Easy 12-hour End Time Picker */}
                <FocusTimePicker
                  label="End Time"
                  value={customEnd}
                  onChange={setCustomEnd}
                  accent="emerald"
                  badgeText={customPlan?.crossesMidnight ? 'Next Day' : undefined}
                />

                {/* Clear Live Summary */}
                <p className="text-xs text-[#929B9B] font-mono tabular-nums leading-relaxed">
                  {customPlan?.isFutureToday
                    ? `Upcoming today: Auto-locks at ${formatHHMMTo12Hour(customStart)} until ${formatHHMMTo12Hour(customEnd)} (${formatMinutesAsHours(customPlan.plannedMinutes)}).`
                    : `Starts ${startPinnedToNow ? 'Now' : formatHHMMTo12Hour(customStart)} (${formatHHMMTo12Hour(customStart)}) → Ends ${formatHHMMTo12Hour(customEnd)}${customPlan?.crossesMidnight ? ' (Next day)' : ''} · ${formatMinutesAsHours(Math.round((customPlan?.remainingSecondsNow || 3600) / 60))} total.`}
                </p>
              </div>
            )}
          </div>

          {/* Mode Selection */}
          <div>
            <label className="block text-xs font-medium text-[#929B9B] mb-2">
              Lock Enforcement Mode
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    id: 'Strict',
                    title: 'Strict App Lock',
                    desc: 'Full lock until 00:00. Auto-pauses if you switch apps & auto-resumes on return.',
                    tier: 'VIP',
                  },
                  {
                    id: 'DedicatedKiosk',
                    title: 'Kiosk Deep Lock',
                    desc: 'Fullscreen + strict lock + auto-pause/resume & away-time tracker.',
                    tier: 'VIP',
                  },
                  {
                    id: 'Normal',
                    title: 'Flexible Normal',
                    desc: 'Allows minimizing, manual pause, and early completion.',
                    tier: null,
                  },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`text-left rounded-xl p-3.5 border transition-colors ${
                    mode === m.id
                      ? 'bg-[#00D68F]/10 border-[#00D68F]'
                      : 'bg-[#0D1012] border-white/[0.08] hover:border-white/[0.16]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-medium text-[#F5F7F7] flex items-center gap-1.5 min-w-0">
                      {m.id !== 'Normal' && (
                        <Lock className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
                      )}
                      <span className="truncate">{m.title}</span>
                    </div>
                    {m.tier && FOCUS_PRO_ACCESS.isProUnlocked && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-400 border border-amber-400/30 shrink-0">
                        <Crown className="w-2.5 h-2.5" />
                        {m.tier}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-[#929B9B] leading-snug">{m.desc}</div>
                </button>
              ))}
            </div>

            {/* Compact Pro Background Quick-Link (opens Settings) */}
            <div className="mt-2.5 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0D1012] border border-white/[0.06]">
              <div className="flex items-center gap-2 min-w-0">
                <ImageIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-[11px] text-[#929B9B] truncate">
                  Screen:{' '}
                  <strong className="text-[#F5F7F7] font-medium">
                    {db.preferences.focusBgPreset === 'custom'
                      ? db.preferences.focusBgCustomName || 'Custom Upload'
                      : FOCUS_BG_PRESETS.find(
                          (p) =>
                            p.id ===
                            (db.preferences.focusBgPreset ?? DEFAULT_FOCUS_BG_PRESET)
                        )?.name ?? 'Mossy Forest Rain'}
                  </strong>
                </span>
                {FOCUS_PRO_ACCESS.isProUnlocked && (
                  <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-400 border border-amber-400/30 shrink-0">
                    <Crown className="w-2.5 h-2.5" />
                    {FOCUS_PRO_ACCESS.tier}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-[11px] font-semibold text-[#00D68F] hover:underline whitespace-nowrap shrink-0"
              >
                Change
              </button>
            </div>
          </div>

          {/* Collapsible Session Alerts & In-Lock Tool Settings */}
          <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowSessionSettings((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
              aria-expanded={showSessionSettings}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <SlidersHorizontal className="w-4 h-4 text-[#00D68F] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F5F7F7]">
                    Session Alerts &amp; In-Lock Tools
                  </div>
                  <p className="text-[11px] text-[#929B9B] truncate">
                    {allowPdfInsideLock ? 'PDF Allowed' : 'No In-Lock PDF'} ·{' '}
                    {db.preferences.focusCompletionSound !== false ? 'Ring On' : 'Ring Off'}
                  </p>
                </div>
              </div>
              {showSessionSettings ? (
                <ChevronUp className="w-4 h-4 text-[#00D68F] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#929B9B] shrink-0" />
              )}
            </button>

            {showSessionSettings && (
              <div className="p-3.5 pt-2 border-t border-white/[0.06] space-y-3">
          {/* Whitelisted In-Lock PDF toggle */}
          <label className="flex items-start justify-between gap-3 rounded-xl bg-[#121719] border border-white/[0.06] p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-[#F5F7F7]">
                Allow In-Lock PDF Reader &amp; Notes
              </div>
              <p className="mt-0.5 text-[11px] text-[#929B9B]">
                Read &amp; highlight PDFs inside the sealed lock screen without opening the rest of the app. Turn off for physical-book-only sessions.
              </p>
            </div>
            <input
              type="checkbox"
              checked={allowPdfInsideLock}
              onChange={(e) => setAllowPdfInsideLock(e.target.checked)}
              className="mt-1 accent-[#00D68F]"
            />
          </label>

          {/* Session End Alerts (Ring, Notification & Vibration) */}
          <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-[#00D68F]" />
                <div>
                  <div className="text-xs font-semibold text-[#F5F7F7]">
                    Session End Ring &amp; Notification
                  </div>
                  <p className="text-[11px] text-[#929B9B]">
                    Alerts you with a gentle ring, popup notification &amp; vibration at 00:00.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  focusCompletionRingEngine.preview(
                    db.preferences.focusCompletionVibration !== false,
                    selectedCompletionToneId
                  )
                }
                className="min-h-[40px] sm:min-h-[34px] px-3 rounded-xl text-xs font-semibold border bg-[#121719] border-white/[0.08] text-[#F5F7F7] hover:border-[#00D68F]/40 inline-flex items-center gap-1.5"
              >
                <BellRing className="w-3.5 h-3.5 text-[#00D68F]" />
                Preview Sound
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="flex items-center justify-between gap-2 rounded-xl bg-[#121719] border border-white/[0.08] px-3 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-[#F5F7F7]">
                  Completion Ring
                </span>
                <input
                  type="checkbox"
                  checked={db.preferences.focusCompletionSound !== false}
                  onChange={(e) =>
                    onUpdateCompletionAlertPrefs({
                      focusCompletionSound: e.target.checked,
                    })
                  }
                  className="accent-[#00D68F]"
                />
              </label>

              <label className="flex items-center justify-between gap-2 rounded-xl bg-[#121719] border border-white/[0.08] px-3 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-[#F5F7F7]">
                  Notification
                </span>
                <input
                  type="checkbox"
                  checked={db.preferences.focusCompletionNotification !== false}
                  onChange={(e) => {
                    onUpdateCompletionAlertPrefs({
                      focusCompletionNotification: e.target.checked,
                    });
                    if (e.target.checked && notifPermission === 'default') {
                      void handleRequestNotifPermission();
                    }
                  }}
                  className="accent-[#00D68F]"
                />
              </label>

              <label className="flex items-center justify-between gap-2 rounded-xl bg-[#121719] border border-white/[0.08] px-3 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-[#F5F7F7]">
                  Vibration
                </span>
                <input
                  type="checkbox"
                  checked={db.preferences.focusCompletionVibration !== false}
                  onChange={(e) =>
                    onUpdateCompletionAlertPrefs({
                      focusCompletionVibration: e.target.checked,
                    })
                  }
                  className="accent-[#00D68F]"
                />
              </label>
            </div>

            {db.preferences.focusCompletionNotification !== false &&
              notifPermission === 'default' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#00D68F]/10 border border-[#00D68F]/25 px-3 py-2 text-[11px] text-[#F5F7F7]">
                  <span>Allow browser notifications for background tab alerts.</span>
                  <button
                    type="button"
                    onClick={() => void handleRequestNotifPermission()}
                    className="px-2.5 py-1 rounded-lg bg-[#00D68F] text-[#050607] font-semibold"
                  >
                    Allow Alerts
                  </button>
                </div>
              )}

            {db.preferences.focusCompletionNotification !== false &&
              notifPermission === 'denied' && (
                <p className="text-[11px] text-amber-300/90">
                  Browser notifications are blocked in site settings — the in-app ring &amp; alert screen will still trigger when the timer hits 00:00.
                </p>
              )}
          </div>
              </div>
            )}
          </div>

          {/* Collapsible VIP Focus Studio: Protocols, Ambient Soundscapes & Completion Tones */}
          <div className="rounded-xl bg-[#0D1012] border border-amber-400/30 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowVipStudio((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
              aria-expanded={showVipStudio}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5">
                    <span>VIP Focus Studio</span>
                    <span className="text-[10px] font-semibold text-amber-400">
                      Soundscapes &amp; Presets
                    </span>
                  </div>
                  <p className="text-[11px] text-[#929B9B] truncate">
                    {getAmbientSoundInfo(selectedAmbientId).name} ·{' '}
                    {getCompletionToneInfo(selectedCompletionToneId).name}
                  </p>
                </div>
              </div>
              {showVipStudio ? (
                <ChevronUp className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#929B9B] shrink-0" />
              )}
            </button>

            {showVipStudio && (
              <div className="p-3.5 pt-3 border-t border-white/[0.06] space-y-4">
                {/* 1. One-Tap VIP Study Protocols */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-[#929B9B]">
                    One-Tap VIP Study Protocols
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {VIP_FOCUS_PROTOCOLS.map((proto) => {
                      const isActive = activeProtocolId === proto.id;
                      return (
                        <button
                          key={proto.id}
                          type="button"
                          onClick={() => handleApplyVipProtocol(proto)}
                          className={`rounded-xl p-2.5 text-left border transition-colors ${
                            isActive
                              ? 'bg-amber-400/10 border-amber-400'
                              : 'bg-[#121719] border-white/[0.08] hover:border-amber-400/45'
                          }`}
                        >
                          <div className="text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5">
                            <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                            <span className="truncate">{proto.title}</span>
                          </div>
                          <p className="text-[10px] text-[#929B9B] mt-1 truncate">
                            {proto.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Offline Ambient Soundscapes */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold text-[#929B9B] flex items-center gap-1.5">
                      <Headphones className="w-3.5 h-3.5 text-amber-400" />
                      <span>Focus Soundscape (plays inside lock screen)</span>
                    </div>
                    {selectedAmbientId !== 'none' && (
                      <div className="flex items-center gap-2">
                        {ambientVolume === 0 ? (
                          <VolumeX className="w-3.5 h-3.5 text-[#929B9B]" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-[#00D68F]" />
                        )}
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={ambientVolume}
                          aria-label="Ambient sound volume"
                          onChange={(e) => {
                            const vol = Number(e.target.value);
                            onUpdateCompletionAlertPrefs({ focusAmbientVolume: vol });
                            if (previewingAmbientId) {
                              focusAmbientEngine.setVolume(vol);
                            }
                          }}
                          className="w-24 accent-[#00D68F]"
                        />
                        <span className="text-[11px] font-mono tabular-nums text-[#F5F7F7] w-8 text-right">
                          {ambientVolume}%
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {FOCUS_AMBIENT_SOUNDS.map((sound) => {
                      const selected = selectedAmbientId === sound.id;
                      const isPreviewing = previewingAmbientId === sound.id;
                      return (
                        <div
                          key={sound.id}
                          className={`rounded-xl p-2.5 border flex items-center justify-between gap-2 transition-colors ${
                            selected
                              ? sound.isVip
                                ? 'bg-amber-400/10 border-amber-400'
                                : 'bg-[#00D68F]/10 border-[#00D68F]'
                              : sound.isVip
                              ? 'bg-[#121719] border-amber-400/25 hover:border-amber-400/45'
                              : 'bg-[#121719] border-white/[0.08]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveProtocolId(null);
                              onUpdateCompletionAlertPrefs({
                                focusAmbientSound: sound.id,
                              });
                            }}
                            className="text-left min-w-0 flex-1"
                          >
                            <div className="text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5 min-w-0">
                              {sound.isVip && (
                                <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                              )}
                              <span className="truncate">{sound.name}</span>
                            </div>
                            <div className="text-[10px] text-[#929B9B] truncate mt-0.5">
                              {sound.subtitle}
                            </div>
                          </button>

                          {sound.id !== 'none' && (
                            <button
                              type="button"
                              onClick={() => handlePreviewAmbient(sound.id)}
                              aria-label={`Preview ${sound.name}`}
                              className={`min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] rounded-lg bg-[#0D1012] border border-white/[0.08] flex items-center justify-center shrink-0 ${
                                sound.isVip ? 'text-amber-400' : 'text-[#00D68F]'
                              }`}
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

                {/* 3. Completion Ring Tone Selector */}
                <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                  <div className="text-[11px] font-semibold text-[#929B9B] flex items-center gap-1.5">
                    <BellRing className="w-3.5 h-3.5 text-[#00D68F]" />
                    <span>Session Completion Tone</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {FOCUS_COMPLETION_TONES.map((tone) => {
                      const selected = selectedCompletionToneId === tone.id;
                      return (
                        <div
                          key={tone.id}
                          className={`rounded-xl p-2.5 border flex items-center justify-between gap-2 transition-colors ${
                            selected
                              ? tone.isVip
                                ? 'bg-amber-400/10 border-amber-400'
                                : 'bg-[#00D68F]/10 border-[#00D68F]'
                              : tone.isVip
                              ? 'bg-[#121719] border-amber-400/25 hover:border-amber-400/45'
                              : 'bg-[#121719] border-white/[0.08]'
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
                            className="text-left min-w-0 flex-1"
                          >
                            <div className="text-xs font-semibold text-[#F5F7F7] flex items-center gap-1 min-w-0">
                              {tone.isVip && (
                                <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                              )}
                              <span className="truncate">{tone.name}</span>
                            </div>
                            <div className="text-[10px] text-[#929B9B] truncate mt-0.5">
                              {tone.subtitle}
                            </div>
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
                            className={`min-h-[40px] sm:min-h-[32px] min-w-[40px] sm:min-w-[32px] rounded-lg bg-[#0D1012] border border-white/[0.08] flex items-center justify-center shrink-0 ${
                              tone.isVip ? 'text-amber-400' : 'text-[#00D68F]'
                            }`}
                          >
                            <Play className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!!activeSession || (!useCustomWindow && durationMinutes < 1)}
            onClick={handleStart}
            className="w-full min-h-[48px] rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold hover:bg-[#00C07F] disabled:opacity-40 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2"
          >
            {customPlan?.isFutureToday ? (
              <>
                <CalendarClock className="w-4 h-4" />
                {`Arm Auto-Lock (${formatHHMMTo12Hour(customStart)} – ${formatHHMMTo12Hour(customEnd)})`}
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                {activeSession
                  ? 'Session Already Running'
                  : useCustomWindow
                  ? `Lock App Until ${formatHHMMTo12Hour(customEnd)}`
                  : durationMinutes < 1
                  ? 'Enter Focus Duration'
                  : `Lock & Start ${formatMinutesAsHours(durationMinutes)} Session`}
              </>
            )}
          </button>
        </div>

        {/* Right Column: Auto-Lock Schedules + Break Timer + Compatibility + History */}
        <div className="lg:col-span-5 space-y-5">
          {/* Scheduled Automatic App Lock Card */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-[#00D68F]" />
                <div>
                  <h2 className="text-base font-semibold text-[#F5F7F7] flex items-center gap-2 flex-wrap">
                    <span>Automatic Lock Schedules</span>
                    {FOCUS_PRO_ACCESS.isProUnlocked && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-400 border border-amber-400/30">
                        <Crown className="w-2.5 h-2.5" />
                        VIP
                      </span>
                    )}
                  </h2>
                  <p className="text-[11px] text-[#929B9B]">
                    App opens Focus Lock automatically when time hits
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!showScheduleModal) {
                    const nowHHMM = getCurrentHHMM();
                    setSchedStart(nowHHMM);
                    setSchedEnd(addMinutesToHHMM(nowHHMM, 60));
                  }
                  setShowScheduleModal((v) => !v);
                }}
                className="min-h-[38px] px-3 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Slot
              </button>
            </div>

            <SetupModal
              open={showScheduleModal}
              title="Add Auto-Lock Schedule"
              subtitle="Automatically lock LEARVEXA during this daily window"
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
                    className="min-h-[42px] flex-1 sm:flex-none px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
                  >
                    Save Auto-Lock
                  </button>
                </div>
              }
            >
              <input
                type="text"
                value={schedTitle}
                onChange={(e) => setSchedTitle(e.target.value)}
                placeholder="Schedule title (e.g., Morning Deep Work)"
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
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
                      onClick={() => {
                        const nowHHMM = getCurrentHHMM();
                        setSchedStart(nowHHMM);
                      }}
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
                          onClick={() =>
                            setSchedEnd(addMinutesToHHMM(schedStart, m))
                          }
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
                  <option value="Strict">Strict App Lock</option>
                  <option value="DedicatedKiosk">Kiosk Deep Lock</option>
                </select>
              </div>
              <input
                type="text"
                value={schedTarget}
                onChange={(e) => setSchedTarget(e.target.value)}
                placeholder="Study target for this locked block"
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
              />
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSchedDays([])}
                  className={`min-h-[40px] sm:min-h-[30px] px-2.5 rounded-lg text-[11px] border ${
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
                      className={`min-h-[40px] sm:min-h-[30px] px-2 rounded-lg text-[11px] border ${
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
                <span>Allow In-Lock PDF Reader</span>
                <input
                  type="checkbox"
                  checked={schedAllowPdf}
                  onChange={(e) => setSchedAllowPdf(e.target.checked)}
                  className="accent-[#00D68F]"
                />
              </label>
            </SetupModal>

            {(db.focusSchedules || []).length === 0 ? (
              <p className="text-xs text-[#929B9B] py-2">
                No automatic focus windows yet. Add a daily time slot (or check &ldquo;Auto-Lock Focus&rdquo; on any Timetable block) and LEARVEXA will automatically seal itself when that time starts.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06] max-h-60 overflow-y-auto">
                {(db.focusSchedules || []).map((rule) => {
                  const sub = db.subjects.find((s) => s.id === rule.subjectId);
                  return (
                    <div
                      key={rule.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono tabular-nums font-semibold text-[#00D68F]">
                            {rule.startTime} – {rule.endTime}
                          </span>
                          <span aria-hidden="true" className="text-[#929B9B]">·</span>
                          <span className="text-[#929B9B] truncate">
                            {rule.days.length === 0 ? 'Daily' : rule.days.join(', ')}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-[#F5F7F7] truncate mt-0.5">
                          {rule.title} ({sub?.name || 'General Study'})
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onSaveFocusSchedule({ ...rule, enabled: !rule.enabled })
                          }
                          className={`min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border ${
                            rule.enabled
                              ? 'bg-[#00D68F]/15 border-[#00D68F]/40 text-[#00D68F]'
                              : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                          }`}
                        >
                          {rule.enabled ? 'Armed' : 'Off'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFocusSchedule(rule.id)}
                          aria-label="Delete schedule"
                          className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] flex items-center justify-center rounded-lg bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Break Timer Strip */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#438BFF]/15 border border-[#438BFF]/30 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4 text-[#438BFF]" />
                </div>
                <div>
                  <p className="text-xs text-[#929B9B]">Between-Session Rest Timer</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                    {String(Math.floor(breakSecondsLeft / 60)).padStart(2, '0')}:
                    {String(breakSecondsLeft % 60).padStart(2, '0')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (breakSecondsLeft === 0) setBreakSecondsLeft(breakDurationMins * 60);
                  setBreakRunning(!breakRunning);
                }}
                className="min-h-[38px] px-4 rounded-xl bg-[#438BFF] text-white text-xs font-semibold"
              >
                {breakRunning ? 'Pause' : 'Start Rest'}
              </button>
            </div>
            <div className="flex items-center gap-2">
              {[5, 10, 15, 20].map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={breakRunning}
                  onClick={() => {
                    setBreakDurationMins(m);
                    setBreakSecondsLeft(m * 60);
                  }}
                  className={`min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg text-xs font-mono border disabled:opacity-40 ${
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
                onClick={() => {
                  setBreakRunning(false);
                  setBreakSecondsLeft(breakDurationMins * 60);
                }}
                className="ml-auto min-h-[40px] sm:min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.08] text-xs text-[#929B9B]"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Session History */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#F5F7F7]">Session History</h2>
              <span className="text-xs font-mono tabular-nums text-[#929B9B]">
                {visibleHistory.length} records
              </span>
            </div>

            {visibleHistory.length === 0 ? (
              <p className="text-xs text-[#929B9B] py-4">
                No focus sessions recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06] max-h-56 overflow-y-auto pr-1">
                {visibleHistory.slice(0, 8).map((item) => {
                  const sub = db.subjects.find((s) => s.id === item.subjectId);
                  return (
                    <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#F5F7F7] truncate">
                          {sub?.name || 'Study'}
                        </p>
                        <p className="text-xs text-[#929B9B] truncate mt-0.5">
                          {item.studyTarget}
                        </p>
                        <p className="text-[11px] text-[#929B9B] mt-1">
                          {item.mode} · {item.status.replace('_', ' ')}
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-[#00D68F] shrink-0">
                        {item.actualMinutes}m
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};
