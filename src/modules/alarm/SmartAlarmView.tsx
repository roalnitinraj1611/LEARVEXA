import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ProBadge } from '../../components/ProBadge';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  AlarmClock,
  AlertTriangle,
  BatteryCharging,
  Bell,
  BellRing,
  Brain,
  Calculator,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Flame,
  Flashlight,
  Footprints,
  Info,
  Keyboard,
  Moon,
  Music,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Smartphone,
  Square,
  Target,
  Trash2,
  Upload,
  Vibrate,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AlarmAlertMode,
  AlarmCategory,
  AlarmChallengeKey,
  AlarmConfiguration,
  AlarmDismissMethod,
  AlarmHistory,
  AlarmMemoryMode,
  AlarmProSettings,
  AlarmRingtoneCategory,
  AlarmShakeSensitivity,
  AlarmSoundId,
  AlarmVibrationMode,
  AppDatabaseState,
  ChallengeDifficulty,
  DayOfWeek,
  MorningMissionTask,
  NavSection,
  SnoozeMinutesOption,
  TimetableEntry,
} from '../../core/types';
import {
  ALARM_RINGTONE_CATALOG,
  VIBRATION_PATTERN_SPECS,
  alarmAudioEngine,
  getRingtoneInfo,
} from '../../core/alarmAudioEngine';
import {
  ALARM_CATEGORY_OPTIONS,
  ALARM_LABEL_PRESETS,
  DEFAULT_ALARM_PRO_SETTINGS,
  MEMORY_SYMBOL_CHARS,
  TYPING_MISSION_PHRASES,
  formatRepeatSchedule,
  generateSecureQrToken,
  generateSymbolSequence,
  getAlarmCategoryLabel,
  getEnabledChallengeOrder,
  getNextAlarmOccurrence,
  hasAnyAlarmMission,
  maskQrTokenForDisplay,
  parseCustomDateTriggerMs,
  resolveAlarmDismissMethod,
  verifyScannedQrPayload,
} from '../../core/alarmUtils';
import { SleepNapPanel } from './SleepNapPanel';
import { AlarmSettingsPanel } from './AlarmSettingsPanel';
import {
  AndroidAlarmReliabilityStatus,
  checkNativeNotificationPermission,
  getAndroidAlarmReliabilityStatus,
  isNativeCapacitor,
  openExactAlarmSettings,
  openFullScreenIntentSettings,
  openOverlayPermissionSettings,
  requestIgnoreBatteryOptimizations,
  requestNativeNotificationPermission,
} from '../../core/nativeNotifications';
import {
  CustomRingtoneMeta,
  deleteCustomRingtoneBlob,
  getCustomRingtoneBlob,
  getTodayDateStr,
  listCustomRingtonesMeta,
  renameCustomRingtoneBlob,
  saveCustomRingtoneBlob,
} from '../../core/storage';
import {
  persistCustomRingtoneToNative,
  removeCustomRingtoneFromNative,
  saveOrShareBlob,
  validateNativeCustomRingtone,
} from '../../core/nativeAndroid';
import { sleepAudioEngine } from '../../core/sleepAudioEngine';

interface SnoozedAlarmItem {
  alarmId: string;
  alarmLabel: string;
  wakeAtMs: number;
  snoozeMinutes: number;
}

interface SmartAlarmViewProps {
  db: AppDatabaseState;
  ringingAlarm: AlarmConfiguration | null;
  isPreviewRing?: boolean;
  snoozedAlarms?: SnoozedAlarmItem[];
  snoozeUsedByAlarmId?: Record<string, number>;
  activeNapEndsAtMs?: number | null;
  onStartPowerNap?: (minutes: number) => void;
  onCancelPowerNap?: () => void;
  onStartFocusAfterAlarm?: (minutes: number, label: string) => void;
  onSnoozeAlarm: (alarm: AlarmConfiguration, minutes: SnoozeMinutesOption) => void;
  onCancelSnooze?: (alarmId: string) => void;
  onDismissAlarm: (historyEntry: Omit<AlarmHistory, 'id'>, sourceAlarm?: AlarmConfiguration) => void;
  onSaveAlarm: (alarm: AlarmConfiguration) => void;
  onDeleteAlarm: (alarmId: string) => void;
  onPreviewAlarm?: (alarm: AlarmConfiguration) => void;
  onNavigate?: (section: NavSection) => void;
  onSaveMorningMissionTasks?: (tasks: MorningMissionTask[]) => void;
  onToggleMorningMissionTaskToday?: (taskId: string) => void;
  onSaveAlarmProSettings?: (settings: AlarmProSettings) => void;
}

const ALL_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SNOOZE_OPTIONS: SnoozeMinutesOption[] = [5, 10, 15];
const VIBRATION_MODES: AlarmVibrationMode[] = ['strong', 'continuous', 'pulse'];

const CATEGORY_TABS: Array<{ id: AlarmRingtoneCategory; label: string }> = [
  { id: 'hard', label: 'Hard' },
  { id: 'medium', label: 'Medium' },
  { id: 'soft', label: 'Soft' },
  { id: 'custom', label: 'Custom' },
];

function formatAudioFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

interface MathQuestion {
  prompt: string;
  answer: number;
}

function generateMathQuestions(difficulty: ChallengeDifficulty): MathQuestion[] {
  const questions: MathQuestion[] = [];
  for (let i = 0; i < 3; i++) {
    const opPool = difficulty === 'Easy' ? ['+', '-'] : ['+', '-', '*', '/'];
    const op = opPool[Math.floor(Math.random() * opPool.length)];
    let a = 0;
    let b = 0;
    let ans = 0;

    if (op === '+') {
      const max = difficulty === 'Easy' ? 25 : difficulty === 'Medium' ? 95 : 290;
      a = Math.floor(Math.random() * max) + 5;
      b = Math.floor(Math.random() * max) + 5;
      ans = a + b;
    } else if (op === '-') {
      const max = difficulty === 'Easy' ? 30 : difficulty === 'Medium' ? 120 : 350;
      b = Math.floor(Math.random() * (max / 2)) + 4;
      a = b + Math.floor(Math.random() * (max / 2)) + 3;
      ans = a - b;
    } else if (op === '*') {
      const maxA = difficulty === 'Medium' ? 14 : 24;
      const maxB = difficulty === 'Medium' ? 12 : 19;
      a = Math.floor(Math.random() * maxA) + 3;
      b = Math.floor(Math.random() * maxB) + 3;
      ans = a * b;
    } else {
      b = Math.floor(Math.random() * (difficulty === 'Medium' ? 11 : 17)) + 2;
      ans = Math.floor(Math.random() * (difficulty === 'Medium' ? 15 : 25)) + 2;
      a = b * ans;
    }
    questions.push({ prompt: `${a} ${op} ${b}`, answer: ans });
  }
  return questions;
}

function generateMemorySequence(length: number): string {
  let seq = '';
  for (let i = 0; i < length; i++) {
    seq += String(Math.floor(Math.random() * 10));
  }
  return seq;
}

function dataUrlToPngBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(parts[1] || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function decodeQrFromImageElement(img: HTMLImageElement): string {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) return '';

  const maxDims = [1200, 1800];
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  for (const maxDim of maxDims) {
    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
      inversionAttempts: 'attemptBoth',
    });
    if (decoded?.data?.trim()) {
      return decoded.data.trim();
    }
    if (scale === 1) break;
  }

  return '';
}

export const SmartAlarmView: React.FC<SmartAlarmViewProps> = ({
  db,
  ringingAlarm,
  isPreviewRing = false,
  snoozedAlarms = [],
  snoozeUsedByAlarmId = {},
  activeNapEndsAtMs = null,
  onStartPowerNap,
  onCancelPowerNap,
  onStartFocusAfterAlarm,
  onSnoozeAlarm,
  onCancelSnooze,
  onDismissAlarm,
  onSaveAlarm,
  onDeleteAlarm,
  onPreviewAlarm,
  onSaveAlarmProSettings,
}) => {
  const [alarmViewTab, setAlarmViewTab] = useState<'alarms' | 'sleep' | 'settings'>('alarms');
  const [showHistorySection, setShowHistorySection] = useState(false);
  const [editingAlarm, setEditingAlarm] = useState<AlarmConfiguration | null>(null);
  const [isNewAlarmDraft, setIsNewAlarmDraft] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [confirmDeleteAlarmId, setConfirmDeleteAlarmId] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const savingAlarmRef = useRef(false);
  const editorSnapshotRef = useRef<string>('');
  const requestCloseEditorRef = useRef<() => void>(() => {});

  // Lock background page scroll while the setup/edit popup is open & support Escape key
  useEffect(() => {
    if (!editingAlarm || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        requestCloseEditorRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [editingAlarm]);
  const [ringtoneCategory, setRingtoneCategory] = useState<AlarmRingtoneCategory>('hard');
  const [previewingSoundId, setPreviewingSoundId] = useState<AlarmSoundId | null>(null);
  const [previewingCustomId, setPreviewingCustomId] = useState<string | null>(null);
  const [customLibrary, setCustomLibrary] = useState<CustomRingtoneMeta[]>([]);
  const [renamingCustomId, setRenamingCustomId] = useState<string | null>(null);
  const [renameCustomDraft, setRenameCustomDraft] = useState('');
  const [confirmDeleteCustomId, setConfirmDeleteCustomId] = useState<string | null>(null);
  const [customUploadStatus, setCustomUploadStatus] = useState('');
  const [applyAllToneStatus, setApplyAllToneStatus] = useState('');
  const [editorError, setEditorError] = useState('');
  const [showMissionsSection, setShowMissionsSection] = useState(false);
  const [showRingtoneSection, setShowRingtoneSection] = useState(false);
  const [showAlertSection, setShowAlertSection] = useState(false);

  const refreshCustomLibrary = async () => {
    try {
      const list = await listCustomRingtonesMeta();
      setCustomLibrary(list);
    } catch {
      // Ignore IndexedDB unavailability
    }
  };

  useEffect(() => {
    void refreshCustomLibrary();
  }, []);
  const [dismissSuccessBanner, setDismissSuccessBanner] = useState('');
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    if (isNativeCapacitor()) return 'default';
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });
  const [reliabilityStatus, setReliabilityStatus] =
    useState<AndroidAlarmReliabilityStatus | null>(null);
  const refreshReliability = async () => {
    if (!isNativeCapacitor()) return;
    const [perm, rel] = await Promise.all([
      checkNativeNotificationPermission(),
      getAndroidAlarmReliabilityStatus(),
    ]);
    setNotifPermission(perm);
    if (rel) setReliabilityStatus(rel);
  };
  useEffect(() => {
    if (!isNativeCapacitor()) return;
    void refreshReliability();
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void refreshReliability();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  const [cameraPermissionState, setCameraPermissionState] = useState<string>('prompt');

  // Per-alarm QR Setup Wizard & Retest state inside Editor
  const [qrSetupOpen, setQrSetupOpen] = useState(false);
  const [editorQrPreviewUrl, setEditorQrPreviewUrl] = useState('');
  const [qrSetupMode, setQrSetupMode] = useState<'idle' | 'register_scan' | 'retest_scan'>('idle');
  const [qrSetupStatus, setQrSetupStatus] = useState<{
    tone: 'neutral' | 'success' | 'error';
    message: string;
  } | null>(null);
  const [setupCameraActive, setSetupCameraActive] = useState(false);
  const setupVideoRef = useRef<HTMLVideoElement | null>(null);
  const setupStreamRef = useRef<MediaStream | null>(null);
  const setupScanActiveRef = useRef(false);
  const setupRafIdRef = useRef<number | null>(null);
  const setupCamGenRef = useRef(0);
  const ringCamGenRef = useRef(0);
  const previewReqIdRef = useRef(0);
  const previewTimerRef = useRef<number | null>(null);
  const memoryHideTimerRef = useRef<number | null>(null);
  const shakeCompletedRef = useRef(false);
  const actionHandledForRingRef = useRef(false);

  // Live clock for Full-Screen Ringing UI and Next Alarm countdown
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Check camera permission state passively if browser supports navigator.permissions
  useEffect(() => {
    let mounted = true;
    const checkCamPerm = async () => {
      try {
        if (navigator.permissions && navigator.permissions.query) {
          const res = await navigator.permissions.query({
            name: 'camera' as PermissionName,
          });
          if (mounted) setCameraPermissionState(res.state);
          res.onchange = () => {
            if (mounted) setCameraPermissionState(res.state);
          };
        }
      } catch {
        // Ignore browsers that don't allow querying 'camera'
      }
    };
    checkCamPerm();
    return () => {
      mounted = false;
    };
  }, []);

  // Active Ringing Flow State
  const [flowStep, setFlowStep] = useState<'ringing' | 'math' | 'memory' | 'typing' | 'shake' | 'step' | 'qr'>('ringing');
  const [triggeredAtIso, setTriggeredAtIso] = useState('');
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [ringtoneFallbackWarning, setRingtoneFallbackWarning] = useState('');
  const [mathQuestions, setMathQuestions] = useState<MathQuestion[]>([]);
  const [mathIdx, setMathIdx] = useState(0);
  const [mathInput, setMathInput] = useState('');
  const [mathError, setMathError] = useState('');

  const [memoryRound, setMemoryRound] = useState(1);
  const [memorySeq, setMemorySeq] = useState('');
  const [memoryVisible, setMemoryVisible] = useState(true);
  const [memoryInput, setMemoryInput] = useState('');
  const [memoryError, setMemoryError] = useState('');

  const [typingPhrase, setTypingPhrase] = useState('');
  const [typingInput, setTypingInput] = useState('');
  const [typingError, setTypingError] = useState('');

  const [shakeCount, setShakeCount] = useState(0);
  const lastShakeAtRef = useRef(0);
  const [stepCount, setStepCount] = useState(0);
  const [stepSensorMissing, setStepSensorMissing] = useState(false);
  const lastStepAtRef = useRef(0);
  const stepCompletedRef = useRef(false);
  const torchStreamRef = useRef<MediaStream | null>(null);
  const torchTimerRef = useRef<number | null>(null);
  const torchOnRef = useRef(false);
  const [lastDismissedFocusOffer, setLastDismissedFocusOffer] = useState<{ label: string; minutes: number } | null>(null);

  const [qrStatusTone, setQrStatusTone] = useState<'neutral' | 'error' | 'success'>('neutral');
  const [qrStatusMsg, setQrStatusMsg] = useState('');
  const [cameraPermissionDenied, setCameraPermissionDenied] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ringStreamRef = useRef<MediaStream | null>(null);
  const ringScanActiveRef = useRef(false);
  const ringRafIdRef = useRef<number | null>(null);
  const lastWrongScanToastRef = useRef(0);

  const supportsCameraQr =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const supportsVibration =
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  // Render QR preview locally for the currently edited alarm
  useEffect(() => {
    const token = editingAlarm?.registeredQrPayload?.trim();
    if (!token) {
      setEditorQrPreviewUrl('');
      return;
    }
    QRCode.toDataURL(token, {
      width: 240,
      margin: 2,
      color: { dark: '#050607', light: '#F5F7F7' },
    })
      .then(setEditorQrPreviewUrl)
      .catch(() => setEditorQrPreviewUrl(''));
  }, [editingAlarm?.registeredQrPayload]);

  const stopFlashlight = () => {
    if (torchTimerRef.current !== null) {
      window.clearInterval(torchTimerRef.current);
      torchTimerRef.current = null;
    }
    torchOnRef.current = false;
    if (torchStreamRef.current) {
      const track = torchStreamRef.current.getVideoTracks()[0];
      if (track) {
        track
          .applyConstraints({ advanced: [{ torch: false } as MediaTrackConstraintSet] })
          .catch(() => {});
      }
      torchStreamRef.current.getTracks().forEach((t) => t.stop());
      torchStreamRef.current = null;
    }
  };

  // Stop playback, timers, flashlight & cameras on unmount
  useEffect(() => {
    return () => {
      if (previewTimerRef.current !== null) clearTimeout(previewTimerRef.current);
      if (memoryHideTimerRef.current !== null) clearTimeout(memoryHideTimerRef.current);
      alarmAudioEngine.stopAll();
      stopFlashlight();
      stopRingCamera();
      stopSetupCamera();
    };
  }, []);

  const stopSetupCamera = () => {
    setupCamGenRef.current += 1;
    setupScanActiveRef.current = false;
    if (setupRafIdRef.current !== null) {
      cancelAnimationFrame(setupRafIdRef.current);
      setupRafIdRef.current = null;
    }
    setSetupCameraActive(false);
    if (setupStreamRef.current) {
      setupStreamRef.current.getTracks().forEach((t) => t.stop());
      setupStreamRef.current = null;
    }
    if (setupVideoRef.current) {
      setupVideoRef.current.srcObject = null;
    }
  };

  const stopRingCamera = () => {
    ringCamGenRef.current += 1;
    ringScanActiveRef.current = false;
    if (ringRafIdRef.current !== null) {
      cancelAnimationFrame(ringRafIdRef.current);
      ringRafIdRef.current = null;
    }
    setCameraActive(false);
    if (ringStreamRef.current) {
      ringStreamRef.current.getTracks().forEach((t) => t.stop());
      ringStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  // Active Ringing Audio + Vibration + Screen Wake Lock + Auto-Miss (3 min)
  useEffect(() => {
    let cancelled = false;
    let wakeLockSentinel: { release?: () => Promise<void> } | null = null;
    let missTimeout: number | null = null;
    let autoCamTimeout: number | null = null;

    if (ringingAlarm) {
      stopSetupCamera();
      sleepAudioEngine.stop();
      const hasToggleMission =
        Boolean(ringingAlarm.challengesEnabled) &&
        Boolean(
          ringingAlarm.enableMathChallenge ||
            ringingAlarm.enableMemoryChallenge ||
            ringingAlarm.enableTypingChallenge ||
            ringingAlarm.enableShakeChallenge ||
            ringingAlarm.enableStepChallenge
        );
      const isQrOnlyDismiss =
        resolveAlarmDismissMethod(ringingAlarm) === 'qr' && !hasToggleMission;

      const phrasePool = TYPING_MISSION_PHRASES[ringingAlarm.difficulty] || TYPING_MISSION_PHRASES.Medium;
      setTypingPhrase(phrasePool[Math.floor(Math.random() * phrasePool.length)]);
      setTypingInput('');
      setTypingError('');
      setShakeCount(0);
      setStepCount(0);
      setStepSensorMissing(false);
      stepCompletedRef.current = false;

      const startedAtIso = new Date().toISOString();
      actionHandledForRingRef.current = false;
      shakeCompletedRef.current = false;
      if (memoryHideTimerRef.current !== null) {
        clearTimeout(memoryHideTimerRef.current);
        memoryHideTimerRef.current = null;
      }
      setTriggeredAtIso(startedAtIso);
      setFlowStep(isQrOnlyDismiss ? 'qr' : 'ringing');
      setMathQuestions(generateMathQuestions(ringingAlarm.difficulty));
      setMathIdx(0);
      setMathInput('');
      setMathError('');
      setMemoryRound(1);
      setMemoryError('');
      setQrStatusMsg(
        isQrOnlyDismiss
          ? 'Scan your registered QR code to silence and dismiss.'
          : ''
      );
      setQrStatusTone('neutral');
      setCameraPermissionDenied(false);
      setPreviewingSoundId(null);

      // Keep external native phone camera primary so WebView doesn't steal camera lock.
      void autoCamTimeout;

      const usedSnoozeCount = snoozeUsedByAlarmId[ringingAlarm.id] ?? 0;
      const effectiveGradual =
        Boolean(ringingAlarm.gradualVolume) ||
        (usedSnoozeCount > 0 && ringingAlarm.gradualAfterSnooze !== false);

      alarmAudioEngine
        .startPlayback({
          soundId: ringingAlarm.soundId,
          volumePercent: ringingAlarm.volumePercent ?? 90,
          highVolumeBoost: ringingAlarm.highVolumeBoost ?? true,
          gradualVolume: effectiveGradual,
          vibration: ringingAlarm.vibration,
          vibrationMode: ringingAlarm.vibrationMode ?? 'strong',
          alertMode: ringingAlarm.alertMode ?? 'sound_vibration',
          customRingtoneId: ringingAlarm.customRingtoneId,
          loop: ringingAlarm.ringUntilAction !== false,
          onCustomFallback: (reason) => setRingtoneFallbackWarning(reason),
        })
        .then((res) => {
          if (cancelled) return;
          setAutoplayBlocked(res.blockedByAutoplay);
          setRingtoneFallbackWarning(
            res.customFallbackUsed ? res.customFallbackReason || 'Custom ringtone unavailable — using fallback alarm tone.' : ''
          );
        });

      // Best-effort flashlight alert blinking (if enabled and hardware supports torch)
      if (ringingAlarm.flashlightEnabled && navigator.mediaDevices?.getUserMedia && !isQrOnlyDismiss) {
        navigator.mediaDevices
          .getUserMedia({ video: { facingMode: 'environment' } })
          .then((stream) => {
            if (cancelled) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            const track = stream.getVideoTracks()[0];
            const caps = track?.getCapabilities?.() as
              | (MediaTrackCapabilities & { torch?: boolean })
              | undefined;
            if (!track || !caps?.torch) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            torchStreamRef.current = stream;
            torchOnRef.current = true;
            track
              .applyConstraints({ advanced: [{ torch: true } as MediaTrackConstraintSet] })
              .catch(() => {});
            torchTimerRef.current = window.setInterval(() => {
              if (cancelled || !torchStreamRef.current) return;
              torchOnRef.current = !torchOnRef.current;
              track
                .applyConstraints({
                  advanced: [{ torch: torchOnRef.current } as MediaTrackConstraintSet],
                })
                .catch(() => {});
            }, 650);
          })
          .catch(() => {});
      }

      const navAny = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (navAny.wakeLock) {
        navAny.wakeLock
          .request('screen')
          .then((sentinel) => {
            if (cancelled) {
              sentinel.release?.().catch(() => {});
              return;
            }
            wakeLockSentinel = sentinel;
          })
          .catch(() => {});
      }

      if (!isPreviewRing) {
        missTimeout = window.setTimeout(() => {
          if (actionHandledForRingRef.current) return;
          actionHandledForRingRef.current = true;
          alarmAudioEngine.stopAll();
          stopFlashlight();
          stopRingCamera();
          onDismissAlarm(
            {
              alarmId: ringingAlarm.id,
              alarmLabel: ringingAlarm.label,
              triggeredAt: startedAtIso,
              dismissedAt: new Date().toISOString(),
              triggeredDate: getTodayDateStr(),
              mathScore: 'Missed',
              memoryLevelReached: 0,
              qrVerified: false,
              outcome: 'missed',
            },
            ringingAlarm
          );
        }, 180_000);
      }
    } else {
      actionHandledForRingRef.current = false;
      if (memoryHideTimerRef.current !== null) {
        clearTimeout(memoryHideTimerRef.current);
        memoryHideTimerRef.current = null;
      }
      alarmAudioEngine.stopAll();
      stopFlashlight();
      setAutoplayBlocked(false);
      setRingtoneFallbackWarning('');
      stopRingCamera();
    }

    return () => {
      cancelled = true;
      if (autoCamTimeout !== null) clearTimeout(autoCamTimeout);
      if (missTimeout !== null) clearTimeout(missTimeout);
      if (wakeLockSentinel?.release) {
        wakeLockSentinel.release().catch(() => {});
      }
      stopFlashlight();
      if (!ringingAlarm) {
        alarmAudioEngine.stopAll();
      }
    };
  }, [ringingAlarm]);

  const handleTogglePreviewTone = async (
    soundId: AlarmSoundId,
    opts?: {
      volumePercent?: number;
      highVolumeBoost?: boolean;
      vibration?: boolean;
      vibrationMode?: AlarmVibrationMode;
      alertMode?: AlarmAlertMode;
      customRingtoneId?: string;
    }
  ) => {
    const targetCustomId = opts?.customRingtoneId ?? editingAlarm?.customRingtoneId;
    const isSameCustom =
      soundId === 'custom_audio' &&
      Boolean(targetCustomId) &&
      previewingCustomId === targetCustomId;

    if (previewTimerRef.current !== null) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }

    const myPreviewReqId = ++previewReqIdRef.current;

    if (
      (soundId !== 'custom_audio' && previewingSoundId === soundId) ||
      isSameCustom
    ) {
      alarmAudioEngine.stopAll();
      setPreviewingSoundId(null);
      setPreviewingCustomId(null);
      return;
    }

    setPreviewingSoundId(soundId);
    setPreviewingCustomId(soundId === 'custom_audio' ? targetCustomId || null : null);
    const res = await alarmAudioEngine.preview({
      soundId,
      volumePercent: opts?.volumePercent ?? editingAlarm?.volumePercent ?? 90,
      highVolumeBoost: opts?.highVolumeBoost ?? editingAlarm?.highVolumeBoost ?? true,
      vibration: opts?.vibration ?? editingAlarm?.vibration ?? true,
      vibrationMode: opts?.vibrationMode ?? editingAlarm?.vibrationMode ?? 'strong',
      alertMode: opts?.alertMode ?? 'sound_vibration',
      customRingtoneId: targetCustomId,
      onCustomFallback: (reason) => {
        if (previewReqIdRef.current === myPreviewReqId) {
          setCustomUploadStatus(reason);
        }
      },
    });
    if (previewReqIdRef.current !== myPreviewReqId) return;
    if (res.customFallbackUsed && res.customFallbackReason) {
      setCustomUploadStatus(res.customFallbackReason);
    } else if (res.blockedByAutoplay) {
      setCustomUploadStatus('Audio playback was blocked by browser policy. Tap Play again.');
    }
    previewTimerRef.current = window.setTimeout(() => {
      if (previewReqIdRef.current !== myPreviewReqId) return;
      setPreviewingSoundId((curr) => (curr === soundId ? null : curr));
      if (soundId === 'custom_audio' && targetCustomId) {
        setPreviewingCustomId((curr) => (curr === targetCustomId ? null : curr));
      }
      previewTimerRef.current = null;
    }, 2200);
  };

  const handleTestVibrationOnly = (mode: AlarmVibrationMode) => {
    alarmAudioEngine.testVibration(mode, 2400);
  };

  const handleUploadCustomRingtone = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingAlarm) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|aac)$/i.test(file.name)) {
      setCustomUploadStatus('Please select a valid audio file (.mp3, .wav, .ogg, .m4a).');
      e.target.value = '';
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setCustomUploadStatus('Audio file exceeds 15 MB local limit.');
      e.target.value = '';
      return;
    }

    try {
      const data = await file.arrayBuffer();
      const ringtoneId = `rt_${Date.now()}`;
      const cleanName = file.name.replace(/\.[^.]+$/, '') || file.name;
      await saveCustomRingtoneBlob({
        id: ringtoneId,
        name: cleanName,
        mimeType: file.type || 'audio/mpeg',
        data,
        sizeBytes: file.size,
        addedAt: new Date().toISOString(),
      });
      const nativePath = await persistCustomRingtoneToNative(
        ringtoneId,
        file.type || 'audio/mpeg',
        data,
        file.name
      );
      const draftId = editingAlarm.id;
      await refreshCustomLibrary();
      setEditingAlarm((prev) =>
        prev && prev.id === draftId
          ? {
              ...prev,
              soundId: 'custom_audio',
              alertMode: 'sound_vibration',
              customRingtoneId: ringtoneId,
              customRingtoneName: cleanName,
              customRingtoneNativePath: nativePath || undefined,
            }
          : prev
      );
      setCustomUploadStatus(
        nativePath
          ? `Added & synced for lock-screen alarm: ${cleanName}`
          : isNativeCapacitor()
          ? `Saved "${cleanName}" locally, but lock-screen file sync failed — phone may fall back if screen is off.`
          : `Added to Custom Library: ${cleanName}`
      );
    } catch {
      setCustomUploadStatus('Could not store audio file locally.');
    }
    e.target.value = '';
  };

  const handleRenameCustomSound = async (ringtoneId: string) => {
    const trimmed = renameCustomDraft.trim();
    if (!trimmed) {
      setRenamingCustomId(null);
      return;
    }
    try {
      await renameCustomRingtoneBlob(ringtoneId, trimmed);
      await refreshCustomLibrary();
      if (editingAlarm && editingAlarm.customRingtoneId === ringtoneId) {
        setEditingAlarm({ ...editingAlarm, customRingtoneName: trimmed });
      }
      db.alarms
        .filter((a) => a.customRingtoneId === ringtoneId)
        .forEach((a) => onSaveAlarm({ ...a, customRingtoneName: trimmed }));
      setCustomUploadStatus(`Renamed sound to "${trimmed}".`);
    } catch {
      setCustomUploadStatus('Could not rename custom audio.');
    }
    setRenamingCustomId(null);
    setRenameCustomDraft('');
  };

  const handleDeleteCustomSound = async (ringtoneId: string) => {
    try {
      if (previewingCustomId === ringtoneId) {
        alarmAudioEngine.stopAll();
        setPreviewingCustomId(null);
        setPreviewingSoundId(null);
      }
      const linkedPaths = db.alarms
        .filter((a) => a.customRingtoneId === ringtoneId && a.customRingtoneNativePath)
        .map((a) => a.customRingtoneNativePath as string);
      if (editingAlarm?.customRingtoneId === ringtoneId && editingAlarm.customRingtoneNativePath) {
        linkedPaths.push(editingAlarm.customRingtoneNativePath);
      }
      for (const p of new Set(linkedPaths)) {
        await removeCustomRingtoneFromNative(p);
      }
      await deleteCustomRingtoneBlob(ringtoneId);
      await refreshCustomLibrary();
      if (editingAlarm && editingAlarm.customRingtoneId === ringtoneId) {
        setEditingAlarm({
          ...editingAlarm,
          soundId:
            editingAlarm.soundId === 'custom_audio'
              ? 'learvexa_bass_wake'
              : editingAlarm.soundId,
          customRingtoneId: undefined,
          customRingtoneName: undefined,
          customRingtoneNativePath: undefined,
        });
      }
      db.alarms
        .filter((a) => a.customRingtoneId === ringtoneId)
        .forEach((a) =>
          onSaveAlarm({
            ...a,
            soundId:
              a.soundId === 'custom_audio' ? 'learvexa_bass_wake' : a.soundId,
            customRingtoneId: undefined,
            customRingtoneName: undefined,
            customRingtoneNativePath: undefined,
          })
        );
      setCustomUploadStatus('Removed custom sound from local library.');
    } catch {
      setCustomUploadStatus('Could not remove custom audio.');
    }
    setConfirmDeleteCustomId(null);
  };

  const handleSelectCustomRingtone = async (item: { id: string; name: string }) => {
    if (!editingAlarm) return;
    const draftId = editingAlarm.id;
    const isNative = isNativeCapacitor();
    setEditingAlarm((prev) =>
      prev && prev.id === draftId
        ? {
            ...prev,
            soundId: 'custom_audio',
            alertMode: 'sound_vibration',
            customRingtoneId: item.id,
            customRingtoneName: item.name,
            customRingtoneNativePath:
              prev.customRingtoneId === item.id
                ? prev.customRingtoneNativePath
                : undefined,
          }
        : prev
    );
    let syncedPath: string | undefined;
    try {
      const stored = await getCustomRingtoneBlob(item.id);
      if (stored?.data) {
        syncedPath =
          (await persistCustomRingtoneToNative(
            stored.id,
            stored.mimeType,
            stored.data,
            stored.name
          )) || undefined;
      }
    } catch {
      // Non-fatal on web
    }
    if (isNative && !syncedPath) {
      setCustomUploadStatus(
        `Selected "${item.name}", but lock-screen file sync failed.`
      );
    } else {
      setCustomUploadStatus('');
    }
    if (syncedPath) {
      setEditingAlarm((prev) =>
        prev &&
        prev.id === draftId &&
        prev.soundId === 'custom_audio' &&
        prev.customRingtoneId === item.id
          ? {
              ...prev,
              customRingtoneNativePath: syncedPath,
            }
          : prev
      );
    }
  };

  const handleApplyToneToAllAlarms = async () => {
    if (!editingAlarm || db.alarms.length === 0) return;
    if (
      editingAlarm.soundId === 'custom_audio' &&
      editingAlarm.alertMode !== 'vibration_only' &&
      !editingAlarm.customRingtoneId
    ) {
      setCustomUploadStatus('Select or upload a custom audio file before applying to all alarms.');
      return;
    }

    let nextSoundId = editingAlarm.soundId;
    let nextNativePath = editingAlarm.customRingtoneNativePath;
    let warningNote = '';
    if (nextSoundId === 'custom_audio' && editingAlarm.alertMode !== 'vibration_only') {
      const check = await alarmAudioEngine.validateCustomRingtone(editingAlarm.customRingtoneId);
      if (!check.ok) {
        setCustomUploadStatus(
          `${check.reason || 'Custom ringtone missing.'} Could not apply to all alarms.`
        );
        return;
      }
      if (editingAlarm.customRingtoneId) {
        const nativeOk = nextNativePath
          ? await validateNativeCustomRingtone(nextNativePath)
          : false;
        if (!nativeOk) {
          try {
            const stored = await getCustomRingtoneBlob(editingAlarm.customRingtoneId);
            if (stored?.data) {
              const synced = await persistCustomRingtoneToNative(
                stored.id,
                stored.mimeType,
                stored.data,
                stored.name
              );
              nextNativePath = synced || undefined;
            }
          } catch {
            // Keep warning below if native sync fails
          }
        }
        if (isNativeCapacitor() && !nextNativePath) {
          warningNote = ' (lock-screen file sync failed)';
        }
      }
    }

    const toneName = getRingtoneInfo(
      nextSoundId,
      editingAlarm.customRingtoneName
    ).name;
    db.alarms.forEach((a) => {
      onSaveAlarm({
        ...a,
        soundId: nextSoundId,
        alertMode: editingAlarm.alertMode ?? 'sound_vibration',
        vibration: editingAlarm.alertMode === 'vibration_only' ? true : a.vibration,
        customRingtoneId:
          nextSoundId === 'custom_audio'
            ? editingAlarm.customRingtoneId
            : undefined,
        customRingtoneName:
          nextSoundId === 'custom_audio'
            ? editingAlarm.customRingtoneName
            : undefined,
        customRingtoneNativePath:
          nextSoundId === 'custom_audio' ? nextNativePath : undefined,
      });
    });
    setApplyAllToneStatus(
      editingAlarm.alertMode === 'vibration_only'
        ? `Set Vibration Only on ${db.alarms.length} alarms.`
        : `Applied "${toneName}" to ${db.alarms.length} alarms${warningNote}.`
    );
    window.setTimeout(() => setApplyAllToneStatus(''), 3500);
  };

  // ============================================================================
  // SETUP QR: SCAN CAMERA / SCAN IMAGE / GENERATE PRINTABLE QR / RETEST
  // ============================================================================
  const [generatedPrintableQrToken, setGeneratedPrintableQrToken] = useState('');
  const [generatedPrintableQrUrl, setGeneratedPrintableQrUrl] = useState('');

  useEffect(() => {
    if (!generatedPrintableQrToken) {
      setGeneratedPrintableQrUrl('');
      return;
    }
    QRCode.toDataURL(generatedPrintableQrToken, {
      width: 220,
      margin: 2,
      color: { dark: '#050607', light: '#F5F7F7' },
    })
      .then(setGeneratedPrintableQrUrl)
      .catch(() => setGeneratedPrintableQrUrl(''));
  }, [generatedPrintableQrToken]);

  const handleGeneratePrintableQrHelper = () => {
    const token = generateSecureQrToken();
    setGeneratedPrintableQrToken(token);
    setQrSetupStatus({
      tone: 'neutral',
      message:
        'Printable QR generated below. Save/print it and scan it with "Scan & Set My QR Code", or click "Link Generated QR Directly".',
    });
  };

  const handleUseGeneratedQrDirectly = () => {
    if (!editingAlarm || !generatedPrintableQrToken) return;
    stopSetupCamera();
    setEditingAlarm({
      ...editingAlarm,
      dismissMethod: 'qr',
      challengesEnabled: true,
      enableQrChallenge: true,
      registeredQrPayload: generatedPrintableQrToken,
      qrSetupCompleted: true,
    });
    setQrSetupMode('idle');
    setEditorError('');
    setQrSetupStatus({
      tone: 'success',
      message: 'Generated QR linked to this alarm. Download/print it and verify with Retest QR.',
    });
  };

  const handleDownloadQrPng = async (dataUrl: string, fileName: string) => {
    if (!dataUrl) {
      setQrSetupStatus({
        tone: 'error',
        message: 'QR image is not ready yet. Please generate it again.',
      });
      return;
    }
    try {
      const blob = dataUrlToPngBlob(dataUrl);
      const res = await saveOrShareBlob(blob, fileName, {
        title: 'LEARVEXA Alarm QR Code',
        text: 'Print or save this QR code to dismiss your Smart Alarm.',
        share: true,
      });
      setQrSetupStatus({
        tone: 'success',
        message: res.nativePath
          ? `QR saved to ${res.nativePath}.`
          : 'QR PNG downloaded.',
      });
    } catch {
      setQrSetupStatus({
        tone: 'error',
        message: 'Could not save QR PNG on this device. Please try again.',
      });
    }
  };

  const startSetupQrCamera = async (purpose: 'register_scan' | 'retest_scan') => {
    if (!editingAlarm) return;
    if (!supportsCameraQr) {
      setQrSetupStatus({
        tone: 'error',
        message: 'Camera capture is unavailable in this browser. Upload a QR image instead.',
      });
      return;
    }
    stopSetupCamera();
    const camGen = setupCamGenRef.current;
    setQrSetupMode(purpose);
    setQrSetupStatus({
      tone: 'neutral',
      message:
        purpose === 'register_scan'
          ? 'Point camera at the QR code you want to link to this alarm...'
          : 'Point camera at your registered QR code to retest...',
    });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      if (setupCamGenRef.current !== camGen) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      setCameraPermissionState('granted');
      setupStreamRef.current = stream;
      setupScanActiveRef.current = true;
      setSetupCameraActive(true);

      setTimeout(() => {
        if (setupCamGenRef.current !== camGen) return;
        if (setupVideoRef.current) {
          setupVideoRef.current.srcObject = stream;
          setupVideoRef.current.play().catch(() => {});
        }
      }, 60);

      const canvas = document.createElement('canvas');
      const scanFrame = () => {
        if (!setupScanActiveRef.current) return;
        const vid = setupVideoRef.current;
        if (vid && vid.readyState === vid.HAVE_ENOUGH_DATA) {
          canvas.width = vid.videoWidth;
          canvas.height = vid.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height);
            if (decoded && decoded.data.trim()) {
              const scannedValue = decoded.data.trim();
              if (purpose === 'register_scan') {
                stopSetupCamera();
                setEditingAlarm((prev) =>
                  prev
                    ? {
                        ...prev,
                        dismissMethod: 'qr',
                        challengesEnabled: true,
                        enableQrChallenge: true,
                        registeredQrPayload: scannedValue,
                        qrSetupCompleted: true,
                      }
                    : prev
                );
                setQrSetupMode('idle');
                setEditorError('');
                setQrSetupStatus({
                  tone: 'success',
                  message: 'Existing QR code scanned and linked safely to this alarm.',
                });
                return;
              } else {
                const matched = verifyScannedQrPayload(
                  scannedValue,
                  editingAlarm.registeredQrPayload
                );
                if (matched) {
                  stopSetupCamera();
                  setQrSetupMode('idle');
                  setQrSetupStatus({
                    tone: 'success',
                    message: 'Retest Passed! Scanned QR matches this alarm.',
                  });
                  return;
                } else {
                  setQrSetupStatus({
                    tone: 'error',
                    message: 'Retest mismatch: Wrong QR code detected. Keep scanning the registered QR.',
                  });
                }
              }
            }
          }
        }
        setupRafIdRef.current = requestAnimationFrame(scanFrame);
      };
      setupRafIdRef.current = requestAnimationFrame(scanFrame);
    } catch {
      if (setupCamGenRef.current !== camGen) return;
      setCameraPermissionState('denied');
      stopSetupCamera();
      setQrSetupStatus({
        tone: 'error',
        message:
          'Camera permission denied or blocked. Allow camera access or use QR image upload below.',
      });
    }
  };

  const handleSetupQrImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    purpose: 'register_scan' | 'retest_scan'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingAlarm) return;
    stopSetupCamera();
    setQrSetupOpen(true);
    setQrSetupStatus({
      tone: 'neutral',
      message: 'Reading QR code from captured photo...',
    });

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scannedValue = decodeQrFromImageElement(img);
        if (!scannedValue) {
          setQrSetupStatus({
            tone: 'error',
            message: 'No readable QR code found. Hold steady, keep QR well-lit and try again.',
          });
          return;
        }
        if (purpose === 'register_scan') {
          setEditingAlarm((prev) =>
            prev
              ? {
                  ...prev,
                  dismissMethod: 'qr',
                  challengesEnabled: true,
                  enableQrChallenge: true,
                  registeredQrPayload: scannedValue,
                  qrSetupCompleted: true,
                }
              : prev
          );
          setQrSetupMode('idle');
          setEditorError('');
          setQrSetupStatus({
            tone: 'success',
            message: 'QR code scanned and linked safely to this alarm.',
          });
        } else {
          const matched = verifyScannedQrPayload(
            scannedValue,
            editingAlarm.registeredQrPayload
          );
          if (matched) {
            setQrSetupMode('idle');
            setQrSetupStatus({
              tone: 'success',
              message: 'Retest Passed! Scanned QR matches this alarm.',
            });
          } else {
            setQrSetupStatus({
              tone: 'error',
              message: 'Retest Failed: Scanned QR does not match this alarm.',
            });
          }
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setQrSetupStatus({
        tone: 'error',
        message: 'Could not read the selected photo. Please try again.',
      });
    };
    img.src = objectUrl;
  };

  // ============================================================================
  // RINGING FLOW + QR DISMISS VERIFICATION (KEEP SOUND & VIBRATION ACTIVE!)
  // ============================================================================
  const handleSnoozeClick = (alarm: AlarmConfiguration, minutes: SnoozeMinutesOption) => {
    if (actionHandledForRingRef.current) return;
    actionHandledForRingRef.current = true;
    alarmAudioEngine.stopAll();
    stopFlashlight();
    stopRingCamera();
    if (isPreviewRing) {
      setDismissSuccessBanner(`Preview snoozed (${minutes}m — not scheduled).`);
    }
    onSnoozeAlarm(alarm, minutes);
  };

  const finishAlarmFlow = (outcome: AlarmHistory['outcome']) => {
    if (!ringingAlarm || actionHandledForRingRef.current) return;
    actionHandledForRingRef.current = true;
    const active = ringingAlarm;
    const isQrAlarm = resolveAlarmDismissMethod(active) === 'qr';
    alarmAudioEngine.stopAll();
    stopFlashlight();
    stopRingCamera();
    if (isPreviewRing) {
      setDismissSuccessBanner(`Preview finished for "${active.label}".`);
    } else if (outcome === 'completed') {
      const checkMin = active.wakeUpCheckMinutes ?? 0;
      setDismissSuccessBanner(
        checkMin > 0
          ? `"${active.label}" dismissed — Wake-Up Check in ${checkMin}m.`
          : `"${active.label}" dismissed.`
      );
      if (active.focusOnDismissMinutes && active.focusOnDismissMinutes > 0) {
        setLastDismissedFocusOffer({
          label: active.label,
          minutes: active.focusOnDismissMinutes,
        });
      }
    } else if (outcome === 'emergency_dismissed') {
      setDismissSuccessBanner(`"${active.label}" stopped.`);
    }
    onDismissAlarm(
      {
        alarmId: active.id,
        alarmLabel: active.label,
        triggeredAt: triggeredAtIso || new Date().toISOString(),
        dismissedAt: new Date().toISOString(),
        triggeredDate: getTodayDateStr(),
        mathScore: active.enableMathChallenge ? '3/3' : 'None',
        memoryLevelReached: active.enableMemoryChallenge ? memoryRound : 0,
        qrVerified: isQrAlarm && outcome === 'completed',
        outcome,
      },
      active
    );
  };

  const advanceAfterStep = (completed: 'start' | 'math' | 'memory' | 'typing' | 'shake' | 'step') => {
    if (!ringingAlarm) return;
    const order = getEnabledChallengeOrder(ringingAlarm);
    const startIdx = completed === 'start' ? 0 : order.indexOf(completed) + 1;
    const nextStep = order[startIdx];
    if (!nextStep) {
      finishAlarmFlow('completed');
      return;
    }
    if (nextStep === 'memory') {
      startMemoryRound(1, ringingAlarm.difficulty);
    }
    if (nextStep === 'typing') {
      const pool = TYPING_MISSION_PHRASES[ringingAlarm.difficulty] || TYPING_MISSION_PHRASES.Medium;
      setTypingPhrase((prev) => prev || pool[Math.floor(Math.random() * pool.length)]);
      setTypingInput('');
      setTypingError('');
    }
    if (nextStep === 'shake') {
      setShakeCount(0);
      shakeCompletedRef.current = false;
    }
    if (nextStep === 'step') {
      setStepCount(0);
      setStepSensorMissing(false);
      stepCompletedRef.current = false;
    }
    if (nextStep === 'qr') {
      stopFlashlight();
      setQrStatusTone('neutral');
      setQrStatusMsg('Scan your registered QR code to silence the alarm.');
    }
    setFlowStep(nextStep);
  };

  const advanceFromStop = () => {
    advanceAfterStep('start');
  };

  // Real phone accelerometer shake listener during Shake Mission (with sensitivity tuning)
  useEffect(() => {
    if (!ringingAlarm || flowStep !== 'shake') return;
    const target = ringingAlarm.shakeTargetCount ?? 20;
    const sens: AlarmShakeSensitivity = ringingAlarm.shakeSensitivity ?? 'medium';
    const threshold = sens === 'low' ? 24 : sens === 'high' ? 14 : 19;
    const onMotion = (e: DeviceMotionEvent) => {
      if (shakeCompletedRef.current) return;
      const acc = e.accelerationIncludingGravity || e.acceleration;
      if (!acc) return;
      const mag = Math.sqrt(
        (acc.x ?? 0) ** 2 + (acc.y ?? 0) ** 2 + (acc.z ?? 0) ** 2
      );
      if (mag > threshold) {
        const nowTs = Date.now();
        if (nowTs - lastShakeAtRef.current > 240) {
          lastShakeAtRef.current = nowTs;
          setShakeCount((prev) => {
            const next = Math.min(prev + 1, target);
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              try {
                navigator.vibrate(40);
              } catch {
                // ignore
              }
            }
            return next;
          });
        }
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [ringingAlarm, flowStep]);

  // Real phone accelerometer step-peak detection during Step Count Mission
  useEffect(() => {
    if (!ringingAlarm || flowStep !== 'step') return;
    const target = ringingAlarm.stepTargetCount ?? 20;
    let receivedEvent = false;
    let prevMag = 9.8;
    const onMotion = (e: DeviceMotionEvent) => {
      if (stepCompletedRef.current) return;
      const acc = e.accelerationIncludingGravity || e.acceleration;
      if (!acc) return;
      receivedEvent = true;
      setStepSensorMissing(false);
      const mag = Math.sqrt(
        (acc.x ?? 0) ** 2 + (acc.y ?? 0) ** 2 + (acc.z ?? 0) ** 2
      );
      const delta = Math.abs(mag - prevMag);
      prevMag = prevMag * 0.7 + mag * 0.3;
      if (delta > 2.2 && mag > 10.6) {
        const nowTs = Date.now();
        if (nowTs - lastStepAtRef.current > 320) {
          lastStepAtRef.current = nowTs;
          setStepCount((prev) => {
            const next = Math.min(prev + 1, target);
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              try {
                navigator.vibrate(25);
              } catch {
                // ignore
              }
            }
            return next;
          });
        }
      }
    };
    window.addEventListener('devicemotion', onMotion);
    const missingTimer = window.setTimeout(() => {
      if (!receivedEvent) setStepSensorMissing(true);
    }, 1800);
    return () => {
      window.removeEventListener('devicemotion', onMotion);
      window.clearTimeout(missingTimer);
    };
  }, [ringingAlarm, flowStep]);

  // Advance Shake mission exactly once when target count is reached
  useEffect(() => {
    if (!ringingAlarm || flowStep !== 'shake' || shakeCompletedRef.current) return;
    const target = ringingAlarm.shakeTargetCount ?? 20;
    if (shakeCount >= target) {
      shakeCompletedRef.current = true;
      const t = window.setTimeout(() => advanceAfterStep('shake'), 120);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shakeCount, flowStep, ringingAlarm]);

  // Advance Step mission exactly once when target count is reached
  useEffect(() => {
    if (!ringingAlarm || flowStep !== 'step' || stepCompletedRef.current) return;
    const target = ringingAlarm.stepTargetCount ?? 20;
    if (stepCount >= target) {
      stepCompletedRef.current = true;
      const t = window.setTimeout(() => advanceAfterStep('step'), 120);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepCount, flowStep, ringingAlarm]);

  const handleManualShakeTap = () => {
    if (!ringingAlarm || shakeCompletedRef.current) return;
    const target = ringingAlarm.shakeTargetCount ?? 20;
    setShakeCount((prev) => Math.min(prev + 1, target));
  };

  const handleManualStepTap = () => {
    if (!ringingAlarm || stepCompletedRef.current) return;
    const target = ringingAlarm.stepTargetCount ?? 20;
    setStepCount((prev) => Math.min(prev + 1, target));
  };

  const handleSubmitTyping = (e: React.FormEvent) => {
    e.preventDefault();
    const expected = typingPhrase.trim().toLowerCase().replace(/\s+/g, ' ');
    const actual = typingInput.trim().toLowerCase().replace(/\s+/g, ' ');
    if (actual === expected && expected.length > 0) {
      setTypingError('');
      advanceAfterStep('typing');
    } else {
      setTypingError('Type the exact phrase shown above.');
    }
  };

  const startMemoryRound = (
    round: number,
    difficulty: ChallengeDifficulty,
    errorMsg?: string
  ) => {
    if (memoryHideTimerRef.current !== null) {
      clearTimeout(memoryHideTimerRef.current);
      memoryHideTimerRef.current = null;
    }
    const baseLen = difficulty === 'Easy' ? 4 : difficulty === 'Medium' ? 5 : 6;
    const len = baseLen + (round - 1);
    const seq =
      ringingAlarm?.memoryMode === 'symbols'
        ? generateSymbolSequence(len)
        : generateMemorySequence(len);
    setMemorySeq(seq);
    setMemoryVisible(true);
    setMemoryInput('');
    setMemoryError(errorMsg ?? '');
    memoryHideTimerRef.current = window.setTimeout(() => {
      setMemoryVisible(false);
      memoryHideTimerRef.current = null;
    }, 2800);
  };

  const handleSubmitMath = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ringingAlarm) return;
    const current = mathQuestions[mathIdx];
    if (!current) return;

    const rawMath = mathInput.trim();
    const parsedMath = rawMath === '' ? NaN : Number(rawMath);
    if (Number.isFinite(parsedMath) && parsedMath === current.answer) {
      setMathError('');
      setMathInput('');
      if (mathIdx + 1 < mathQuestions.length) {
        setMathIdx(mathIdx + 1);
      } else {
        advanceAfterStep('math');
      }
    } else {
      setMathError('Incorrect answer. Try again.');
    }
  };

  const handleSubmitMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ringingAlarm) return;

    if (memoryInput.trim() === memorySeq) {
      setMemoryError('');
      if (memoryRound < 2) {
        setMemoryRound(2);
        startMemoryRound(2, ringingAlarm.difficulty);
      } else {
        advanceAfterStep('memory');
      }
    } else {
      startMemoryRound(
        memoryRound,
        ringingAlarm.difficulty,
        'Sequence mismatch. Watch carefully and try again.'
      );
    }
  };

  const startQrCamera = async () => {
    if (!supportsCameraQr) {
      setCameraPermissionDenied(true);
      setQrStatusTone('error');
      setQrStatusMsg(
        'Camera capture is not supported in this browser. Upload your saved QR image below to verify and dismiss.'
      );
      return;
    }

    stopRingCamera();
    const camGen = ringCamGenRef.current;
    setCameraPermissionDenied(false);
    setQrStatusTone('neutral');
    setQrStatusMsg('Requesting camera access... Alarm keeps ringing until valid QR match.');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      if (ringCamGenRef.current !== camGen) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      setCameraPermissionState('granted');
      ringStreamRef.current = stream;
      ringScanActiveRef.current = true;
      setCameraActive(true);
      setQrStatusTone('neutral');
      setQrStatusMsg('Point camera at the QR code linked to this alarm...');

      setTimeout(() => {
        if (ringCamGenRef.current !== camGen) return;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);

      const canvas = document.createElement('canvas');
      const scanLoop = () => {
        if (!ringScanActiveRef.current) return;
        const vid = videoRef.current;
        if (vid && vid.readyState === vid.HAVE_ENOUGH_DATA) {
          canvas.width = vid.videoWidth;
          canvas.height = vid.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height);
            if (code && ringingAlarm) {
              if (verifyScannedQrPayload(code.data, ringingAlarm.registeredQrPayload)) {
                finishAlarmFlow('completed');
                return;
              } else if (Date.now() - lastWrongScanToastRef.current > 1200) {
                lastWrongScanToastRef.current = Date.now();
                setQrStatusTone('error');
                setQrStatusMsg(
                  'Wrong QR code scanned — alarm continues ringing. Scan the exact QR registered for this alarm.'
                );
              }
            }
          }
        }
        ringRafIdRef.current = requestAnimationFrame(scanLoop);
      };
      ringRafIdRef.current = requestAnimationFrame(scanLoop);
    } catch {
      if (ringCamGenRef.current !== camGen) return;
      setCameraPermissionState('denied');
      setCameraPermissionDenied(true);
      stopRingCamera();
      setQrStatusTone('error');
      setQrStatusMsg(
        'Camera permission denied or unavailable. Tap "Retry Camera Permission" or upload your saved QR image below.'
      );
    }
  };

  const handleQrFileVerify = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !ringingAlarm) return;
    stopRingCamera();
    setQrStatusTone('neutral');
    setQrStatusMsg('Checking QR code from photo...');

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scannedValue = decodeQrFromImageElement(img);
        if (
          scannedValue &&
          verifyScannedQrPayload(scannedValue, ringingAlarm.registeredQrPayload)
        ) {
          finishAlarmFlow('completed');
        } else {
          setQrStatusTone('error');
          setQrStatusMsg(
            scannedValue
              ? 'Wrong QR code scanned — alarm continues ringing. Scan the exact QR linked to this alarm.'
              : 'No valid QR code detected in this photo. Move closer in good light and try again.'
          );
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setQrStatusTone('error');
      setQrStatusMsg('Could not read camera photo. Please try again.');
    };
    img.src = objectUrl;
  };

  const forceCloseEditor = () => {
    alarmAudioEngine.stopAll();
    stopSetupCamera();
    setPreviewingSoundId(null);
    setShowDiscardConfirm(false);
    setDuplicateWarning(null);
    setEditingAlarm(null);
  };

  const requestCloseEditor = () => {
    if (!editingAlarm) return;
    const isDirty = JSON.stringify(editingAlarm) !== editorSnapshotRef.current;
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      forceCloseEditor();
    }
  };
  requestCloseEditorRef.current = requestCloseEditor;

  const handleNewAlarm = (presetCustomDate?: string) => {
    stopSetupCamera();
    setCustomUploadStatus('');
    setEditorError('');
    setQrSetupStatus(null);
    setQrSetupMode('idle');
    setQrSetupOpen(false);
    setShowMissionsSection(false);
    setShowRingtoneSection(false);
    setShowAlertSection(false);
    setShowDiscardConfirm(false);
    setDuplicateWarning(null);
    const defaults = { ...DEFAULT_ALARM_PRO_SETTINGS, ...(db.alarmProSettings || {}) };
    const nextDraft: AlarmConfiguration = {
      id: `alm_${Date.now()}`,
      label: getAlarmCategoryLabel(defaults.defaultCategory),
      time: '06:00',
      enabled: true,
      repeatDays: presetCustomDate ? [] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      customDate: presetCustomDate || undefined,
      category: defaults.defaultCategory,
      notes: '',
      dismissMethod: 'normal',
      challengesEnabled: false,
      enableMathChallenge: false,
      enableMemoryChallenge: false,
      enableTypingChallenge: false,
      enableShakeChallenge: false,
      enableStepChallenge: false,
      enableQrChallenge: false,
      difficulty: defaults.defaultDifficulty,
      memoryMode: defaults.defaultMemoryMode,
      shakeTargetCount: defaults.defaultShakeTargetCount,
      shakeSensitivity: defaults.defaultShakeSensitivity,
      stepTargetCount: defaults.defaultStepTargetCount,
      soundId: defaults.defaultSoundId,
      vibration: true,
      vibrationMode: defaults.defaultVibrationMode,
      alertMode: 'sound_vibration',
      volumePercent: defaults.defaultVolumePercent,
      highVolumeBoost: true,
      gradualVolume: true,
      gradualAfterSnooze: defaults.defaultGradualAfterSnooze,
      flashlightEnabled: defaults.defaultFlashlightEnabled,
      snoozeEnabled: true,
      snoozeMinutes: defaults.defaultSnoozeMinutes,
      maxSnoozeCount: defaults.defaultMaxSnoozeCount,
      ringUntilAction: true,
      backupAlarmEnabled: true,
      backupDelayMinutes: 5,
      registeredQrPayload: '',
      qrSetupCompleted: false,
    };
    editorSnapshotRef.current = JSON.stringify(nextDraft);
    setIsNewAlarmDraft(true);
    setEditingAlarm(nextDraft);
    setGeneratedPrintableQrToken('');
    setAlarmViewTab('alarms');
  };

  const handleSelectEditAlarm = (alarm: AlarmConfiguration) => {
    stopSetupCamera();
    setCustomUploadStatus('');
    setEditorError('');
    setQrSetupStatus(null);
    setQrSetupMode('idle');
    setGeneratedPrintableQrToken('');
    const method = resolveAlarmDismissMethod(alarm);
    setQrSetupOpen(method === 'qr');
    setShowRingtoneSection(false);
    const alarmToneInfo = getRingtoneInfo(alarm.soundId, alarm.customRingtoneName);
    setRingtoneCategory(alarmToneInfo.category);
    setShowAlertSection(false);
    setShowDiscardConfirm(false);
    setDuplicateWarning(null);
    const nextDraft: AlarmConfiguration = {
      ...alarm,
      dismissMethod: method,
      vibrationMode: alarm.vibrationMode ?? 'strong',
      alertMode: alarm.alertMode ?? 'sound_vibration',
      memoryMode: alarm.memoryMode ?? 'numbers',
      shakeSensitivity: alarm.shakeSensitivity ?? 'medium',
      stepTargetCount: alarm.stepTargetCount ?? 20,
      registeredQrPayload: alarm.registeredQrPayload || '',
      qrSetupCompleted:
        alarm.qrSetupCompleted ??
        Boolean(alarm.registeredQrPayload && alarm.registeredQrPayload.trim().length > 0),
    };
    setShowMissionsSection(hasAnyAlarmMission(nextDraft));
    editorSnapshotRef.current = JSON.stringify(nextDraft);
    setIsNewAlarmDraft(false);
    setEditingAlarm(nextDraft);
    setAlarmViewTab('alarms');
  };

  const handleSaveEditorAlarm = async (allowDuplicate = false) => {
    if (!editingAlarm || savingAlarmRef.current) return;
    if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test((editingAlarm.time || '').trim())) {
      setEditorError('Please enter a valid alarm time (HH:MM).');
      return;
    }
    if (editingAlarm.customDate) {
      const customMs = parseCustomDateTriggerMs(editingAlarm.customDate, editingAlarm.time);
      if (customMs === null) {
        setEditorError('Please select a valid custom date.');
        return;
      }
      if (editingAlarm.enabled && customMs <= Date.now() + 1000) {
        setEditorError('Selected custom date & time is in the past. Choose a future time or clear Custom Date.');
        return;
      }
    }
    if (!allowDuplicate) {
      const sortedDraftDays = [...editingAlarm.repeatDays].sort().join(',');
      const dup = db.alarms.find((a) => {
        if (a.id === editingAlarm.id) return false;
        if (a.time !== editingAlarm.time) return false;
        if ((a.customDate || '') !== (editingAlarm.customDate || '')) return false;
        return [...a.repeatDays].sort().join(',') === sortedDraftDays;
      });
      if (dup) {
        setDuplicateWarning(
          `An alarm "${dup.label}" already exists for ${dup.time} with the same schedule. Save duplicate anyway?`
        );
        return;
      }
    }
    setDuplicateWarning(null);
    const isQr = editingAlarm.dismissMethod === 'qr';
    if (isQr && (!editingAlarm.registeredQrPayload.trim() || !editingAlarm.qrSetupCompleted)) {
      setShowMissionsSection(true);
      setQrSetupOpen(true);
      setEditorError(
        'QR Scan Required: Click "Scan & Set My QR Code" to scan your QR code (or link a QR image) before saving.'
      );
      return;
    }
    savingAlarmRef.current = true;
    try {

    let nextSoundId = editingAlarm.soundId;
    let nextNativePath = editingAlarm.customRingtoneNativePath;
    let warningNote = '';

    if (editingAlarm.soundId === 'custom_audio' && editingAlarm.alertMode !== 'vibration_only') {
      const check = await alarmAudioEngine.validateCustomRingtone(editingAlarm.customRingtoneId);
      if (!check.ok) {
        nextSoundId = 'learvexa_bass_wake';
        nextNativePath = undefined;
        warningNote = `${check.reason || 'Custom ringtone missing.'} Switched safely to Wake Pulse Pro fallback.`;
      } else if (editingAlarm.customRingtoneId) {
        const nativeOk = nextNativePath
          ? await validateNativeCustomRingtone(nextNativePath)
          : false;
        if (!nativeOk) {
          try {
            const stored = await getCustomRingtoneBlob(editingAlarm.customRingtoneId);
            if (stored?.data) {
              const synced = await persistCustomRingtoneToNative(
                stored.id,
                stored.mimeType,
                stored.data,
                stored.name
              );
              nextNativePath = synced || undefined;
            }
          } catch {
            // Keep JS fallback warning if native file sync fails
          }
        }
      }
    }

    const normalized: AlarmConfiguration = {
      ...editingAlarm,
      soundId: nextSoundId,
      customRingtoneId: nextSoundId === 'custom_audio' ? editingAlarm.customRingtoneId : undefined,
      customRingtoneName:
        nextSoundId === 'custom_audio' ? editingAlarm.customRingtoneName : undefined,
      customRingtoneNativePath: nextSoundId === 'custom_audio' ? nextNativePath : undefined,
      label: editingAlarm.label.trim() || 'Smart Alarm',
      notes: editingAlarm.notes?.trim() || undefined,
      enableQrChallenge: isQr,
      challengesEnabled:
        isQr ||
        editingAlarm.enableMathChallenge ||
        editingAlarm.enableMemoryChallenge ||
        Boolean(editingAlarm.enableTypingChallenge) ||
        Boolean(editingAlarm.enableShakeChallenge) ||
        Boolean(editingAlarm.enableStepChallenge),
      vibration:
        editingAlarm.alertMode === 'vibration_only' ? true : editingAlarm.vibration,
    };

    if (previewTimerRef.current !== null) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    alarmAudioEngine.stopAll();
    stopSetupCamera();
    setPreviewingSoundId(null);
    setPreviewingCustomId(null);
    if (warningNote) {
      setCustomUploadStatus(warningNote);
      setLastDismissedFocusOffer(null);
      setDismissSuccessBanner(warningNote);
    } else if (
      normalized.soundId === 'custom_audio' &&
      normalized.alertMode !== 'vibration_only' &&
      isNativeCapacitor() &&
      !normalized.customRingtoneNativePath
    ) {
      setLastDismissedFocusOffer(null);
      setDismissSuccessBanner(
        `Alarm saved, but custom tone "${normalized.customRingtoneName || 'audio'}" could not sync for lock-screen playback.`
      );
    }
    onSaveAlarm(normalized);
    setShowDiscardConfirm(false);
    setDuplicateWarning(null);
    setEditingAlarm(null);
    } finally {
      savingAlarmRef.current = false;
    }
  };

  const handleRequestNotifications = async () => {
    if (isNativeCapacitor()) {
      const res = await requestNativeNotificationPermission();
      setNotifPermission(res);
      return;
    }
    if (typeof Notification === 'undefined') {
      setNotifPermission('unsupported');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      setNotifPermission(res);
    } catch {
      setNotifPermission('denied');
    }
  };

  const handleRequestCameraPermissionCheck = async () => {
    if (!supportsCameraQr) {
      setCameraPermissionState('unsupported');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      stream.getTracks().forEach((t) => t.stop());
      setCameraPermissionState('granted');
    } catch {
      setCameraPermissionState('denied');
    }
  };

  const visibleHistory = db.preferences.showSampleBaseline
    ? db.alarmHistory
    : db.alarmHistory.filter((h) => !h.isSampleData);

  const nextOccurrence = useMemo(
    () => getNextAlarmOccurrence(db.alarms, now),
    [db.alarms, now]
  );

  const wakeStreakStats = useMemo(() => {
    const toLocalDateKey = (date: Date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
        date.getDate()
      ).padStart(2, '0')}`;

    const realRecords = db.alarmHistory.filter(
      (h) => !h.isSampleData && h.alarmId !== 'nap_timer'
    );

    const byDate = new Map<
      string,
      { completed: number; missed: number; snoozed: number; emergency: number }
    >();

    for (const h of realRecords) {
      let key = h.triggeredDate;
      if (!key) {
        const parsed = new Date(h.triggeredAt);
        if (Number.isNaN(parsed.getTime())) continue;
        key = toLocalDateKey(parsed);
      }
      const bucket = byDate.get(key) || {
        completed: 0,
        missed: 0,
        snoozed: 0,
        emergency: 0,
      };
      if (h.outcome === 'completed') bucket.completed += 1;
      else if (h.outcome === 'missed') bucket.missed += 1;
      else if (h.outcome === 'snoozed') bucket.snoozed += 1;
      else bucket.emergency += 1;
      byDate.set(key, bucket);
    }

    const getDayStatus = (
      key: string
    ): 'completed' | 'snoozed' | 'missed' | 'none' => {
      const b = byDate.get(key);
      if (!b) return 'none';
      if (b.missed > 0 && b.completed === 0) return 'missed';
      if (b.completed > 0 && b.missed === 0) return 'completed';
      if (b.completed > 0 && b.missed > 0) return 'snoozed';
      return 'snoozed';
    };

    const isCleanWakeDay = (key: string): boolean => {
      const b = byDate.get(key);
      return Boolean(b && b.completed > 0 && b.missed === 0);
    };

    const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const last7Days: Array<{
      key: string;
      label: string;
      status: 'completed' | 'snoozed' | 'missed' | 'none';
      isToday: boolean;
    }> = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = toLocalDateKey(d);
      last7Days.push({
        key,
        label: weekdayLabels[d.getDay()],
        status: getDayStatus(key),
        isToday: offset === 0,
      });
    }

    const active7 = last7Days.filter((d) => d.status !== 'none');
    const clean7 = last7Days.filter((d) => d.status === 'completed');
    const onTimeRatePct =
      active7.length > 0 ? Math.round((clean7.length / active7.length) * 100) : null;

    // Current consecutive clean wake-up streak (ending today if completed/missed, else yesterday so a pending snooze doesn't break it early)
    const todayKey = toLocalDateKey(now);
    const todayBucket = byDate.get(todayKey);
    const startOffset =
      todayBucket && (todayBucket.completed > 0 || todayBucket.missed > 0) ? 0 : 1;
    let currentStreak = 0;
    for (let offset = startOffset; offset < 365; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = toLocalDateKey(d);
      if (isCleanWakeDay(key)) {
        currentStreak += 1;
      } else {
        break;
      }
    }

    // Best streak across all real logged dates
    const cleanDatesSorted = Array.from(byDate.keys())
      .filter((k) => isCleanWakeDay(k))
      .sort();
    let bestStreak = 0;
    let running = 0;
    let prevMs: number | null = null;
    for (const key of cleanDatesSorted) {
      const [yy, mm, dd] = key.split('-').map(Number);
      const ms = new Date(yy, (mm || 1) - 1, dd || 1).getTime();
      if (prevMs !== null && Math.round((ms - prevMs) / 86_400_000) === 1) {
        running += 1;
      } else {
        running = 1;
      }
      if (running > bestStreak) bestStreak = running;
      prevMs = ms;
    }

    return {
      hasAnyHistory: byDate.size > 0,
      currentStreak,
      bestStreak,
      onTimeRatePct,
      last7Days,
      totalCompletedDays: cleanDatesSorted.length,
    };
  }, [db.alarmHistory, now]);

  const filteredCatalog = useMemo(() => {
    if (ringtoneCategory === 'custom') return [];
    return ALARM_RINGTONE_CATALOG.filter((t) => t.category === ringtoneCategory);
  }, [ringtoneCategory]);

  // ============================================================================
  // FULL-SCREEN ALARM PRO RINGING INTERFACE
  // ============================================================================
  if (ringingAlarm) {
    const toneInfo = getRingtoneInfo(
      ringingAlarm.soundId,
      ringingAlarm.customRingtoneName
    );
    const liveClockStr = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const snoozeDuration = ringingAlarm.snoozeMinutes ?? 5;
    const snoozeAllowed = ringingAlarm.snoozeEnabled !== false;
    const isQrRequired = resolveAlarmDismissMethod(ringingAlarm) === 'qr';
    const vibMode: AlarmVibrationMode = ringingAlarm.vibrationMode ?? 'strong';
    const alertMode: AlarmAlertMode = ringingAlarm.alertMode ?? 'sound_vibration';

    const ringingScreen = (
      <div className="alarm-ring-surface alarm-backdrop-enter fixed inset-0 z-[120] text-[#F4F8F7] flex flex-col justify-between px-5 sm:px-10 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] overflow-y-auto">
        {/* Fixed, non-editable default brand header */}
        <div className="flex items-center justify-center gap-2 shrink-0 select-none">
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full bg-[#00D68F]"
          />
          <span className="text-[13px] font-bold tracking-[0.24em] text-[#DCEAE7] uppercase">
            LEARVEXA
          </span>
        </div>

        {/* Center Live Clock & Controls / Challenge */}
        <div className="my-auto py-6 max-w-md mx-auto w-full space-y-6">
          {flowStep === 'ringing' && (
            <div
              key="step-ringing"
              className="alarm-card-enter relative text-center space-y-8"
            >
              <div className="space-y-3">
                <div className="text-[64px] sm:text-[84px] leading-none font-light font-mono tabular-nums tracking-tight text-[#F4F8F7]">
                  {liveClockStr.slice(0, 5)}
                </div>
                <p className="text-[15px] font-normal text-[#9CB3B0] tracking-wide">
                  {now.toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                  })}
                </p>
                <h2 className="pt-2 text-2xl font-medium text-[#ECF5F3] leading-snug line-clamp-2">
                  {ringingAlarm.label}
                </h2>
                {ringingAlarm.notes?.trim() && (
                  <p className="text-sm font-normal text-[#9FB8B4] leading-relaxed max-w-sm mx-auto line-clamp-2">
                    {ringingAlarm.notes.trim()}
                  </p>
                )}
              </div>

              {isQrRequired && (
                <div className="rounded-xl bg-white/[0.06] border border-[#00D68F]/35 px-4 py-2.5 text-xs text-[#7DD9BC] font-medium inline-flex items-center justify-center gap-2">
                  <QrCode className="w-4 h-4 shrink-0" />
                  QR Scan Required ({maskQrTokenForDisplay(ringingAlarm.registeredQrPayload)})
                </div>
              )}

              {ringtoneFallbackWarning && alertMode !== 'vibration_only' && (
                <div className="w-full rounded-xl bg-amber-500/12 border border-amber-500/30 px-3.5 py-2 text-xs text-amber-300 text-center">
                  {ringtoneFallbackWarning}
                </div>
              )}

              {autoplayBlocked && alertMode !== 'vibration_only' && (
                <button
                  type="button"
                  onClick={() => {
                    alarmAudioEngine
                      .startPlayback({
                        soundId: ringingAlarm.soundId,
                        volumePercent: ringingAlarm.volumePercent ?? 90,
                        highVolumeBoost: ringingAlarm.highVolumeBoost ?? true,
                        gradualVolume:
                          Boolean(ringingAlarm.gradualVolume) ||
                          ((snoozeUsedByAlarmId[ringingAlarm.id] ?? 0) > 0 &&
                            ringingAlarm.gradualAfterSnooze !== false),
                        vibration: ringingAlarm.vibration,
                        vibrationMode: vibMode,
                        alertMode,
                        customRingtoneId: ringingAlarm.customRingtoneId,
                        loop: ringingAlarm.ringUntilAction !== false,
                        onCustomFallback: (reason) => setRingtoneFallbackWarning(reason),
                      })
                      .then((res) => {
                        setAutoplayBlocked(res.blockedByAutoplay);
                        if (res.customFallbackUsed && res.customFallbackReason) {
                          setRingtoneFallbackWarning(res.customFallbackReason);
                        }
                      });
                  }}
                  className="w-full min-h-[44px] rounded-full bg-amber-500/15 border border-amber-400/40 text-xs font-semibold text-amber-300 inline-flex items-center justify-center gap-2"
                >
                  <Volume2 className="w-4 h-4" />
                  Tap to Enable Alarm Sound
                </button>
              )}

              <div className="space-y-4 pt-4">
                <button
                  type="button"
                  onClick={advanceFromStop}
                  className="alarm-cta-pulse w-full min-h-[58px] rounded-full bg-[#00D68F] text-[#051510] text-base font-bold tracking-wide hover:bg-[#00C07F] active:scale-[0.985] transition-transform inline-flex items-center justify-center gap-2.5 px-6"
                >
                  {isQrRequired && !ringingAlarm.enableMathChallenge && !ringingAlarm.enableMemoryChallenge && !ringingAlarm.enableTypingChallenge && !ringingAlarm.enableShakeChallenge && !ringingAlarm.enableStepChallenge && (
                    <QrCode className="w-5 h-5" />
                  )}
                  {hasAnyAlarmMission(ringingAlarm)
                    ? 'Start Wake-Up Mission'
                    : 'Dismiss Alarm'}
                </button>

                {snoozeAllowed && (() => {
                  const maxCap = ringingAlarm.maxSnoozeCount ?? 0;
                  const used = snoozeUsedByAlarmId[ringingAlarm.id] ?? 0;
                  const exhausted = maxCap > 0 && used >= maxCap;
                  if (exhausted) {
                    return (
                      <p className="text-xs font-medium text-amber-300">
                        Snooze limit reached ({used}/{maxCap})
                      </p>
                    );
                  }
                  const ringSnoozeOpts = Array.from(
                    new Set([snoozeDuration, ...SNOOZE_OPTIONS])
                  )
                    .sort((a, b) => a - b)
                    .slice(0, 3);
                  return (
                    <div className="space-y-2">
                      <div className={`grid gap-2.5 ${ringSnoozeOpts.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                        {ringSnoozeOpts.map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => handleSnoozeClick(ringingAlarm, mins)}
                            className={`min-h-[48px] rounded-full border text-xs sm:text-sm font-medium transition-colors ${
                              mins === snoozeDuration
                                ? 'bg-white/[0.14] border-white/[0.28] text-[#F4F8F7]'
                                : 'bg-white/[0.06] border-white/[0.12] text-[#B5C8C5] hover:bg-white/[0.1]'
                            }`}
                          >
                            Snooze {mins}m
                          </button>
                        ))}
                      </div>
                      {maxCap > 0 && (
                        <p className="text-[11px] text-[#9CB3B0]">
                          Snoozes left: {maxCap - used}
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {flowStep === 'math' && mathQuestions[mathIdx] && (
            <form
              key={`step-math-${mathIdx}`}
              onSubmit={handleSubmitMath}
              className="alarm-card-enter rounded-2xl bg-[#121719] border border-white/[0.08] p-6 sm:p-8 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between text-xs text-[#929B9B]">
                <span className="inline-flex items-center gap-1.5 text-[#00D68F] font-medium">
                  <Calculator className="w-4 h-4" />
                  Math Dismissal Challenge ({ringingAlarm.difficulty})
                </span>
                <span className="font-mono tabular-nums">
                  {mathIdx + 1} / {mathQuestions.length}
                </span>
              </div>
              <div className="py-4 text-center text-4xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                {mathQuestions[mathIdx].prompt} = ?
              </div>
              <input
                type="number"
                autoFocus
                value={mathInput}
                onChange={(e) => setMathInput(e.target.value)}
                placeholder="Enter exact result"
                className="w-full min-h-[48px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-4 text-center text-lg font-mono text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
              />
              {mathError && <p className="text-xs text-red-400 text-center">{mathError}</p>}
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold"
              >
                Verify Answer
              </button>
            </form>
          )}

          {flowStep === 'memory' && (
            <form
              key={`step-memory-${memoryRound}`}
              onSubmit={handleSubmitMemory}
              className="alarm-card-enter rounded-2xl bg-[#121719] border border-white/[0.08] p-6 sm:p-8 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between text-xs text-[#929B9B]">
                <span className="inline-flex items-center gap-1.5 text-[#438BFF] font-medium">
                  <Brain className="w-4 h-4" />
                  Memory Sequence Challenge
                </span>
                <span className="font-mono tabular-nums">Round {memoryRound} / 2</span>
              </div>

              {memoryVisible ? (
                <div className="py-6 text-center space-y-2">
                  {memoryError && (
                    <p className="text-xs text-red-400 text-center pb-1">{memoryError}</p>
                  )}
                  <p className="text-xs text-[#929B9B]">Memorize this sequence before it hides:</p>
                  <div className="text-4xl font-bold font-mono tracking-[0.25em] text-[#00D68F]">
                    {memorySeq}
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs text-[#929B9B] text-center">
                    Reproduce the {memorySeq.length}-{ringingAlarm.memoryMode === 'symbols' ? 'symbol' : 'digit'} sequence:
                  </p>
                  {ringingAlarm.memoryMode === 'symbols' ? (
                    <div className="space-y-3">
                      <div className="min-h-[50px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-4 flex items-center justify-center text-2xl tracking-[0.25em] text-[#00D68F]">
                        {memoryInput || '—'}
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {MEMORY_SYMBOL_CHARS.map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            onClick={() =>
                              setMemoryInput((prev) =>
                                prev.length < memorySeq.length ? prev + sym : prev
                              )
                            }
                            className="min-h-[48px] rounded-xl bg-[#0D1012] border border-white/[0.12] text-2xl text-[#F5F7F7] active:scale-95 transition-transform"
                          >
                            {sym}
                          </button>
                        ))}
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setMemoryInput((prev) => prev.slice(0, -1))}
                          className="min-h-[38px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs text-[#929B9B]"
                        >
                          Backspace
                        </button>
                        <button
                          type="button"
                          onClick={() => setMemoryInput('')}
                          className="min-h-[38px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs text-[#929B9B]"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  ) : (
                    <input
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      value={memoryInput}
                      onChange={(e) => setMemoryInput(e.target.value)}
                      placeholder="Enter digits"
                      className="w-full min-h-[48px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-4 text-center text-lg font-mono tracking-widest text-[#F5F7F7] focus:outline-none focus:border-[#438BFF]"
                    />
                  )}
                  {memoryError && (
                    <p className="text-xs text-red-400 text-center">{memoryError}</p>
                  )}
                  <button
                    type="submit"
                    className="w-full min-h-[48px] rounded-xl bg-[#438BFF] text-white text-sm font-semibold"
                  >
                    Verify Sequence
                  </button>
                </>
              )}
            </form>
          )}

          {flowStep === 'typing' && (
            <form
              key="step-typing"
              onSubmit={handleSubmitTyping}
              className="alarm-card-enter rounded-2xl bg-[#121719] border border-white/[0.08] p-6 sm:p-8 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between text-xs text-[#929B9B]">
                <span className="inline-flex items-center gap-1.5 text-[#00D68F] font-medium">
                  <Keyboard className="w-4 h-4" />
                  Typing Mission
                </span>
                <span>{ringingAlarm.difficulty}</span>
              </div>
              <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 text-center text-base sm:text-lg font-semibold text-[#F5F7F7] select-none">
                {typingPhrase}
              </div>
              <input
                type="text"
                autoFocus
                onPaste={(e) => e.preventDefault()}
                value={typingInput}
                onChange={(e) => setTypingInput(e.target.value)}
                placeholder="Type the exact phrase..."
                className="w-full min-h-[48px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-4 text-center text-sm font-medium text-[#F5F7F7] focus:outline-none focus:border-[#00D68F]"
              />
              {typingError && <p className="text-xs text-red-400 text-center">{typingError}</p>}
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold"
              >
                Confirm Phrase
              </button>
            </form>
          )}

          {flowStep === 'shake' && (() => {
            const target = ringingAlarm.shakeTargetCount ?? 20;
            const pct = Math.min(100, Math.round((shakeCount / target) * 100));
            return (
              <div
                key="step-shake"
                className="alarm-card-enter rounded-2xl bg-[#121719] border border-white/[0.08] p-6 sm:p-8 text-center space-y-5 shadow-2xl"
              >
                <div className="flex items-center justify-between text-xs text-[#929B9B]">
                  <span className="inline-flex items-center gap-1.5 text-[#00D68F] font-medium">
                    <Smartphone className="w-4 h-4" />
                    Shake Mission
                  </span>
                  <span className="font-mono tabular-nums">{pct}%</span>
                </div>
                <div className="text-5xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                  {shakeCount} <span className="text-2xl text-[#929B9B]">/ {target}</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#0D1012] overflow-hidden">
                  <div
                    className="h-full bg-[#00D68F] transition-all duration-150"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-xs text-[#929B9B]">
                  Shake your phone vigorously (sensitivity: {ringingAlarm.shakeSensitivity ?? 'medium'})
                </p>
                <button
                  type="button"
                  onClick={handleManualShakeTap}
                  className="w-full min-h-[48px] rounded-xl bg-[#0D1012] border border-[#00D68F]/40 text-sm font-semibold text-[#00D68F] active:scale-95 transition-transform"
                >
                  Tap to Count Shake
                </button>
              </div>
            );
          })()}

          {flowStep === 'step' && (() => {
            const target = ringingAlarm.stepTargetCount ?? 20;
            const pct = Math.min(100, Math.round((stepCount / target) * 100));
            return (
              <div
                key="step-walk"
                className="alarm-card-enter rounded-2xl bg-[#121719] border border-white/[0.08] p-6 sm:p-8 text-center space-y-5 shadow-2xl"
              >
                <div className="flex items-center justify-between text-xs text-[#929B9B]">
                  <span className="inline-flex items-center gap-1.5 text-[#00D68F] font-medium">
                    <Footprints className="w-4 h-4" />
                    Step Count Mission
                  </span>
                  <span className="font-mono tabular-nums">{pct}%</span>
                </div>
                <div className="text-5xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                  {stepCount} <span className="text-2xl text-[#929B9B]">/ {target}</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#0D1012] overflow-hidden">
                  <div
                    className="h-full bg-[#00D68F] transition-all duration-150"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-xs text-[#929B9B]">
                  {stepSensorMissing
                    ? 'Live motion sensor events were not detected on this device/browser. Use the fallback button below so you are never locked out.'
                    : 'Walk with your phone in hand to register steps.'}
                </p>
                <button
                  type="button"
                  onClick={handleManualStepTap}
                  className="w-full min-h-[48px] rounded-xl bg-[#0D1012] border border-[#00D68F]/40 text-sm font-semibold text-[#00D68F] active:scale-95 transition-transform"
                >
                  Tap Step Fallback (+1)
                </button>
              </div>
            );
          })()}

          {flowStep === 'qr' && (
            <div
              key="step-qr"
              className="alarm-card-enter rounded-2xl bg-[#121719] border border-white/[0.08] p-6 sm:p-8 space-y-5 shadow-2xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#00D68F] font-semibold">
                  <QrCode className="w-4 h-4" />
                  QR Scan to Dismiss
                </span>
                <span className="text-amber-400 font-medium">
                  Sound &amp; Vibration Active
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0D1012] border border-white/[0.06] px-4 py-3 text-xs">
                <div>
                  <div className="text-[#929B9B]">Clock</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                    {liveClockStr}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[#929B9B]">Registered QR ID</div>
                  <div className="font-mono text-[#00D68F]">
                    {maskQrTokenForDisplay(ringingAlarm.registeredQrPayload)}
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#929B9B] leading-relaxed">
                Scan the QR code registered for <strong className="text-[#F5F7F7]">{ringingAlarm.label}</strong>. The alarm will keep ringing until the matching QR code is verified.
              </p>

              {ringtoneFallbackWarning && alertMode !== 'vibration_only' && (
                <div className="w-full rounded-xl bg-amber-500/12 border border-amber-500/35 px-3.5 py-2 text-xs text-amber-300 text-left">
                  {ringtoneFallbackWarning}
                </div>
              )}

              {autoplayBlocked && alertMode !== 'vibration_only' && (
                <button
                  type="button"
                  onClick={() => {
                    alarmAudioEngine
                      .startPlayback({
                        soundId: ringingAlarm.soundId,
                        volumePercent: ringingAlarm.volumePercent ?? 90,
                        highVolumeBoost: ringingAlarm.highVolumeBoost ?? true,
                        gradualVolume:
                          Boolean(ringingAlarm.gradualVolume) ||
                          ((snoozeUsedByAlarmId[ringingAlarm.id] ?? 0) > 0 &&
                            ringingAlarm.gradualAfterSnooze !== false),
                        vibration: ringingAlarm.vibration,
                        vibrationMode: vibMode,
                        alertMode,
                        customRingtoneId: ringingAlarm.customRingtoneId,
                        loop: ringingAlarm.ringUntilAction !== false,
                        onCustomFallback: (reason) => setRingtoneFallbackWarning(reason),
                      })
                      .then((res) => {
                        setAutoplayBlocked(res.blockedByAutoplay);
                        if (res.customFallbackUsed && res.customFallbackReason) {
                          setRingtoneFallbackWarning(res.customFallbackReason);
                        }
                      });
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-semibold text-amber-400 inline-flex items-center justify-center gap-2"
                >
                  <Volume2 className="w-4 h-4" />
                  Tap to Unmute Loud Alarm Audio
                </button>
              )}

              {cameraActive && (
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="w-full rounded-xl bg-black aspect-video object-cover border border-[#00D68F]/40"
                />
              )}

              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="min-h-[50px] px-4 py-2.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
                    <Camera className="w-4 h-4" />
                    Open Phone Camera
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleQrFileVerify}
                      className="hidden"
                    />
                  </label>
                  <label className="min-h-[50px] px-4 py-2.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center justify-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4 text-[#438BFF]" />
                    Upload QR Image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrFileVerify}
                      className="hidden"
                    />
                  </label>
                </div>
                {supportsCameraQr && (
                  <button
                    type="button"
                    onClick={startQrCamera}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-transparent border border-white/[0.08] text-[11px] font-medium text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center justify-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {cameraPermissionDenied
                      ? 'Retry In-App Live Scan'
                      : cameraActive
                      ? 'In-App Live Scanner Active...'
                      : 'Use In-App Live Scan Instead'}
                  </button>
                )}
              </div>

              {qrStatusMsg && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs text-center ${
                    qrStatusTone === 'error'
                      ? 'bg-red-500/10 border-red-500/40 text-red-400 font-medium'
                      : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                  }`}
                >
                  {qrStatusMsg}
                </div>
              )}

              {snoozeAllowed && (() => {
                const maxCap = ringingAlarm.maxSnoozeCount ?? 0;
                const used = snoozeUsedByAlarmId[ringingAlarm.id] ?? 0;
                const exhausted = maxCap > 0 && used >= maxCap;
                if (exhausted) {
                  return (
                    <p className="pt-2 border-t border-white/[0.06] text-xs font-semibold text-amber-400 text-center">
                      Snooze limit reached ({used}/{maxCap})
                    </p>
                  );
                }
                const qrSnoozeOpts = Array.from(
                  new Set([snoozeDuration, ...SNOOZE_OPTIONS])
                )
                  .sort((a, b) => a - b)
                  .slice(0, 4);
                return (
                  <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                    <div className={`grid gap-2 ${qrSnoozeOpts.length >= 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
                      {qrSnoozeOpts.map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => handleSnoozeClick(ringingAlarm, mins)}
                          className={`min-h-[40px] rounded-xl border text-xs font-semibold ${
                            mins === snoozeDuration
                              ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                              : 'bg-[#0D1012] border-white/[0.08] text-[#438BFF]'
                          }`}
                        >
                          Snooze {mins}m
                        </button>
                      ))}
                    </div>
                    {maxCap > 0 && (
                      <p className="text-[11px] text-[#929B9B] text-center">
                        Snoozes left: {maxCap - used}
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* Safe Emergency Recovery / Preview Exit Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-white/[0.08]">
          {isPreviewRing ? (
            <>
              <span className="text-xs text-[#9CB3B0]">
                Preview only — snooze and dismiss will not be saved.
              </span>
              <button
                type="button"
                onClick={() => finishAlarmFlow('emergency_dismissed')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.08] border border-white/[0.18] text-xs font-medium text-[#F4F8F7] hover:bg-white/[0.14] inline-flex items-center justify-center gap-1.5"
              >
                <X className="w-3.5 h-3.5" />
                Close Preview
              </button>
            </>
          ) : (
            <>
              <span className="text-xs text-[#929B9B]">
                Safe emergency recovery is always preserved.
              </span>
              <button
                type="button"
                onClick={() => finishAlarmFlow('emergency_dismissed')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#121719] border border-red-500/30 text-xs font-medium text-red-400 hover:bg-red-500/10 inline-flex items-center justify-center gap-1.5"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Emergency Stop
              </button>
            </>
          )}
        </div>
      </div>
    );

    return typeof document !== 'undefined'
      ? createPortal(ringingScreen, document.body)
      : ringingScreen;
  }

  // ============================================================================
  // SMART ALARM PRO MAIN WORKSPACE
  // ============================================================================
  return (
    <div className="space-y-6 pb-24 md:pb-8">
      {/* Header + Scrollable Smart Alarm Pro Tabs */}
      <div className="space-y-3 border-b border-white/[0.08] pb-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-[#F5F7F7]">Smart Alarm</h1>
        </div>
        <div className="grid grid-cols-3 p-1 rounded-xl bg-[#121719] border border-white/[0.08] gap-1">
          {(
            [
              { id: 'alarms', label: 'Alarms', icon: AlarmClock },
              { id: 'sleep', label: 'Sleep', icon: Moon },
              { id: 'settings', label: 'Settings', icon: Settings2 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = alarmViewTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAlarmViewTab(tab.id)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#00D68F] text-[#050607]'
                    : 'text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {dismissSuccessBanner && (
        <div className="rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#00D68F]">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {dismissSuccessBanner}
          </span>
          <div className="flex items-center gap-2">
            {lastDismissedFocusOffer && onStartFocusAfterAlarm && (
              <button
                type="button"
                onClick={() => {
                  const offer = lastDismissedFocusOffer;
                  setLastDismissedFocusOffer(null);
                  setDismissSuccessBanner('');
                  onStartFocusAfterAlarm(offer.minutes, offer.label);
                }}
                className="min-h-[40px] sm:min-h-[32px] px-3 rounded-lg bg-[#00D68F] text-[#050607] font-semibold inline-flex items-center gap-1"
              >
                <Target className="w-3.5 h-3.5" />
                Start {lastDismissedFocusOffer.minutes}m Focus
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDismissSuccessBanner('');
                setLastDismissedFocusOffer(null);
              }}
              className="text-[#929B9B] hover:text-[#F5F7F7] font-medium"
            >
              Close
            </button>
          </div>
        </div>
      )}


      {alarmViewTab === 'settings' && (
        <AlarmSettingsPanel
          settings={{ ...DEFAULT_ALARM_PRO_SETTINGS, ...(db.alarmProSettings || {}) }}
          timetable={db.timetable || []}
          alarms={db.alarms}
          onSaveSettings={(next) => onSaveAlarmProSettings?.(next)}
          onSyncTimetableAlarm={(entry: TimetableEntry, existing?: AlarmConfiguration) => {
            const validDays: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
            const repeatDays: DayOfWeek[] =
              entry.dayOfWeek === 'Daily'
                ? [...validDays]
                : validDays.includes(entry.dayOfWeek as DayOfWeek)
                ? [entry.dayOfWeek as DayOfWeek]
                : [];
            const defaults = { ...DEFAULT_ALARM_PRO_SETTINGS, ...(db.alarmProSettings || {}) };
            if (existing) {
              onSaveAlarm({
                ...existing,
                time: entry.startTime,
                label: entry.title,
                repeatDays,
                category: existing.category || 'study_start',
                sourceTimetableId: entry.id,
                enabled: true,
              });
              setDismissSuccessBanner(`Updated alarm "${entry.title}" (${entry.startTime}).`);
            } else {
              onSaveAlarm({
                id: `alm_tt_${entry.id}_${Date.now()}`,
                label: entry.title,
                time: entry.startTime,
                enabled: true,
                repeatDays,
                category: 'study_start',
                sourceTimetableId: entry.id,
                dismissMethod: 'normal',
                challengesEnabled: false,
                enableMathChallenge: false,
                enableMemoryChallenge: false,
                enableTypingChallenge: false,
                enableShakeChallenge: false,
                enableStepChallenge: false,
                enableQrChallenge: false,
                difficulty: defaults.defaultDifficulty,
                memoryMode: defaults.defaultMemoryMode,
                shakeTargetCount: defaults.defaultShakeTargetCount,
                shakeSensitivity: defaults.defaultShakeSensitivity,
                stepTargetCount: defaults.defaultStepTargetCount,
                soundId: defaults.defaultSoundId,
                vibration: true,
                vibrationMode: defaults.defaultVibrationMode,
                alertMode: 'sound_vibration',
                volumePercent: defaults.defaultVolumePercent,
                highVolumeBoost: true,
                gradualVolume: true,
                gradualAfterSnooze: defaults.defaultGradualAfterSnooze,
                flashlightEnabled: defaults.defaultFlashlightEnabled,
                snoozeEnabled: true,
                snoozeMinutes: defaults.defaultSnoozeMinutes,
                maxSnoozeCount: defaults.defaultMaxSnoozeCount,
                ringUntilAction: true,
                backupAlarmEnabled: true,
                backupDelayMinutes: 5,
                registeredQrPayload: '',
                qrSetupCompleted: false,
              });
              setDismissSuccessBanner(`Created study alarm "${entry.title}" (${entry.startTime}).`);
            }
          }}
        />
      )}

      {alarmViewTab === 'sleep' && (
        <SleepNapPanel
          activeNapEndsAtMs={activeNapEndsAtMs}
          onStartPowerNap={(mins) => {
            if (onStartPowerNap) onStartPowerNap(mins);
          }}
          onCancelPowerNap={() => {
            if (onCancelPowerNap) onCancelPowerNap();
          }}
          onQuickCreateAlarm={(timeHHMM, label) => {
            const defaults = { ...DEFAULT_ALARM_PRO_SETTINGS, ...(db.alarmProSettings || {}) };
            const newAlarm: AlarmConfiguration = {
              id: `alm_sleep_${Date.now()}`,
              label,
              time: timeHHMM,
              enabled: true,
              repeatDays: [],
              category: 'sleep',
              dismissMethod: 'normal',
              challengesEnabled: false,
              enableMathChallenge: false,
              enableMemoryChallenge: false,
              enableTypingChallenge: false,
              enableShakeChallenge: false,
              enableStepChallenge: false,
              enableQrChallenge: false,
              difficulty: defaults.defaultDifficulty,
              memoryMode: defaults.defaultMemoryMode,
              shakeTargetCount: defaults.defaultShakeTargetCount,
              shakeSensitivity: defaults.defaultShakeSensitivity,
              stepTargetCount: defaults.defaultStepTargetCount,
              soundId: defaults.defaultSoundId || 'dawn_birdsong_chime',
              vibration: true,
              vibrationMode: defaults.defaultVibrationMode,
              alertMode: 'sound_vibration',
              volumePercent: defaults.defaultVolumePercent,
              highVolumeBoost: true,
              gradualVolume: true,
              gradualAfterSnooze: defaults.defaultGradualAfterSnooze,
              flashlightEnabled: defaults.defaultFlashlightEnabled,
              snoozeEnabled: true,
              snoozeMinutes: defaults.defaultSnoozeMinutes,
              maxSnoozeCount: defaults.defaultMaxSnoozeCount,
              wakeUpCheckMinutes: 0,
              focusOnDismissMinutes: 0,
              ringUntilAction: true,
              backupAlarmEnabled: true,
              backupDelayMinutes: 5,
              registeredQrPayload: '',
              qrSetupCompleted: false,
            };
            onSaveAlarm(newAlarm);
            setLastDismissedFocusOffer(null);
            setDismissSuccessBanner(`Alarm set for ${timeHHMM} (${label})`);
            setAlarmViewTab('alarms');
          }}
        />
      )}

      {alarmViewTab === 'alarms' && (
        <>

      {/* Compact permission banner — shown only when an action is needed */}
      {(notifPermission !== 'granted' && notifPermission !== 'unsupported') && (
        <div className="rounded-xl bg-[#121719] border border-white/[0.08] px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <span className="inline-flex items-center gap-2 text-[#F5F7F7] font-medium">
            <Bell className="w-4 h-4 text-[#00D68F] shrink-0" />
            Allow notifications for alarms
          </span>
          <button
            type="button"
            onClick={handleRequestNotifications}
            className="min-h-[40px] sm:min-h-[34px] px-3.5 rounded-lg bg-[#00D68F] text-[#050607] font-semibold shrink-0"
          >
            Allow
          </button>
        </div>
      )}

      {/* Native Android Alarm Reliability Alerts (shown only when user action is required) */}
      {isNativeCapacitor() &&
        reliabilityStatus &&
        (!reliabilityStatus.canScheduleExactAlarms ||
          !reliabilityStatus.fullScreenIntentAllowed ||
          !reliabilityStatus.ignoringBatteryOptimizations ||
          !reliabilityStatus.canDrawOverlays ||
          reliabilityStatus.alarmStreamVolume === 0) && (
          <div className="rounded-xl bg-[#121719] border border-amber-500/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#F5F7F7]">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                Alarm Setup Required
              </span>
            </div>
            {reliabilityStatus.alarmStreamVolume === 0 && (
              <p className="inline-flex items-center gap-1.5 text-xs text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Your device Alarm volume is muted (0%). Raise it in phone volume settings.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {!reliabilityStatus.canScheduleExactAlarms && (
                <button
                  type="button"
                  onClick={async () => {
                    await openExactAlarmSettings();
                    void refreshReliability();
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-amber-500/12 border border-amber-500/35 text-xs font-medium text-amber-400"
                >
                  Allow Exact Alarms
                </button>
              )}
              {!reliabilityStatus.fullScreenIntentAllowed && (
                <button
                  type="button"
                  onClick={async () => {
                    await openFullScreenIntentSettings();
                    void refreshReliability();
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-amber-500/12 border border-amber-500/35 text-xs font-medium text-amber-400"
                >
                  Enable Full-Screen Alarm
                </button>
              )}
              {!reliabilityStatus.ignoringBatteryOptimizations && (
                <button
                  type="button"
                  onClick={async () => {
                    await requestIgnoreBatteryOptimizations();
                    void refreshReliability();
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.12] text-xs font-medium text-[#F5F7F7] inline-flex items-center gap-1.5"
                >
                  <BatteryCharging className="w-3.5 h-3.5 text-[#00D68F]" />
                  Disable Battery Kill
                </button>
              )}
              {!reliabilityStatus.canDrawOverlays && (
                <button
                  type="button"
                  onClick={async () => {
                    await openOverlayPermissionSettings();
                    void refreshReliability();
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.12] text-xs font-medium text-[#F5F7F7]"
                >
                  Allow Lock-Screen Overlay
                </button>
              )}
            </div>
          </div>
        )}

      {/* Next Alarm & Active Snooze (snooze shown only while active) */}
      <div className={`grid grid-cols-1 ${snoozedAlarms.length > 0 ? 'md:grid-cols-2' : ''} gap-4`}>
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs text-[#929B9B]">Next Alarm</div>
            {nextOccurrence ? (
              <>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <span className="text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                    {nextOccurrence.alarm.time}
                  </span>
                  <span className="text-xs font-semibold text-[#00D68F]">
                    {nextOccurrence.countdownLabel}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#929B9B] truncate">
                  {nextOccurrence.alarm.label} ·{' '}
                  {nextOccurrence.alarm.alertMode === 'vibration_only'
                    ? 'Vibration Only'
                    : getRingtoneInfo(
                        nextOccurrence.alarm.soundId,
                        nextOccurrence.alarm.customRingtoneName
                      ).name}
                  {resolveAlarmDismissMethod(nextOccurrence.alarm) === 'qr'
                    ? ' · QR'
                    : ''}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-[#929B9B]">No active alarms</p>
            )}
          </div>
          <AlarmClock className="w-7 h-7 text-[#00D68F] shrink-0" />
        </div>

        {snoozedAlarms.length > 0 && (
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-[#929B9B]">Snoozed</div>
              <div className="mt-1.5 space-y-1.5">
                {snoozedAlarms.map((s) => {
                  const remSec = Math.max(0, Math.round((s.wakeAtMs - now.getTime()) / 1000));
                  const m = Math.floor(remSec / 60);
                  const sec = remSec % 60;
                  return (
                    <div
                      key={s.alarmId}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-[#438BFF] font-medium truncate">
                        {s.alarmLabel} · {String(m).padStart(2, '0')}:
                        {String(sec).padStart(2, '0')}
                      </span>
                      {onCancelSnooze && (
                        <button
                          type="button"
                          onClick={() => onCancelSnooze(s.alarmId)}
                          className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-red-400 shrink-0"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <Clock className="w-6 h-6 text-[#438BFF] shrink-0" />
          </div>
        )}
      </div>

      {/* Wake-Up Consistency Streak & 7-Day Bar (real non-sample alarm history only) */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/25 flex items-center justify-center shrink-0">
            <Flame className="w-5 h-5 text-[#00D68F]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                {wakeStreakStats.currentStreak}d
              </span>
              <span className="text-xs font-medium text-[#929B9B]">Wake-Up Streak</span>
            </div>
            <p className="text-xs text-[#929B9B] mt-0.5 truncate">
              {wakeStreakStats.hasAnyHistory ? (
                <>
                  Best <span className="font-mono tabular-nums text-[#F5F7F7]">{wakeStreakStats.bestStreak}d</span>
                  {wakeStreakStats.onTimeRatePct !== null && (
                    <>
                      {' · '}7d on-time{' '}
                      <span className="font-mono tabular-nums text-[#00D68F]">
                        {wakeStreakStats.onTimeRatePct}%
                      </span>
                    </>
                  )}
                </>
              ) : (
                'Complete an alarm to start tracking your consistency.'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0" aria-label="Last 7 days wake-up consistency">
          {wakeStreakStats.last7Days.map((day) => {
            const barClass =
              day.status === 'completed'
                ? 'bg-[#00D68F] border-[#00D68F]'
                : day.status === 'snoozed'
                ? 'bg-amber-400/80 border-amber-400'
                : day.status === 'missed'
                ? 'bg-red-500/80 border-red-500'
                : 'bg-[#0D1012] border-white/[0.08]';
            const titleText =
              day.status === 'completed'
                ? `${day.key}: Woke up on time`
                : day.status === 'snoozed'
                ? `${day.key}: Snoozed / interrupted`
                : day.status === 'missed'
                ? `${day.key}: Missed alarm`
                : `${day.key}: No alarm logged`;
            return (
              <div key={day.key} className="flex flex-col items-center gap-1" title={titleText}>
                <span
                  className={`w-6 h-2.5 sm:w-7 rounded-full border transition-colors ${barClass} ${
                    day.isToday ? 'ring-1 ring-[#00D68F]/40 ring-offset-1 ring-offset-[#121719]' : ''
                  }`}
                />
                <span
                  className={`text-[10px] font-medium ${
                    day.isToday ? 'text-[#F5F7F7]' : 'text-[#929B9B]'
                  }`}
                >
                  {day.label.slice(0, 2)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dedicated Setup / Edit Alarm Popup Modal (No background page scrolling) */}
      {editingAlarm &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-[#050607]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={isNewAlarmDraft ? 'Create New Alarm' : 'Edit Alarm'}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                requestCloseEditor();
              }
            }}
          >
            <div className="w-full max-w-2xl h-[100dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col bg-[#121719] sm:rounded-2xl sm:border sm:border-[#00D68F]/40 shadow-2xl overflow-hidden">
              {/* Pinned Popup Header */}
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] sm:pt-3.5 border-b border-white/[0.08] bg-[#121719]">
                <h2 className="text-base font-semibold text-[#F5F7F7]">
                  {isNewAlarmDraft ? 'Create New Alarm' : 'Edit Alarm'}
                </h2>
                <button
                  type="button"
                  onClick={requestCloseEditor}
                  aria-label="Close alarm setup"
                  className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center justify-center gap-1"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">Close</span>
                </button>
              </div>

              {/* Internally Scrollable Popup Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-5">

          {/* Time, Quick Presets & Label + Label Presets */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label className="block text-xs text-[#929B9B]">Alarm Time</label>
              <input
                type="time"
                value={editingAlarm.time}
                onChange={(e) =>
                  setEditingAlarm({ ...editingAlarm, time: e.target.value })
                }
                className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-base font-mono text-[#F5F7F7]"
              />
              <div className="grid grid-cols-4 gap-1">
                {(['05:00', '06:00', '07:00', '08:00'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setEditingAlarm({ ...editingAlarm, time: preset })}
                    className={`min-h-[34px] rounded-lg text-[11px] font-mono border ${
                      editingAlarm.time === preset
                        ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    {Number(preset.slice(0, 2))} AM
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2 space-y-2">
              <label className="block text-xs text-[#929B9B]">Alarm Name</label>
              <input
                type="text"
                value={editingAlarm.label}
                onChange={(e) =>
                  setEditingAlarm({ ...editingAlarm, label: e.target.value })
                }
                placeholder="e.g., Study, Library, Wake Up, Revision"
                className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7]"
              />
              <div className="flex flex-wrap gap-1.5">
                {ALARM_LABEL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setEditingAlarm({ ...editingAlarm, label: preset })}
                    className={`min-h-[40px] sm:min-h-[34px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                      editingAlarm.label === preset
                        ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Category, Custom Date & Optional Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[#929B9B] mb-1.5">Category</label>
              <select
                value={editingAlarm.category || 'wake_up'}
                onChange={(e) =>
                  setEditingAlarm({
                    ...editingAlarm,
                    category: e.target.value as AlarmCategory,
                  })
                }
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
              >
                {ALARM_CATEGORY_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs text-[#929B9B]">Custom Date (optional)</label>
                {editingAlarm.customDate && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingAlarm({ ...editingAlarm, customDate: undefined })
                    }
                    className="text-[11px] text-amber-400"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                type="date"
                value={editingAlarm.customDate || ''}
                onChange={(e) =>
                  setEditingAlarm({
                    ...editingAlarm,
                    customDate: e.target.value || undefined,
                    repeatDays: e.target.value ? [] : editingAlarm.repeatDays,
                  })
                }
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs text-[#929B9B]">Alarm Note (optional)</label>
                {(editingAlarm.notes?.length ?? 0) > 0 && (
                  <span className="text-[10px] font-mono tabular-nums text-[#929B9B]/75">
                    {editingAlarm.notes?.length}/120
                  </span>
                )}
              </div>
              <input
                type="text"
                maxLength={120}
                value={editingAlarm.notes || ''}
                onChange={(e) =>
                  setEditingAlarm({ ...editingAlarm, notes: e.target.value })
                }
                placeholder="e.g. Revise ch. 3 before mock"
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
              />
            </div>
          </div>

          {/* Repeat Schedule */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs text-[#929B9B]">Repeat Days</label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditingAlarm({ ...editingAlarm, repeatDays: [] })}
                  className={`min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg text-xs border ${
                    editingAlarm.repeatDays.length === 0
                      ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                      : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                  }`}
                >
                  One-Time
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditingAlarm({
                      ...editingAlarm,
                      customDate: undefined,
                      repeatDays: [...ALL_DAYS],
                    })
                  }
                  className={`min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg text-xs border ${
                    !editingAlarm.customDate && editingAlarm.repeatDays.length === 7
                      ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                      : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                  }`}
                >
                  Daily
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditingAlarm({
                      ...editingAlarm,
                      customDate: undefined,
                      repeatDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
                    })
                  }
                  className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg text-xs border bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]"
                >
                  Weekdays
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {ALL_DAYS.map((day) => {
                const active = !editingAlarm.customDate && editingAlarm.repeatDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => {
                      const base = editingAlarm.customDate ? [] : editingAlarm.repeatDays;
                      const next = active
                        ? base.filter((d) => d !== day)
                        : [...base, day];
                      setEditingAlarm({
                        ...editingAlarm,
                        customDate: undefined,
                        repeatDays: next,
                      });
                    }}
                    className={`min-h-[42px] px-0.5 rounded-xl text-[11px] sm:text-xs font-medium border ${
                      active
                        ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1. Dismiss Method Selector (Normal Dismiss vs Wake-Up Mission Dismiss) */}
          <div className="space-y-4 pt-3 border-t border-white/[0.06]">
            <div>
              <h3 className="text-sm font-semibold text-[#F5F7F7] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#929B9B]" />
                Dismiss Method
              </h3>
              <p className="text-xs text-[#929B9B] mt-0.5">
                Choose Normal Dismiss or Wake-Up Mission Dismiss (includes Math, Memory, Typing, Shake, Steps, and QR Code Scan).
              </p>
            </div>

            {(() => {
              const hasMission = hasAnyAlarmMission(editingAlarm);
              const isMissionDismiss = showMissionsSection || hasMission;
              const isQrSelected = (editingAlarm.dismissMethod ?? 'normal') === 'qr';
              const activeMissionNames: string[] = [];
              if (editingAlarm.enableMathChallenge) activeMissionNames.push('Math');
              if (editingAlarm.enableMemoryChallenge)
                activeMissionNames.push(
                  editingAlarm.memoryMode === 'symbols' ? 'Memory (Symbols)' : 'Memory'
                );
              if (editingAlarm.enableTypingChallenge) activeMissionNames.push('Typing');
              if (editingAlarm.enableShakeChallenge)
                activeMissionNames.push(`Shake ${editingAlarm.shakeTargetCount ?? 20}x`);
              if (editingAlarm.enableStepChallenge)
                activeMissionNames.push(`Steps ${editingAlarm.stepTargetCount ?? 20}`);
              if (isQrSelected) activeMissionNames.push('QR Code');

              return (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        stopSetupCamera();
                        setEditorError('');
                        setQrSetupOpen(false);
                        setShowMissionsSection(false);
                        setEditingAlarm({
                          ...editingAlarm,
                          dismissMethod: 'normal',
                          enableQrChallenge: false,
                          enableMathChallenge: false,
                          enableMemoryChallenge: false,
                          enableTypingChallenge: false,
                          enableShakeChallenge: false,
                          enableStepChallenge: false,
                          challengesEnabled: false,
                        });
                      }}
                      className="rounded-xl p-4 border border-white/[0.08] bg-[#0D1012] hover:border-white/[0.18] text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#F5F7F7]">
                          Normal Dismiss
                        </span>
                        {!isMissionDismiss && (
                          <CheckCircle2 className="w-4 h-4 text-[#DCEAE7] shrink-0" />
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#929B9B] leading-relaxed">
                        Stop directly from screen.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditorError('');
                        setShowMissionsSection(true);
                      }}
                      className="rounded-xl p-4 border border-white/[0.08] bg-[#0D1012] hover:border-white/[0.18] text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#F5F7F7]">
                          Wake-Up Mission Dismiss
                        </span>
                        {isMissionDismiss && (
                          <CheckCircle2 className="w-4 h-4 text-[#DCEAE7] shrink-0" />
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#929B9B] leading-relaxed">
                        Require one or more missions (including QR Code Scan) before alarm stops.
                      </p>
                    </button>
                  </div>

                  {isMissionDismiss && (
                    <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5">
                          <Brain className="w-3.5 h-3.5 text-[#929B9B] shrink-0" />
                          Wake-Up Missions
                        </div>
                        <span className="text-[11px] text-[#929B9B]">
                          {activeMissionNames.length > 0
                            ? `${activeMissionNames.join(', ')}${
                                editingAlarm.enableMathChallenge ||
                                editingAlarm.enableMemoryChallenge ||
                                editingAlarm.enableTypingChallenge
                                  ? ` · ${editingAlarm.difficulty}`
                                  : ''
                              }`
                            : 'Select one or more missions'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="rounded-xl bg-[#121719] border border-white/[0.08] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#F5F7F7] cursor-pointer hover:border-white/[0.18] transition-colors">
                          <input
                            type="checkbox"
                            checked={editingAlarm.enableMathChallenge}
                            onChange={(e) =>
                              setEditingAlarm({
                                ...editingAlarm,
                                enableMathChallenge: e.target.checked,
                                challengesEnabled:
                                  e.target.checked ||
                                  editingAlarm.enableMemoryChallenge ||
                                  Boolean(editingAlarm.enableTypingChallenge) ||
                                  Boolean(editingAlarm.enableShakeChallenge) ||
                                  Boolean(editingAlarm.enableStepChallenge) ||
                                  editingAlarm.dismissMethod === 'qr',
                              })
                            }
                            className="accent-[#DCEAE7]"
                          />
                          <span>Math Problems</span>
                        </label>
                        <label className="rounded-xl bg-[#121719] border border-white/[0.08] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#F5F7F7] cursor-pointer hover:border-white/[0.18] transition-colors">
                          <input
                            type="checkbox"
                            checked={editingAlarm.enableMemoryChallenge}
                            onChange={(e) =>
                              setEditingAlarm({
                                ...editingAlarm,
                                enableMemoryChallenge: e.target.checked,
                                challengesEnabled:
                                  e.target.checked ||
                                  editingAlarm.enableMathChallenge ||
                                  Boolean(editingAlarm.enableTypingChallenge) ||
                                  Boolean(editingAlarm.enableShakeChallenge) ||
                                  Boolean(editingAlarm.enableStepChallenge) ||
                                  editingAlarm.dismissMethod === 'qr',
                              })
                            }
                            className="accent-[#DCEAE7]"
                          />
                          <span className="inline-flex items-center gap-1.5 flex-wrap">
                            <span>Memory Sequence</span>
                            <ProBadge />
                          </span>
                        </label>
                        <label className="rounded-xl bg-[#121719] border border-white/[0.08] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#F5F7F7] cursor-pointer hover:border-white/[0.18] transition-colors">
                          <input
                            type="checkbox"
                            checked={Boolean(editingAlarm.enableTypingChallenge)}
                            onChange={(e) =>
                              setEditingAlarm({
                                ...editingAlarm,
                                enableTypingChallenge: e.target.checked,
                                challengesEnabled:
                                  e.target.checked ||
                                  editingAlarm.enableMathChallenge ||
                                  editingAlarm.enableMemoryChallenge ||
                                  Boolean(editingAlarm.enableShakeChallenge) ||
                                  Boolean(editingAlarm.enableStepChallenge) ||
                                  editingAlarm.dismissMethod === 'qr',
                              })
                            }
                            className="accent-[#DCEAE7]"
                          />
                          <span>Typing Phrase</span>
                        </label>
                        <label className="rounded-xl bg-[#121719] border border-white/[0.08] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#F5F7F7] cursor-pointer hover:border-white/[0.18] transition-colors">
                          <input
                            type="checkbox"
                            checked={Boolean(editingAlarm.enableShakeChallenge)}
                            onChange={(e) =>
                              setEditingAlarm({
                                ...editingAlarm,
                                enableShakeChallenge: e.target.checked,
                                shakeTargetCount: editingAlarm.shakeTargetCount ?? 20,
                                challengesEnabled:
                                  e.target.checked ||
                                  editingAlarm.enableMathChallenge ||
                                  editingAlarm.enableMemoryChallenge ||
                                  Boolean(editingAlarm.enableTypingChallenge) ||
                                  Boolean(editingAlarm.enableStepChallenge) ||
                                  editingAlarm.dismissMethod === 'qr',
                              })
                            }
                            className="accent-[#DCEAE7]"
                          />
                          <span>Shake Phone</span>
                        </label>
                        <label className="rounded-xl bg-[#121719] border border-white/[0.08] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#F5F7F7] cursor-pointer hover:border-white/[0.18] transition-colors">
                          <input
                            type="checkbox"
                            checked={Boolean(editingAlarm.enableStepChallenge)}
                            onChange={(e) =>
                              setEditingAlarm({
                                ...editingAlarm,
                                enableStepChallenge: e.target.checked,
                                stepTargetCount: editingAlarm.stepTargetCount ?? 20,
                                challengesEnabled:
                                  e.target.checked ||
                                  editingAlarm.enableMathChallenge ||
                                  editingAlarm.enableMemoryChallenge ||
                                  Boolean(editingAlarm.enableTypingChallenge) ||
                                  Boolean(editingAlarm.enableShakeChallenge) ||
                                  editingAlarm.dismissMethod === 'qr',
                              })
                            }
                            className="accent-[#DCEAE7]"
                          />
                          <span>Step Count (Motion Sensor)</span>
                        </label>
                        <label className="rounded-xl bg-[#121719] border border-white/[0.08] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#F5F7F7] cursor-pointer hover:border-white/[0.18] transition-colors">
                          <input
                            type="checkbox"
                            checked={isQrSelected}
                            onChange={(e) => {
                              stopSetupCamera();
                              setEditorError('');
                              const isQr = e.target.checked;
                              setQrSetupOpen(isQr);
                              const alreadyLinked =
                                Boolean(editingAlarm.qrSetupCompleted) &&
                                Boolean(editingAlarm.registeredQrPayload.trim());
                              setEditingAlarm({
                                ...editingAlarm,
                                dismissMethod: isQr ? 'qr' : 'normal',
                                enableQrChallenge: isQr,
                                challengesEnabled:
                                  isQr ||
                                  editingAlarm.enableMathChallenge ||
                                  editingAlarm.enableMemoryChallenge ||
                                  Boolean(editingAlarm.enableTypingChallenge) ||
                                  Boolean(editingAlarm.enableShakeChallenge) ||
                                  Boolean(editingAlarm.enableStepChallenge),
                              });
                              if (isQr && !alreadyLinked) {
                                setQrSetupStatus({
                                  tone: 'neutral',
                                  message:
                                    'Tap "Open Phone Camera" below to scan your QR code with your phone camera, or upload a QR image.',
                                });
                              }
                            }}
                            className="accent-[#DCEAE7]"
                          />
                          <span className="inline-flex items-center gap-1.5 flex-wrap">
                            <span>QR Code Scan</span>
                            <ProBadge />
                          </span>
                        </label>
                      </div>

                      {/* Mission Options */}
                      {(editingAlarm.enableMathChallenge ||
                        editingAlarm.enableMemoryChallenge ||
                        editingAlarm.enableTypingChallenge ||
                        editingAlarm.enableShakeChallenge ||
                        editingAlarm.enableStepChallenge) && (
                        <div className="space-y-3 pt-3 border-t border-white/[0.06]">
                          {(editingAlarm.enableMathChallenge ||
                            editingAlarm.enableMemoryChallenge ||
                            editingAlarm.enableTypingChallenge) && (
                            <div>
                              <label className="block text-xs text-[#929B9B] mb-1.5">
                                Difficulty
                              </label>
                              <select
                                value={editingAlarm.difficulty}
                                onChange={(e) =>
                                  setEditingAlarm({
                                    ...editingAlarm,
                                    difficulty: e.target.value as ChallengeDifficulty,
                                  })
                                }
                                className="w-full min-h-[40px] rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                              >
                                <option value="Easy">Easy</option>
                                <option value="Medium">Medium</option>
                                <option value="Hard">Hard</option>
                              </select>
                            </div>
                          )}
                          {editingAlarm.enableMemoryChallenge && (
                            <div>
                              <label className="block text-xs text-[#929B9B] mb-1.5">
                                Memory Mode
                              </label>
                              <div className="grid grid-cols-2 gap-1.5">
                                {(['numbers', 'symbols'] as AlarmMemoryMode[]).map((mode) => (
                                  <button
                                    key={mode}
                                    type="button"
                                    onClick={() =>
                                      setEditingAlarm({ ...editingAlarm, memoryMode: mode })
                                    }
                                    className={`min-h-[36px] rounded-lg text-xs border capitalize ${
                                      (editingAlarm.memoryMode ?? 'numbers') === mode
                                        ? 'bg-[#121719] border-white/[0.25] text-[#F5F7F7]'
                                        : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                                    }`}
                                  >
                                    {mode === 'numbers' ? 'Numbers' : 'Symbols ◆▲●'}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                          {editingAlarm.enableShakeChallenge && (
                            <div className="space-y-2">
                              <label className="block text-xs text-[#929B9B]">
                                Shakes Required (target &amp; sensitivity)
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                {[5, 10, 20, 30].map((cnt) => (
                                  <button
                                    key={cnt}
                                    type="button"
                                    onClick={() =>
                                      setEditingAlarm({ ...editingAlarm, shakeTargetCount: cnt })
                                    }
                                    className={`min-h-[36px] px-2.5 rounded-lg font-mono text-xs border ${
                                      (editingAlarm.shakeTargetCount ?? 20) === cnt
                                        ? 'bg-[#121719] border-white/[0.25] text-[#F5F7F7]'
                                        : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                                    }`}
                                  >
                                    {cnt}x
                                  </button>
                                ))}
                                <input
                                  type="number"
                                  min={5}
                                  max={200}
                                  value={editingAlarm.shakeTargetCount ?? 20}
                                  onChange={(e) =>
                                    setEditingAlarm({
                                      ...editingAlarm,
                                      shakeTargetCount: Math.max(
                                        5,
                                        Math.min(200, Number(e.target.value) || 20)
                                      ),
                                    })
                                  }
                                  className="w-20 min-h-[36px] rounded-lg bg-[#121719] border border-white/[0.1] px-2 font-mono text-xs text-[#F5F7F7]"
                                />
                              </div>
                              <select
                                value={editingAlarm.shakeSensitivity ?? 'medium'}
                                onChange={(e) =>
                                  setEditingAlarm({
                                    ...editingAlarm,
                                    shakeSensitivity: e.target.value as AlarmShakeSensitivity,
                                  })
                                }
                                className="w-full min-h-[38px] rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                              >
                                <option value="low">Low Sensitivity (Harder Shake)</option>
                                <option value="medium">Medium Sensitivity</option>
                                <option value="high">High Sensitivity</option>
                              </select>
                            </div>
                          )}
                          {editingAlarm.enableStepChallenge && (
                            <div className="space-y-2">
                              <label className="block text-xs text-[#929B9B]">
                                Steps Required
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                {[10, 20, 30, 50, 100].map((cnt) => (
                                  <button
                                    key={cnt}
                                    type="button"
                                    onClick={() =>
                                      setEditingAlarm({ ...editingAlarm, stepTargetCount: cnt })
                                    }
                                    className={`min-h-[36px] px-2.5 rounded-lg font-mono text-xs border ${
                                      (editingAlarm.stepTargetCount ?? 20) === cnt
                                        ? 'bg-[#121719] border-white/[0.25] text-[#F5F7F7]'
                                        : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                                    }`}
                                  >
                                    {cnt}
                                  </button>
                                ))}
                                <input
                                  type="number"
                                  min={5}
                                  max={500}
                                  value={editingAlarm.stepTargetCount ?? 20}
                                  onChange={(e) =>
                                    setEditingAlarm({
                                      ...editingAlarm,
                                      stepTargetCount: Math.max(
                                        5,
                                        Math.min(500, Number(e.target.value) || 20)
                                      ),
                                    })
                                  }
                                  className="w-20 min-h-[36px] rounded-lg bg-[#121719] border border-white/[0.1] px-2 font-mono text-xs text-[#F5F7F7]"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* QR Setup Wizard Panel (inside Wake-Up Missions; all existing QR properties preserved) */}
                      {isQrSelected && (
                        <div className="rounded-xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="text-sm font-semibold text-[#F5F7F7]">
                                Scan QR Code to Set Alarm
                              </div>
                              <div className="text-xs text-[#929B9B] mt-0.5">
                                Status:{' '}
                                {editingAlarm.qrSetupCompleted && editingAlarm.registeredQrPayload ? (
                                  <span className="text-[#F5F7F7] font-semibold">
                                    QR Scanned &amp; Linked ({maskQrTokenForDisplay(editingAlarm.registeredQrPayload)})
                                  </span>
                                ) : (
                                  <span className="text-[#D6E0DF] font-medium">
                                    Scan required — point camera at your QR code or upload QR image
                                  </span>
                                )}
                              </div>
                            </div>
                            {!(qrSetupOpen || editingAlarm.qrSetupCompleted) && (
                              <label className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.12] text-[#F5F7F7] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
                                <Camera className="w-4 h-4" />
                                Open Phone Camera
                                <input
                                  type="file"
                                  accept="image/*"
                                  capture="environment"
                                  onChange={(e) => handleSetupQrImageUpload(e, 'register_scan')}
                                  className="hidden"
                                />
                              </label>
                            )}
                          </div>

                          {(qrSetupOpen || editingAlarm.qrSetupCompleted) && (
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 border-t border-white/[0.06] items-start">
                              {/* Linked QR Preview & Download */}
                              <div className="md:col-span-5 flex flex-col items-center gap-2.5 p-4 rounded-xl bg-[#0D1012] border border-white/[0.08]">
                                {editingAlarm.qrSetupCompleted && editorQrPreviewUrl ? (
                                  <>
                                    <img
                                      src={editorQrPreviewUrl}
                                      alt="Linked Alarm QR Preview"
                                      className="w-36 h-36 rounded-lg"
                                    />
                                    <div className="text-[11px] font-mono text-[#D6E0DF]">
                                      Linked: {maskQrTokenForDisplay(editingAlarm.registeredQrPayload)}
                                    </div>
                                    <div className="flex flex-wrap items-center justify-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleDownloadQrPng(
                                            editorQrPreviewUrl,
                                            `learvexa-alarm-qr-${editingAlarm.id}.png`
                                          )
                                        }
                                        className="min-h-[36px] px-3 rounded-lg bg-[#121719] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] inline-flex items-center gap-1.5"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                        Save QR PNG
                                      </button>
                                      <label className="min-h-[36px] px-3 rounded-lg bg-[#121719] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] inline-flex items-center gap-1.5 cursor-pointer">
                                        <RefreshCw className="w-3.5 h-3.5" />
                                        Scan New
                                        <input
                                          type="file"
                                          accept="image/*"
                                          capture="environment"
                                          onChange={(e) => handleSetupQrImageUpload(e, 'register_scan')}
                                          className="hidden"
                                        />
                                      </label>
                                    </div>
                                  </>
                                ) : (
                                  <div className="py-5 text-center space-y-2">
                                    <QrCode className="w-10 h-10 text-[#929B9B] mx-auto" />
                                    <p className="text-xs text-[#929B9B]">
                                      No QR scanned yet. Scan any physical QR code (e.g. on your desk/wall) using camera or upload a QR image.
                                    </p>
                                  </div>
                                )}
                              </div>

                              {/* Live Camera Scan, Image Upload, Retest, & Printable QR Helper */}
                              <div className="md:col-span-7 space-y-3">
                                {setupCameraActive && (
                                  <div className="space-y-2">
                                    <video
                                      ref={setupVideoRef}
                                      muted
                                      playsInline
                                      className="w-full rounded-xl bg-black aspect-video object-cover border border-white/[0.18]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        stopSetupCamera();
                                        setQrSetupMode('idle');
                                      }}
                                      className="text-xs text-[#929B9B] hover:text-[#F5F7F7]"
                                    >
                                      Close Camera ({qrSetupMode === 'register_scan' ? 'Scanning to Link' : 'Retesting QR'})
                                    </button>
                                  </div>
                                )}

                                <div className="text-xs font-medium text-[#F5F7F7]">
                                  Step 1: Scan Your QR Code to Link This Alarm
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  <label className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.12] text-xs font-semibold text-[#F5F7F7] inline-flex items-center gap-1.5 cursor-pointer">
                                    <Camera className="w-3.5 h-3.5" />
                                    Open Phone Camera
                                    <input
                                      type="file"
                                      accept="image/*"
                                      capture="environment"
                                      onChange={(e) => handleSetupQrImageUpload(e, 'register_scan')}
                                      className="hidden"
                                    />
                                  </label>
                                  <label className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:border-white/[0.2] inline-flex items-center gap-1.5 cursor-pointer">
                                    <Upload className="w-3.5 h-3.5 text-[#929B9B]" />
                                    Upload QR Image
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={(e) => handleSetupQrImageUpload(e, 'register_scan')}
                                      className="hidden"
                                    />
                                  </label>
                                  {supportsCameraQr && (
                                    <button
                                      type="button"
                                      onClick={() => startSetupQrCamera('register_scan')}
                                      className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-[11px] font-medium text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center gap-1.5"
                                    >
                                      <Camera className="w-3.5 h-3.5" />
                                      In-App Scan
                                    </button>
                                  )}
                                </div>

                                {editingAlarm.qrSetupCompleted && (
                                  <div className="pt-2 border-t border-white/[0.06] space-y-2">
                                    <div className="text-xs font-medium text-[#F5F7F7]">
                                      Step 2: Retest Linked QR Before Saving
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      <label className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.12] text-xs font-semibold text-[#F5F7F7] inline-flex items-center gap-1.5 cursor-pointer">
                                        <Camera className="w-3.5 h-3.5" />
                                        Retest (Phone Camera)
                                        <input
                                          type="file"
                                          accept="image/*"
                                          capture="environment"
                                          onChange={(e) => handleSetupQrImageUpload(e, 'retest_scan')}
                                          className="hidden"
                                        />
                                      </label>
                                      <label className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.12] text-xs font-semibold text-[#F5F7F7] inline-flex items-center gap-1.5 cursor-pointer">
                                        <Upload className="w-3.5 h-3.5" />
                                        Upload Image
                                        <input
                                          type="file"
                                          accept="image/*"
                                          onChange={(e) => handleSetupQrImageUpload(e, 'retest_scan')}
                                          className="hidden"
                                        />
                                      </label>
                                      {supportsCameraQr && (
                                        <button
                                          type="button"
                                          onClick={() => startSetupQrCamera('retest_scan')}
                                          className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-[11px] font-medium text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center gap-1.5"
                                        >
                                          <Camera className="w-3.5 h-3.5" />
                                          In-App Scan
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* Printable QR generator helper if user doesn't have one yet */}
                                <div className="pt-2 border-t border-white/[0.06] space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs text-[#929B9B]">
                                      Don&apos;t have a QR code yet?
                                    </span>
                                    <button
                                      type="button"
                                      onClick={handleGeneratePrintableQrHelper}
                                      className="text-xs font-semibold text-[#D6E0DF] hover:underline inline-flex items-center gap-1"
                                    >
                                      <QrCode className="w-3.5 h-3.5" />
                                      Generate Printable QR
                                    </button>
                                  </div>

                                  {generatedPrintableQrUrl && (
                                    <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-[#0D1012] border border-white/[0.08]">
                                      <img
                                        src={generatedPrintableQrUrl}
                                        alt="Printable LEARVEXA QR"
                                        className="w-20 h-20 rounded-md shrink-0"
                                      />
                                      <div className="space-y-1.5 text-xs flex-1 min-w-[160px]">
                                        <div className="text-[#F5F7F7] font-medium">
                                          Download/print this QR and scan it, or link directly:
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleDownloadQrPng(
                                                generatedPrintableQrUrl,
                                                `learvexa-printable-qr-${editingAlarm.id}.png`
                                              )
                                            }
                                            className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.1] text-[#F5F7F7] inline-flex items-center gap-1"
                                          >
                                            <Download className="w-3 h-3" />
                                            Download PNG
                                          </button>
                                          <button
                                            type="button"
                                            onClick={handleUseGeneratedQrDirectly}
                                            className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.12] text-[#F5F7F7] font-semibold"
                                          >
                                            Link This QR
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {qrSetupStatus && (
                                  <div
                                    className={`rounded-xl border px-3 py-2 text-xs ${
                                      qrSetupStatus.tone === 'success'
                                        ? 'bg-[#0D1012] border-white/[0.16] text-[#F5F7F7]'
                                        : qrSetupStatus.tone === 'error'
                                        ? 'bg-[#0D1012] border-red-500/40 text-red-400'
                                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                                    }`}
                                  >
                                    {qrSetupStatus.message}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Combined Challenge Order */}
                      {(() => {
                        const ordered = getEnabledChallengeOrder(editingAlarm);
                        if (ordered.length < 2) return null;
                        const moveChallenge = (idx: number, delta: -1 | 1) => {
                          const targetIdx = idx + delta;
                          if (targetIdx < 0 || targetIdx >= ordered.length) return;
                          const next = [...ordered];
                          const [moved] = next.splice(idx, 1);
                          next.splice(targetIdx, 0, moved);
                          setEditingAlarm({ ...editingAlarm, challengeOrder: next });
                        };
                        const labelMap: Record<AlarmChallengeKey, string> = {
                          math: 'Math',
                          memory: 'Memory',
                          typing: 'Typing',
                          shake: 'Shake',
                          step: 'Steps',
                          qr: 'QR Scan',
                        };
                        return (
                          <div className="pt-3 border-t border-white/[0.06] space-y-2">
                            <div className="text-xs font-medium text-[#929B9B]">
                              Combined Challenge Order
                            </div>
                            <div className="space-y-1.5">
                              {ordered.map((key, idx) => (
                                <div
                                  key={key}
                                  className="rounded-lg bg-[#121719] border border-white/[0.08] px-3 py-1.5 flex items-center justify-between text-xs"
                                >
                                  <span className="text-[#F5F7F7] font-medium">
                                    {idx + 1}. {labelMap[key]}
                                  </span>
                                  <div className="flex gap-1">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => moveChallenge(idx, -1)}
                                      className="w-7 h-7 rounded bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#929B9B] disabled:opacity-30"
                                    >
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === ordered.length - 1}
                                      onClick={() => moveChallenge(idx, 1)}
                                      className="w-7 h-7 rounded bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#929B9B] disabled:opacity-30"
                                    >
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          {/* 2. Ringtone Selector & Custom Alert Sound Library (Collapsible) */}
          <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowRingtoneSection((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
                  Ringtone
                </div>
                <div className="text-[11px] text-[#929B9B] truncate mt-0.5">
                  {editingAlarm.alertMode === 'vibration_only'
                    ? 'Vibration Only (Sound Muted)'
                    : (() => {
                        const info = getRingtoneInfo(
                          editingAlarm.soundId,
                          editingAlarm.customRingtoneName
                        );
                        return `${info.name} · ${info.categoryLabel}`;
                      })()}
                </div>
              </div>
              {showRingtoneSection ? (
                <ChevronUp className="w-4 h-4 text-[#929B9B] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#929B9B] shrink-0" />
              )}
            </button>
            {showRingtoneSection && (
          <div className="space-y-3.5 px-4 pb-4 pt-3 border-t border-white/[0.06]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-[#929B9B]">
                Copyright-free built-in tones · Deep-bass default ready
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {db.alarms.length > 1 && (
                  <button
                    type="button"
                    onClick={handleApplyToneToAllAlarms}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.08] text-[11px] font-medium text-[#F5F7F7] hover:border-[#00D68F]/50 whitespace-nowrap"
                  >
                    Apply to All ({db.alarms.length})
                  </button>
                )}
                <label className="min-h-[34px] px-3 rounded-lg bg-[#121719] border border-white/[0.1] text-[11px] font-medium text-[#00D68F] hover:bg-[#00D68F]/10 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  Add Audio
                  <input
                    type="file"
                    accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
                    onChange={handleUploadCustomRingtone}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
            {(customUploadStatus || applyAllToneStatus) && (
              <p className="text-xs text-[#00D68F]">
                {applyAllToneStatus || customUploadStatus}
              </p>
            )}

            {/* Simple 4-option Intensity Tabs: Hard | Medium | Soft | Custom */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#121719] border border-white/[0.06]">
              {CATEGORY_TABS.map((cat) => {
                const isActive = ringtoneCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setRingtoneCategory(cat.id)}
                    className={`min-h-[36px] px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-[#00D68F]/15 text-[#00D68F] font-semibold'
                        : 'text-[#929B9B] hover:text-[#F5F7F7]'
                    }`}
                  >
                    {cat.label}
                    {cat.id === 'custom' && customLibrary.length > 0 && (
                      <span className="ml-1 font-mono text-[10px] opacity-80">
                        {customLibrary.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Clean Category Tone Cards (3 per intensity) */}
            {ringtoneCategory !== 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {filteredCatalog.map((tone) => {
                  const selected = editingAlarm.soundId === tone.id;
                  const isPreviewing = previewingSoundId === tone.id;
                  return (
                    <div
                      key={tone.id}
                      className={`rounded-xl p-3 border flex items-center justify-between gap-2 transition-colors ${
                        selected
                          ? 'bg-[#00D68F]/10 border-[#00D68F]'
                          : 'bg-[#121719] border-white/[0.08] hover:border-white/[0.16]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setEditingAlarm({
                            ...editingAlarm,
                            soundId: tone.id,
                            alertMode: 'sound_vibration',
                          })
                        }
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="text-xs font-semibold text-[#F5F7F7] truncate">
                          {tone.name}
                        </div>
                        <div className="text-[11px] text-[#929B9B] truncate mt-0.5">
                          {tone.loudnessLabel}
                          {tone.isDefault ? ' · Default' : ''}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void handleTogglePreviewTone(tone.id);
                        }}
                        className="min-h-[36px] min-w-[36px] rounded-lg bg-[#0D1012] border border-white/[0.08] flex items-center justify-center shrink-0 text-[#00D68F]"
                        aria-label={`Preview ${tone.name}`}
                      >
                        {isPreviewing ? (
                          <Square className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Custom Alert Sound Library Manager */}
            {(ringtoneCategory === 'custom' || customLibrary.length > 0) && (
              <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Music className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
                    <span className="text-xs font-semibold text-[#F5F7F7]">
                      Custom Alert Sound Library
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[#929B9B]">
                    {customLibrary.length}{' '}
                    {customLibrary.length === 1 ? 'file' : 'files'} ·{' '}
                    {formatAudioFileSize(
                      customLibrary.reduce((sum, item) => sum + item.sizeBytes, 0)
                    )}{' '}
                    local
                  </span>
                </div>

                {customLibrary.length === 0 ? (
                  <p className="text-xs text-[#929B9B]">
                    No custom alert sounds saved yet. Upload MP3, WAV, OGG, M4A, or AAC files (up to 15 MB each) to build your private offline alarm library.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {customLibrary.map((item) => {
                      const isSelected =
                        editingAlarm.soundId === 'custom_audio' &&
                        editingAlarm.customRingtoneId === item.id;
                      const isPreviewing = previewingCustomId === item.id;
                      const isRenaming = renamingCustomId === item.id;
                      const isConfirmingDelete = confirmDeleteCustomId === item.id;

                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl p-2.5 border flex items-center justify-between gap-2 transition-colors ${
                            isSelected
                              ? 'bg-[#00D68F]/10 border-[#00D68F]'
                              : 'bg-[#121719] border-white/[0.06]'
                          }`}
                        >
                          {isRenaming ? (
                            <div className="flex items-center gap-1.5 flex-1 min-w-0">
                              <input
                                type="text"
                                value={renameCustomDraft}
                                onChange={(e) => setRenameCustomDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    void handleRenameCustomSound(item.id);
                                  } else if (e.key === 'Escape') {
                                    setRenamingCustomId(null);
                                  }
                                }}
                                autoFocus
                                maxLength={60}
                                aria-label="Rename custom sound"
                                className="flex-1 min-w-0 min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-[#00D68F]/50 text-xs text-[#F5F7F7] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void handleRenameCustomSound(item.id)}
                                className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] rounded-lg bg-[#00D68F] text-[#050607] flex items-center justify-center shrink-0"
                                aria-label="Save new name"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamingCustomId(null)}
                                className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] rounded-lg bg-[#0D1012] border border-white/[0.1] text-[#929B9B] flex items-center justify-center shrink-0"
                                aria-label="Cancel rename"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleSelectCustomRingtone(item)}
                                className="text-left min-w-0 flex-1"
                              >
                                <div className="text-xs font-semibold text-[#F5F7F7] truncate">
                                  {item.name}
                                </div>
                                <div className="text-[11px] font-mono tabular-nums text-[#929B9B] mt-0.5">
                                  {formatAudioFileSize(item.sizeBytes)} ·{' '}
                                  <span className={isSelected ? 'text-[#00D68F]' : ''}>
                                    {isSelected ? 'Active on alarm' : 'Tap to select'}
                                  </span>
                                </div>
                              </button>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {isConfirmingDelete ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteCustomSound(item.id)}
                                      className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-red-500/15 border border-red-500/40 text-[11px] font-semibold text-red-400"
                                    >
                                      Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteCustomId(null)}
                                      className="min-h-[40px] sm:min-h-[34px] px-2 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] text-[#929B9B]"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void handleTogglePreviewTone('custom_audio', {
                                          customRingtoneId: item.id,
                                        });
                                      }}
                                      className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] rounded-lg bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#00D68F]"
                                      aria-label={`Preview ${item.name}`}
                                    >
                                      {isPreviewing ? (
                                        <Square className="w-3.5 h-3.5" />
                                      ) : (
                                        <Play className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRenamingCustomId(item.id);
                                        setRenameCustomDraft(item.name);
                                        setConfirmDeleteCustomId(null);
                                      }}
                                      className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] rounded-lg bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
                                      aria-label={`Rename ${item.name}`}
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDeleteCustomId(item.id);
                                        setRenamingCustomId(null);
                                      }}
                                      className="min-h-[40px] sm:min-h-[34px] min-w-[40px] sm:min-w-[34px] rounded-lg bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#929B9B] hover:text-red-400"
                                      aria-label={`Delete ${item.name}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </>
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

          {/* 3. Alert Output / Volume / Vibration / Snooze / Advanced (Collapsible) */}
          <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAlertSection((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F5F7F7] flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-[#438BFF] shrink-0" />
                  Volume, Vibration &amp; Snooze
                </div>
                <div className="text-[11px] text-[#929B9B] truncate mt-0.5">
                  {editingAlarm.alertMode === 'vibration_only'
                    ? 'Vibration Only'
                    : `${editingAlarm.volumePercent ?? 90}% vol`}{' '}
                  · {editingAlarm.alertMode === 'vibration_only' || editingAlarm.vibration ? `Vib ${editingAlarm.vibrationMode ?? 'strong'}` : 'Vib Off'}
                  {' '}· {editingAlarm.snoozeEnabled === false ? 'Snooze Off' : `Snooze ${editingAlarm.snoozeMinutes ?? 5}m`}
                  {(editingAlarm.focusOnDismissMinutes ?? 0) > 0 ? ` · Focus ${editingAlarm.focusOnDismissMinutes}m` : ''}
                </div>
              </div>
              {showAlertSection ? (
                <ChevronUp className="w-4 h-4 text-[#929B9B] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#929B9B] shrink-0" />
              )}
            </button>
            {showAlertSection && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 px-4 pb-4 pt-3 border-t border-white/[0.06]">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#F5F7F7]">Alert Output Mode</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingAlarm({
                        ...editingAlarm,
                        alertMode: 'sound_vibration',
                      })
                    }
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 ${
                      (editingAlarm.alertMode ?? 'sound_vibration') === 'sound_vibration'
                        ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                        : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Sound + Vibration
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingAlarm({
                        ...editingAlarm,
                        alertMode: 'vibration_only',
                        vibration: true,
                      })
                    }
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 ${
                      editingAlarm.alertMode === 'vibration_only'
                        ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                        : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    Vibration Only
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-[#F5F7F7] font-medium">Alarm Volume</span>
                  <span className="font-mono tabular-nums text-[#00D68F] font-semibold">
                    {editingAlarm.alertMode === 'vibration_only'
                      ? 'Muted (Vibration Only)'
                      : `${editingAlarm.volumePercent ?? 90}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  disabled={editingAlarm.alertMode === 'vibration_only'}
                  value={editingAlarm.volumePercent ?? 90}
                  onChange={(e) =>
                    setEditingAlarm({
                      ...editingAlarm,
                      volumePercent: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#00D68F] disabled:opacity-40"
                />
                <label className="flex items-center justify-between gap-3 text-xs text-[#F5F7F7]">
                  <span>High-Volume Boost (Dynamic Compressor)</span>
                  <input
                    type="checkbox"
                    disabled={editingAlarm.alertMode === 'vibration_only'}
                    checked={editingAlarm.highVolumeBoost ?? true}
                    onChange={(e) =>
                      setEditingAlarm({
                        ...editingAlarm,
                        highVolumeBoost: e.target.checked,
                      })
                    }
                    className="accent-[#00D68F]"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 text-xs text-[#F5F7F7]">
                  <span>Gradual Volume Increase (15s ramp)</span>
                  <input
                    type="checkbox"
                    disabled={editingAlarm.alertMode === 'vibration_only'}
                    checked={editingAlarm.gradualVolume ?? false}
                    onChange={(e) =>
                      setEditingAlarm({
                        ...editingAlarm,
                        gradualVolume: e.target.checked,
                      })
                    }
                    className="accent-[#00D68F]"
                  />
                </label>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#F5F7F7]">
                    <Vibrate className="w-4 h-4 text-[#438BFF]" />
                    Vibration ON / OFF
                  </label>
                  <input
                    type="checkbox"
                    disabled={editingAlarm.alertMode === 'vibration_only'}
                    checked={
                      editingAlarm.alertMode === 'vibration_only'
                        ? true
                        : editingAlarm.vibration
                    }
                    onChange={(e) =>
                      setEditingAlarm({
                        ...editingAlarm,
                        vibration: e.target.checked,
                      })
                    }
                    className="accent-[#00D68F]"
                  />
                </div>

                {/* Strong / Continuous / Pulse Pattern Selector */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#929B9B]">
                    <span>Vibration Pattern</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleTestVibrationOnly(editingAlarm.vibrationMode ?? 'strong')
                      }
                      className="text-xs font-semibold text-[#438BFF] hover:underline inline-flex items-center gap-1"
                    >
                      <Vibrate className="w-3.5 h-3.5" />
                      Preview Vibration
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {VIBRATION_MODES.map((mode) => {
                      const active = (editingAlarm.vibrationMode ?? 'strong') === mode;
                      const disabled =
                        !editingAlarm.vibration &&
                        editingAlarm.alertMode !== 'vibration_only';
                      return (
                        <button
                          key={mode}
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            setEditingAlarm({ ...editingAlarm, vibrationMode: mode })
                          }
                          className={`min-h-[38px] px-2 rounded-lg text-[11px] font-semibold border capitalize disabled:opacity-40 ${
                            active
                              ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                              : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                          }`}
                        >
                          {mode}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#929B9B]">
                    {VIBRATION_PATTERN_SPECS[editingAlarm.vibrationMode ?? 'strong'].description}
                  </p>
                </div>

                <label className="flex items-center justify-between gap-3 text-xs text-[#F5F7F7]">
                  <span>Repeat ringtone until dismissed or snoozed</span>
                  <input
                    type="checkbox"
                    checked={editingAlarm.ringUntilAction !== false}
                    onChange={(e) =>
                      setEditingAlarm({
                        ...editingAlarm,
                        ringUntilAction: e.target.checked,
                      })
                    }
                    className="accent-[#00D68F]"
                  />
                </label>

                <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 text-[#F5F7F7]">
                    <input
                      type="checkbox"
                      checked={editingAlarm.snoozeEnabled !== false}
                      onChange={(e) =>
                        setEditingAlarm({
                          ...editingAlarm,
                          snoozeEnabled: e.target.checked,
                        })
                      }
                      className="accent-[#438BFF]"
                    />
                    Default Snooze
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {SNOOZE_OPTIONS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        disabled={editingAlarm.snoozeEnabled === false}
                        onClick={() =>
                          setEditingAlarm({ ...editingAlarm, snoozeMinutes: mins })
                        }
                        className={`min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg font-mono text-xs border disabled:opacity-40 ${
                          (editingAlarm.snoozeMinutes ?? 5) === mins
                            ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                            : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={60}
                      disabled={editingAlarm.snoozeEnabled === false}
                      value={editingAlarm.snoozeMinutes ?? 5}
                      onChange={(e) =>
                        setEditingAlarm({
                          ...editingAlarm,
                          snoozeMinutes: Math.max(1, Math.min(60, Number(e.target.value) || 5)),
                        })
                      }
                      title="Custom snooze minutes (1-60)"
                      className="w-16 min-h-[34px] rounded-lg bg-[#121719] border border-white/[0.1] px-2 font-mono text-xs text-[#F5F7F7] disabled:opacity-40"
                    />
                  </div>
                </div>

                {/* Gradual Volume After Snooze & Flashlight Alert */}
                <div className="pt-2 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label className="flex items-center gap-2 text-[#F5F7F7]">
                    <input
                      type="checkbox"
                      checked={editingAlarm.gradualAfterSnooze !== false}
                      onChange={(e) =>
                        setEditingAlarm({
                          ...editingAlarm,
                          gradualAfterSnooze: e.target.checked,
                        })
                      }
                      className="accent-[#00D68F]"
                    />
                    Gradual volume after snooze
                  </label>
                  <label className="flex items-center gap-2 text-[#F5F7F7]">
                    <input
                      type="checkbox"
                      checked={Boolean(editingAlarm.flashlightEnabled)}
                      onChange={(e) =>
                        setEditingAlarm({
                          ...editingAlarm,
                          flashlightEnabled: e.target.checked,
                        })
                      }
                      className="accent-amber-400"
                    />
                    <Flashlight className="w-3.5 h-3.5 text-amber-400" />
                    Flashlight alert (if supported)
                  </label>
                </div>

                {/* Max Snooze Limit + Wake-Up Check + Regain Auto-Focus */}
                <div className="pt-2 border-t border-white/[0.06] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#F5F7F7]">Max Snoozes</span>
                    <div className="flex gap-1.5">
                      {[0, 1, 2, 3].map((cap) => (
                        <button
                          key={cap}
                          type="button"
                          disabled={editingAlarm.snoozeEnabled === false}
                          onClick={() =>
                            setEditingAlarm({ ...editingAlarm, maxSnoozeCount: cap })
                          }
                          className={`min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg font-mono text-xs border disabled:opacity-40 ${
                            (editingAlarm.maxSnoozeCount ?? 0) === cap
                              ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                              : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                          }`}
                        >
                          {cap === 0 ? '∞' : cap}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#F5F7F7] inline-flex items-center gap-1.5">
                      <span>Wake-Up Check</span>
                      <ProBadge />
                    </span>
                    <div className="flex gap-1.5">
                      {([0, 2, 5] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setEditingAlarm({ ...editingAlarm, wakeUpCheckMinutes: m })
                          }
                          className={`min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg font-mono text-xs border ${
                            (editingAlarm.wakeUpCheckMinutes ?? 0) === m
                              ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                              : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                          }`}
                        >
                          {m === 0 ? 'Off' : `${m}m`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#F5F7F7]">Focus After Dismiss</span>
                    <div className="flex gap-1.5">
                      {([0, 25, 45, 60] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setEditingAlarm({ ...editingAlarm, focusOnDismissMinutes: m })
                          }
                          className={`min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg font-mono text-xs border ${
                            (editingAlarm.focusOnDismissMinutes ?? 0) === m
                              ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                              : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                          }`}
                        >
                          {m === 0 ? 'Off' : `${m}m`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            )}
          </div>

              </div>

              {/* Permanently Visible Pinned Bottom Save / Cancel Footer */}
              <div className="shrink-0 px-4 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#121719] border-t border-white/[0.1] space-y-2.5">
                {editorError && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/40 px-3.5 py-2 text-xs text-red-400">
                    {editorError}
                  </div>
                )}

                {duplicateWarning && (
                  <div className="rounded-xl bg-amber-500/12 border border-amber-500/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-amber-300 font-medium flex-1 min-w-[200px]">
                      {duplicateWarning}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setDuplicateWarning(null)}
                        className="min-h-[36px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-[#F5F7F7]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveEditorAlarm(true)}
                        className="min-h-[36px] px-3 rounded-lg bg-amber-400 text-[#050607] font-semibold"
                      >
                        Save Anyway
                      </button>
                    </div>
                  </div>
                )}

                {showDiscardConfirm && (
                  <div className="rounded-xl bg-amber-500/12 border border-amber-500/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-amber-300 font-medium">
                      Discard unsaved alarm changes?
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowDiscardConfirm(false)}
                        className="min-h-[36px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-[#F5F7F7]"
                      >
                        Keep Editing
                      </button>
                      <button
                        type="button"
                        onClick={forceCloseEditor}
                        className="min-h-[36px] px-3 rounded-lg bg-red-500/20 border border-red-500/40 text-red-300 font-semibold"
                      >
                        Discard
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={requestCloseEditor}
                    className="min-h-[44px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveEditorAlarm(false)}
                    className="min-h-[44px] flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-lg shadow-[#00D68F]/15"
                  >
                    <Check className="w-4 h-4" />
                    Save Alarm
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Main Alarm List & Collapsible History */}
      <div className="space-y-4">
        {supportsCameraQr && cameraPermissionState !== 'granted' && (
          <div className="rounded-xl bg-[#121719] border border-white/[0.08] px-4 py-3 flex items-center justify-between gap-3 text-xs">
            <span className="inline-flex items-center gap-2 text-[#F5F7F7] font-medium">
              <Camera className="w-4 h-4 text-[#438BFF] shrink-0" />
              Allow camera for QR alarms
            </span>
            <button
              type="button"
              onClick={handleRequestCameraPermissionCheck}
              className="min-h-[40px] sm:min-h-[34px] px-3.5 rounded-lg bg-[#438BFF]/15 border border-[#438BFF]/40 text-[#438BFF] font-semibold shrink-0"
            >
              Allow
            </button>
          </div>
        )}
        <div className="space-y-4">
          {db.alarms.length === 0 ? (
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-8 text-center space-y-3">
              <p className="text-sm font-medium text-[#F5F7F7]">No alarms yet</p>
              <p className="text-xs text-[#929B9B]">
                Tap New Alarm to set a wake-up or study reminder.
              </p>
              <button
                type="button"
                onClick={() => handleNewAlarm()}
                className="min-h-[44px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Create First Alarm
              </button>
            </div>
          ) : (
            db.alarms.map((alarm) => {
              const toneInfo = getRingtoneInfo(alarm.soundId, alarm.customRingtoneName);
              const isQr = resolveAlarmDismissMethod(alarm) === 'qr';
              const extraChallenges = [
                alarm.enableMathChallenge && 'Math',
                alarm.enableMemoryChallenge &&
                  (alarm.memoryMode === 'symbols' ? 'Memory (Symbols)' : 'Memory'),
                alarm.enableTypingChallenge && 'Typing',
                alarm.enableShakeChallenge && `Shake ${alarm.shakeTargetCount ?? 20}x`,
                alarm.enableStepChallenge && `Steps ${alarm.stepTargetCount ?? 20}`,
              ]
                .filter(Boolean)
                .join(' + ');

              const dismissSummary = isQr
                ? extraChallenges
                  ? `${extraChallenges} + QR`
                  : 'QR Scan'
                : extraChallenges || 'Normal';

              const vibLabel =
                alarm.alertMode === 'vibration_only'
                  ? `Vibration (${alarm.vibrationMode ?? 'strong'})`
                  : alarm.vibration
                  ? `${alarm.vibrationMode ?? 'strong'} vib`
                  : 'Sound only';

              return (
                <div
                  key={alarm.id}
                  className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-3 flex-wrap">
                      <span className="text-3xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                        {alarm.time}
                      </span>
                      <span className="text-[11px] font-mono font-semibold text-[#929B9B]">
                        {Number((alarm.time || '00:00').split(':')[0]) < 12 ? 'AM' : 'PM'}
                      </span>
                      <span className="text-sm font-semibold text-[#F5F7F7] truncate">
                        {alarm.label}
                      </span>
                      {alarm.category && (
                        <span className="text-[11px] font-medium text-[#00D68F]/90">
                          {getAlarmCategoryLabel(alarm.category)}
                        </span>
                      )}
                      {alarm.customDate && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-amber-400">
                          <Calendar className="w-3 h-3" />
                          {alarm.customDate}
                        </span>
                      )}
                      {isQr && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00D68F]">
                          <QrCode className="w-3.5 h-3.5" />
                          QR
                        </span>
                      )}
                      {alarm.flashlightEnabled && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400">
                          <Flashlight className="w-3 h-3" />
                        </span>
                      )}
                      {(alarm.focusOnDismissMinutes ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#438BFF]">
                          <Target className="w-3 h-3" />
                          {alarm.focusOnDismissMinutes}m Focus
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-[#929B9B]">
                      {alarm.customDate ? alarm.customDate : formatRepeatSchedule(alarm.repeatDays)} ·{' '}
                      {alarm.alertMode === 'vibration_only' ? 'Muted' : `${toneInfo.name} (${alarm.volumePercent ?? 90}%)`}{' '}
                      · <span className="capitalize">{vibLabel}</span> ·{' '}
                      {alarm.snoozeEnabled !== false
                        ? `Snooze ${alarm.snoozeMinutes ?? 5}m${alarm.maxSnoozeCount ? ` (×${alarm.maxSnoozeCount})` : ''}`
                        : 'No Snooze'}{' '}
                      · {dismissSummary}
                      {(alarm.wakeUpCheckMinutes ?? 0) > 0
                        ? ` · Check ${alarm.wakeUpCheckMinutes}m`
                        : ''}
                    </p>
                    {alarm.notes?.trim() && (
                      <p className="mt-1 text-[11px] text-[#929B9B]/85 truncate">
                        Note: {alarm.notes.trim()}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {onPreviewAlarm && (
                      <button
                        type="button"
                        onClick={() => onPreviewAlarm(alarm)}
                        aria-label={`Preview ${alarm.label}`}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#D6E0DF] hover:text-[#00D68F] hover:border-[#00D68F]/40 inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Preview
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSelectEditAlarm(alarm)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!alarm.enabled && alarm.customDate) {
                          const customMs = parseCustomDateTriggerMs(alarm.customDate, alarm.time);
                          if (customMs !== null && customMs <= Date.now() + 1000) {
                            handleSelectEditAlarm(alarm);
                            setEditorError(
                              'Selected custom date & time is in the past. Choose a future time or clear Custom Date.'
                            );
                            return;
                          }
                        }
                        onSaveAlarm({ ...alarm, enabled: !alarm.enabled });
                      }}
                      className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        alarm.enabled
                          ? 'bg-[#00D68F]/15 text-[#00D68F] border border-[#00D68F]/40'
                          : 'bg-[#0D1012] text-[#929B9B] border border-white/[0.08]'
                      }`}
                    >
                      {alarm.enabled ? 'ON' : 'OFF'}
                    </button>
                    {confirmDeleteAlarmId === alarm.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteAlarmId(null);
                            onDeleteAlarm(alarm.id);
                          }}
                          className="min-h-[44px] px-3 rounded-xl bg-red-500/20 border border-red-500/45 text-xs font-semibold text-red-400"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAlarmId(null)}
                          className="min-h-[44px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#929B9B]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAlarmId(alarm.id)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-red-400"
                        aria-label="Delete alarm"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {/* Collapsible Alarm History & Missed Records */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowHistorySection((v) => !v)}
              className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
            >
              <span className="text-sm font-semibold text-[#F5F7F7]">
                Alarm History
                <span className="ml-2 text-xs font-normal text-[#929B9B]">
                  {visibleHistory.length} · Last 30 days
                </span>
              </span>
              {showHistorySection ? (
                <ChevronUp className="w-4 h-4 text-[#929B9B] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#929B9B] shrink-0" />
              )}
            </button>
            {showHistorySection && (
              <div className="px-5 pb-4 border-t border-white/[0.06]">
                {visibleHistory.length === 0 ? (
                  <p className="text-xs text-[#929B9B] pt-3">No alarm triggers recorded yet.</p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {visibleHistory.slice(0, 12).map((h) => {
                      const outcomeLabel =
                        h.outcome === 'completed'
                          ? 'Dismissed'
                          : h.outcome === 'snoozed'
                          ? `Snoozed (${h.snoozedMinutes ?? 5}m)`
                          : h.outcome === 'missed'
                          ? 'Missed'
                          : 'Emergency Stop';
                      const outcomeColor =
                        h.outcome === 'completed'
                          ? 'text-[#00D68F]'
                          : h.outcome === 'snoozed'
                          ? 'text-[#438BFF]'
                          : h.outcome === 'missed'
                          ? 'text-red-400'
                          : 'text-amber-400';

                      return (
                        <div key={h.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#F5F7F7] truncate">
                              {h.alarmLabel}
                            </p>
                            <p className="text-[#929B9B] mt-0.5 font-mono tabular-nums">
                              {new Date(h.triggeredAt).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                              {h.mathScore && h.mathScore !== 'None' ? ` · ${h.mathScore}` : ''}
                              {h.qrVerified ? ' · QR Verified' : ''}
                            </p>
                          </div>
                          <span className={`font-semibold shrink-0 ${outcomeColor}`}>
                            {outcomeLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
        </>
      )}

      {/* Floating + Add Alarm CTA for quick one-thumb access */}
      {alarmViewTab === 'alarms' && !editingAlarm && !ringingAlarm && (
        <button
          type="button"
          onClick={() => handleNewAlarm()}
          aria-label="Add Alarm"
          className="fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:right-6 md:bottom-6 z-30 min-h-[48px] px-4 rounded-2xl bg-[#00D68F] text-[#050607] text-xs font-bold shadow-xl shadow-[#00D68F]/25 hover:bg-[#00C07F] active:scale-95 transition-all inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>ADD ALARM</span>
        </button>
      )}
    </div>
  );
};
