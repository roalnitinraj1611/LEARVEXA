import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Info,
  Music,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Square,
  Trash2,
  Upload,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AlarmAlertMode,
  AlarmConfiguration,
  AlarmDismissMethod,
  AlarmHistory,
  AlarmRingtoneCategory,
  AlarmSoundId,
  AlarmVibrationMode,
  AppDatabaseState,
  ChallengeDifficulty,
  DayOfWeek,
  NavSection,
  SnoozeMinutesOption,
} from '../../core/types';
import {
  ALARM_RINGTONE_CATALOG,
  VIBRATION_PATTERN_SPECS,
  alarmAudioEngine,
  getRingtoneInfo,
} from '../../core/alarmAudioEngine';
import {
  ALARM_LABEL_PRESETS,
  formatRepeatSchedule,
  generateSecureQrToken,
  getNextAlarmOccurrence,
  maskQrTokenForDisplay,
  resolveAlarmDismissMethod,
  verifyScannedQrPayload,
} from '../../core/alarmUtils';
import {
  checkNativeNotificationPermission,
  isNativeCapacitor,
  openFullScreenIntentSettings,
  requestIgnoreBatteryOptimizations,
  requestNativeNotificationPermission,
  scheduleTestAlarmNotification,
} from '../../core/nativeNotifications';
import {
  deleteCustomRingtoneBlob,
  getTodayDateStr,
  saveCustomRingtoneBlob,
} from '../../core/storage';

interface SnoozedAlarmItem {
  alarmId: string;
  alarmLabel: string;
  wakeAtMs: number;
  snoozeMinutes: number;
}

interface SmartAlarmViewProps {
  db: AppDatabaseState;
  ringingAlarm: AlarmConfiguration | null;
  snoozedAlarms?: SnoozedAlarmItem[];
  onTriggerTestAlarm: (alarm: AlarmConfiguration) => void;
  onSnoozeAlarm: (alarm: AlarmConfiguration, minutes: SnoozeMinutesOption) => void;
  onCancelSnooze?: (alarmId: string) => void;
  onDismissAlarm: (historyEntry: Omit<AlarmHistory, 'id'>) => void;
  onSaveAlarm: (alarm: AlarmConfiguration) => void;
  onDeleteAlarm: (alarmId: string) => void;
  onNavigate?: (section: NavSection) => void;
}

const ALL_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SNOOZE_OPTIONS: SnoozeMinutesOption[] = [5, 10, 15];
const VIBRATION_MODES: AlarmVibrationMode[] = ['strong', 'continuous', 'pulse'];

const CATEGORY_TABS: Array<{ id: 'all' | AlarmRingtoneCategory; label: string }> = [
  { id: 'all', label: 'All Tones' },
  { id: 'traditional', label: 'Traditional' },
  { id: 'digital', label: 'Digital' },
  { id: 'bell', label: 'Bell' },
  { id: 'electronic', label: 'Electronic' },
  { id: 'nature', label: 'Nature' },
  { id: 'custom', label: 'Custom' },
];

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

export const SmartAlarmView: React.FC<SmartAlarmViewProps> = ({
  db,
  ringingAlarm,
  snoozedAlarms = [],
  onTriggerTestAlarm,
  onSnoozeAlarm,
  onCancelSnooze,
  onDismissAlarm,
  onSaveAlarm,
  onDeleteAlarm,
}) => {
  const [editingAlarm, setEditingAlarm] = useState<AlarmConfiguration | null>(null);
  const [ringtoneCategory, setRingtoneCategory] = useState<'all' | AlarmRingtoneCategory>('all');
  const [previewingSoundId, setPreviewingSoundId] = useState<AlarmSoundId | null>(null);
  const [customUploadStatus, setCustomUploadStatus] = useState('');
  const [hardwareTestFeedback, setHardwareTestFeedback] = useState('');
  const [editorError, setEditorError] = useState('');
  const [dismissSuccessBanner, setDismissSuccessBanner] = useState('');
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    if (isNativeCapacitor()) return 'default';
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });
  useEffect(() => {
    if (!isNativeCapacitor()) return;
    void checkNativeNotificationPermission().then((res) => {
      setNotifPermission(res);
    });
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
  const [flowStep, setFlowStep] = useState<'ringing' | 'math' | 'memory' | 'qr'>('ringing');
  const [triggeredAtIso, setTriggeredAtIso] = useState('');
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [mathQuestions, setMathQuestions] = useState<MathQuestion[]>([]);
  const [mathIdx, setMathIdx] = useState(0);
  const [mathInput, setMathInput] = useState('');
  const [mathError, setMathError] = useState('');

  const [memoryRound, setMemoryRound] = useState(1);
  const [memorySeq, setMemorySeq] = useState('');
  const [memoryVisible, setMemoryVisible] = useState(true);
  const [memoryInput, setMemoryInput] = useState('');
  const [memoryError, setMemoryError] = useState('');

  const [qrStatusTone, setQrStatusTone] = useState<'neutral' | 'error' | 'success'>('neutral');
  const [qrStatusMsg, setQrStatusMsg] = useState('');
  const [cameraPermissionDenied, setCameraPermissionDenied] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ringStreamRef = useRef<MediaStream | null>(null);
  const ringScanActiveRef = useRef(false);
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

  // Stop playback & cameras on unmount
  useEffect(() => {
    return () => {
      alarmAudioEngine.stopAll();
      stopRingCamera();
      stopSetupCamera();
    };
  }, []);

  const stopSetupCamera = () => {
    setupScanActiveRef.current = false;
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
    ringScanActiveRef.current = false;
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
    let wakeLockSentinel: { release?: () => Promise<void> } | null = null;
    let missTimeout: number | null = null;
    let autoCamTimeout: number | null = null;

    if (ringingAlarm) {
      const isQrOnlyDismiss =
        resolveAlarmDismissMethod(ringingAlarm) === 'qr' &&
        !ringingAlarm.enableMathChallenge &&
        !ringingAlarm.enableMemoryChallenge;

      setTriggeredAtIso(new Date().toISOString());
      setFlowStep(isQrOnlyDismiss ? 'qr' : 'ringing');
      setMathQuestions(generateMathQuestions(ringingAlarm.difficulty));
      setMathIdx(0);
      setMathInput('');
      setMathError('');
      setMemoryRound(1);
      setMemoryError('');
      setQrStatusMsg(
        isQrOnlyDismiss
          ? 'Alarm is ringing! Scan your registered QR code to silence and dismiss.'
          : ''
      );
      setQrStatusTone('neutral');
      setCameraPermissionDenied(false);
      setPreviewingSoundId(null);

      if (isQrOnlyDismiss && supportsCameraQr) {
        autoCamTimeout = window.setTimeout(() => {
          startQrCamera();
        }, 120);
      }

      alarmAudioEngine
        .startPlayback({
          soundId: ringingAlarm.soundId,
          volumePercent: ringingAlarm.volumePercent ?? 90,
          highVolumeBoost: ringingAlarm.highVolumeBoost ?? true,
          gradualVolume: ringingAlarm.gradualVolume ?? false,
          vibration: ringingAlarm.vibration,
          vibrationMode: ringingAlarm.vibrationMode ?? 'strong',
          alertMode: ringingAlarm.alertMode ?? 'sound_vibration',
          customRingtoneId: ringingAlarm.customRingtoneId,
          loop: ringingAlarm.ringUntilAction !== false,
        })
        .then((res) => {
          setAutoplayBlocked(res.blockedByAutoplay);
        });

      const navAny = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (navAny.wakeLock) {
        navAny.wakeLock
          .request('screen')
          .then((sentinel) => {
            wakeLockSentinel = sentinel;
          })
          .catch(() => {});
      }

      missTimeout = window.setTimeout(() => {
        alarmAudioEngine.stopAll();
        stopRingCamera();
        onDismissAlarm({
          alarmId: ringingAlarm.id,
          alarmLabel: ringingAlarm.label,
          triggeredAt: new Date(Date.now() - 180_000).toISOString(),
          dismissedAt: new Date().toISOString(),
          triggeredDate: getTodayDateStr(),
          mathScore: 'Missed',
          memoryLevelReached: 0,
          qrVerified: false,
          outcome: 'missed',
        });
      }, 180_000);
    } else {
      alarmAudioEngine.stopAll();
      setAutoplayBlocked(false);
      stopRingCamera();
    }

    return () => {
      if (autoCamTimeout !== null) clearTimeout(autoCamTimeout);
      if (missTimeout !== null) clearTimeout(missTimeout);
      if (wakeLockSentinel?.release) {
        wakeLockSentinel.release().catch(() => {});
      }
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
    if (previewingSoundId === soundId) {
      alarmAudioEngine.stopAll();
      setPreviewingSoundId(null);
      return;
    }
    setPreviewingSoundId(soundId);
    await alarmAudioEngine.preview({
      soundId,
      volumePercent: opts?.volumePercent ?? editingAlarm?.volumePercent ?? 90,
      highVolumeBoost: opts?.highVolumeBoost ?? editingAlarm?.highVolumeBoost ?? true,
      vibration: opts?.vibration ?? editingAlarm?.vibration ?? true,
      vibrationMode: opts?.vibrationMode ?? editingAlarm?.vibrationMode ?? 'strong',
      alertMode: 'sound_vibration',
      customRingtoneId: opts?.customRingtoneId ?? editingAlarm?.customRingtoneId,
    });
    window.setTimeout(() => {
      setPreviewingSoundId((curr) => (curr === soundId ? null : curr));
    }, 1800);
  };

  const handleTestVibrationOnly = (mode: AlarmVibrationMode) => {
    const ok = alarmAudioEngine.testVibration(mode, 2400);
    const label = VIBRATION_PATTERN_SPECS[mode].label;
    setHardwareTestFeedback(
      ok
        ? `${label} pattern triggered on device.`
        : supportsVibration
        ? `${label} dispatched (if you feel nothing, turn ON vibration in Android Sound/DND settings).`
        : `${label} selected, but this desktop browser does not expose hardware vibration.`
    );
  };

  const handleUploadCustomRingtone = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingAlarm) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|aac)$/i.test(file.name)) {
      setCustomUploadStatus('Please select a valid audio file (.mp3, .wav, .ogg, .m4a).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setCustomUploadStatus('Audio file exceeds 15 MB local limit.');
      return;
    }

    try {
      const data = await file.arrayBuffer();
      const ringtoneId = `rt_${Date.now()}`;
      if (editingAlarm.customRingtoneId) {
        await deleteCustomRingtoneBlob(editingAlarm.customRingtoneId).catch(() => {});
      }
      await saveCustomRingtoneBlob({
        id: ringtoneId,
        name: file.name,
        mimeType: file.type || 'audio/mpeg',
        data,
      });
      setEditingAlarm({
        ...editingAlarm,
        soundId: 'custom_audio',
        customRingtoneId: ringtoneId,
        customRingtoneName: file.name,
      });
      setCustomUploadStatus(`Saved locally: ${file.name}`);
    } catch {
      setCustomUploadStatus('Could not store audio file locally.');
    }
    e.target.value = '';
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
      message: 'Generated QR linked to this alarm. Download/print it and test with Retest QR.',
    });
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
      setCameraPermissionState('granted');
      setupStreamRef.current = stream;
      setupScanActiveRef.current = true;
      setSetupCameraActive(true);

      setTimeout(() => {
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
        requestAnimationFrame(scanFrame);
      };
      requestAnimationFrame(scanFrame);
    } catch {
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
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height);
        const scannedValue = decoded?.data?.trim() || '';
        if (!scannedValue) {
          setQrSetupStatus({
            tone: 'error',
            message: 'No readable QR code found in the selected image.',
          });
          return;
        }
        if (purpose === 'register_scan') {
          setEditingAlarm({
            ...editingAlarm,
            dismissMethod: 'qr',
            challengesEnabled: true,
            enableQrChallenge: true,
            registeredQrPayload: scannedValue,
            qrSetupCompleted: true,
          });
          setQrSetupMode('idle');
          setEditorError('');
          setQrSetupStatus({
            tone: 'success',
            message: 'QR image decoded and linked safely to this alarm.',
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
              message: 'Retest Passed! Uploaded QR matches this alarm.',
            });
          } else {
            setQrSetupStatus({
              tone: 'error',
              message: 'Retest Failed: Uploaded QR does not match this alarm.',
            });
          }
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  // ============================================================================
  // RINGING FLOW + QR DISMISS VERIFICATION (KEEP SOUND & VIBRATION ACTIVE!)
  // ============================================================================
  const finishAlarmFlow = (outcome: AlarmHistory['outcome']) => {
    if (!ringingAlarm) return;
    const isQrAlarm = resolveAlarmDismissMethod(ringingAlarm) === 'qr';
    alarmAudioEngine.stopAll();
    stopRingCamera();
    if (outcome === 'completed') {
      setDismissSuccessBanner(
        isQrAlarm
          ? `"${ringingAlarm.label}" dismissed — QR verified and logged in History.`
          : `"${ringingAlarm.label}" dismissed and logged in History.`
      );
    } else if (outcome === 'emergency_dismissed') {
      setDismissSuccessBanner(`"${ringingAlarm.label}" stopped via Emergency Recovery.`);
    }
    onDismissAlarm({
      alarmId: ringingAlarm.id,
      alarmLabel: ringingAlarm.label,
      triggeredAt: triggeredAtIso || new Date().toISOString(),
      dismissedAt: new Date().toISOString(),
      triggeredDate: getTodayDateStr(),
      mathScore: ringingAlarm.enableMathChallenge ? '3/3' : 'None',
      memoryLevelReached: ringingAlarm.enableMemoryChallenge ? memoryRound : 0,
      qrVerified: isQrAlarm && outcome === 'completed',
      outcome,
    });
  };

  const advanceFromStop = () => {
    if (!ringingAlarm) return;
    const isQrAlarm = resolveAlarmDismissMethod(ringingAlarm) === 'qr';

    if (ringingAlarm.challengesEnabled && ringingAlarm.enableMathChallenge) {
      setFlowStep('math');
      return;
    }
    if (ringingAlarm.challengesEnabled && ringingAlarm.enableMemoryChallenge) {
      startMemoryRound(1, ringingAlarm.difficulty);
      setFlowStep('memory');
      return;
    }
    if (isQrAlarm) {
      setFlowStep('qr');
      setQrStatusTone('neutral');
      setQrStatusMsg('Scan the QR code registered for this alarm. Sound & vibration stay ON.');
      startQrCamera();
      return;
    }
    finishAlarmFlow('completed');
  };

  const startMemoryRound = (round: number, difficulty: ChallengeDifficulty) => {
    const baseLen = difficulty === 'Easy' ? 4 : difficulty === 'Medium' ? 5 : 6;
    const seq = generateMemorySequence(baseLen + (round - 1));
    setMemorySeq(seq);
    setMemoryVisible(true);
    setMemoryInput('');
    setMemoryError('');
    setTimeout(() => setMemoryVisible(false), 2800);
  };

  const handleSubmitMath = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ringingAlarm) return;
    const current = mathQuestions[mathIdx];
    const isQrAlarm = resolveAlarmDismissMethod(ringingAlarm) === 'qr';

    if (Number(mathInput.trim()) === current.answer) {
      setMathError('');
      setMathInput('');
      if (mathIdx + 1 < mathQuestions.length) {
        setMathIdx(mathIdx + 1);
      } else if (ringingAlarm.enableMemoryChallenge) {
        startMemoryRound(1, ringingAlarm.difficulty);
        setFlowStep('memory');
      } else if (isQrAlarm) {
        setFlowStep('qr');
        setQrStatusTone('neutral');
        setQrStatusMsg('Now scan your registered QR code to silence the alarm.');
        startQrCamera();
      } else {
        finishAlarmFlow('completed');
      }
    } else {
      setMathError('Incorrect answer. Check the arithmetic and try again.');
    }
  };

  const handleSubmitMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ringingAlarm) return;
    const isQrAlarm = resolveAlarmDismissMethod(ringingAlarm) === 'qr';

    if (memoryInput.trim() === memorySeq) {
      setMemoryError('');
      if (memoryRound < 2) {
        setMemoryRound(2);
        startMemoryRound(2, ringingAlarm.difficulty);
      } else if (isQrAlarm) {
        setFlowStep('qr');
        setQrStatusTone('neutral');
        setQrStatusMsg('Now scan your registered QR code to silence the alarm.');
        startQrCamera();
      } else {
        finishAlarmFlow('completed');
      }
    } else {
      setMemoryError('Sequence mismatch. Watch carefully and reproduce the digits.');
      startMemoryRound(memoryRound, ringingAlarm.difficulty);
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
    setCameraPermissionDenied(false);
    setQrStatusTone('neutral');
    setQrStatusMsg('Requesting camera access... Alarm keeps ringing until valid QR match.');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      setCameraPermissionState('granted');
      ringStreamRef.current = stream;
      ringScanActiveRef.current = true;
      setCameraActive(true);
      setQrStatusTone('neutral');
      setQrStatusMsg('Point camera at the QR code linked to this alarm...');

      setTimeout(() => {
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
        requestAnimationFrame(scanLoop);
      };
      requestAnimationFrame(scanLoop);
    } catch {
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
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height);
        if (
          decoded &&
          verifyScannedQrPayload(decoded.data, ringingAlarm.registeredQrPayload)
        ) {
          finishAlarmFlow('completed');
        } else {
          setQrStatusTone('error');
          setQrStatusMsg(
            decoded
              ? 'Wrong QR code scanned — alarm continues ringing. Select the QR image linked to this alarm.'
              : 'No valid QR code detected in this image. Alarm continues ringing.'
          );
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleNewAlarm = () => {
    stopSetupCamera();
    setCustomUploadStatus('');
    setEditorError('');
    setQrSetupStatus(null);
    setQrSetupMode('idle');
    setQrSetupOpen(false);
    setEditingAlarm({
      id: `alm_${Date.now()}`,
      label: 'Wake Up',
      time: '06:00',
      enabled: true,
      repeatDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      dismissMethod: 'normal',
      challengesEnabled: false,
      enableMathChallenge: false,
      enableMemoryChallenge: false,
      enableQrChallenge: false,
      difficulty: 'Medium',
      soundId: 'classic_twin_bell',
      vibration: true,
      vibrationMode: 'strong',
      alertMode: 'sound_vibration',
      volumePercent: 95,
      highVolumeBoost: true,
      gradualVolume: true,
      snoozeEnabled: true,
      snoozeMinutes: 5,
      ringUntilAction: true,
      backupAlarmEnabled: true,
      backupDelayMinutes: 5,
      registeredQrPayload: '',
      qrSetupCompleted: false,
    });
    setGeneratedPrintableQrToken('');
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
    setEditingAlarm({
      ...alarm,
      dismissMethod: method,
      vibrationMode: alarm.vibrationMode ?? 'strong',
      alertMode: alarm.alertMode ?? 'sound_vibration',
      registeredQrPayload: alarm.registeredQrPayload || '',
      qrSetupCompleted:
        alarm.qrSetupCompleted ??
        Boolean(alarm.registeredQrPayload && alarm.registeredQrPayload.trim().length > 0),
    });
  };

  const handleSaveEditorAlarm = () => {
    if (!editingAlarm) return;
    const isQr = editingAlarm.dismissMethod === 'qr';
    if (isQr && (!editingAlarm.registeredQrPayload.trim() || !editingAlarm.qrSetupCompleted)) {
      setQrSetupOpen(true);
      setEditorError(
        'QR Scan Required: Click "Scan & Set My QR Code" to scan your QR code (or link a QR image) before saving.'
      );
      return;
    }

    const normalized: AlarmConfiguration = {
      ...editingAlarm,
      label: editingAlarm.label.trim() || 'Smart Alarm',
      enableQrChallenge: isQr,
      challengesEnabled:
        isQr || editingAlarm.enableMathChallenge || editingAlarm.enableMemoryChallenge,
      vibration:
        editingAlarm.alertMode === 'vibration_only' ? true : editingAlarm.vibration,
    };

    alarmAudioEngine.stopAll();
    stopSetupCamera();
    setPreviewingSoundId(null);
    onSaveAlarm(normalized);
    setEditingAlarm(null);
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

  const handleRunHardwareSelfTest = async () => {
    const mode: AlarmVibrationMode = 'strong';
    const vibrated = alarmAudioEngine.testVibration(mode, 2200);
    await alarmAudioEngine.preview({
      soundId: 'urgent_beacon',
      volumePercent: 95,
      highVolumeBoost: true,
      vibration: true,
      vibrationMode: mode,
      alertMode: 'sound_vibration',
    });
    setHardwareTestFeedback(
      `Loud ringtone played at 95% with boost. Strong Vibration ${
        vibrated
          ? 'triggered on device.'
          : supportsVibration
          ? 'dispatched (verify Android vibration/DND settings).'
          : 'not supported in this desktop browser.'
      }`
    );
  };

  const visibleHistory = db.preferences.showSampleBaseline
    ? db.alarmHistory
    : db.alarmHistory.filter((h) => !h.isSampleData);

  const nextOccurrence = useMemo(
    () => getNextAlarmOccurrence(db.alarms, now),
    [db.alarms, now]
  );

  const filteredCatalog = useMemo(() => {
    if (ringtoneCategory === 'all') return ALARM_RINGTONE_CATALOG;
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
      <div className="alarm-backdrop-enter fixed inset-0 z-[120] bg-[#050607] text-[#F5F7F7] flex flex-col justify-between p-5 sm:p-10 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto">
        {/* Top Alarm Header */}
        <div className="alarm-card-enter flex items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="min-w-0">
            <p className="text-xs text-[#00D68F] font-semibold inline-flex items-center gap-2">
              <span className="relative inline-flex w-2.5 h-2.5 shrink-0">
                <span className="alarm-sonar-ring absolute inset-0 rounded-full bg-[#00D68F]" />
                <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-[#00D68F]" />
              </span>
              LEARVEXA Smart Alarm · Ringing
            </p>
            <h2 className="text-lg sm:text-xl font-semibold text-[#F5F7F7] truncate">
              {ringingAlarm.label}
            </h2>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs text-[#929B9B]">Scheduled</div>
            <span className="text-lg font-bold font-mono tabular-nums text-[#F5F7F7]">
              {ringingAlarm.time}
            </span>
          </div>
        </div>

        {/* Center Live Clock & Controls / Challenge */}
        <div className="my-auto py-6 max-w-xl mx-auto w-full space-y-6">
          {flowStep === 'ringing' && (
            <div
              key="step-ringing"
              className="alarm-card-enter relative overflow-hidden rounded-3xl bg-[#121719] border border-white/[0.08] p-6 sm:p-8 text-center space-y-6 shadow-2xl"
            >
              {/* Soft breathing background aura */}
              <div
                aria-hidden="true"
                className="alarm-glow-breath pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 w-56 h-56 rounded-full bg-[#00D68F]/25 blur-3xl"
              />

              <div className="relative z-10 w-20 h-20 flex items-center justify-center mx-auto">
                <span
                  aria-hidden="true"
                  className="alarm-sonar-ring pointer-events-none absolute inset-0 rounded-full border-2 border-[#00D68F]/55"
                />
                <span
                  aria-hidden="true"
                  className="alarm-sonar-ring-delayed pointer-events-none absolute inset-0 rounded-full border-2 border-[#00D68F]/40"
                />
                <div className="relative w-16 h-16 rounded-2xl bg-[#00D68F]/15 border border-[#00D68F]/40 flex items-center justify-center shadow-lg">
                  {alertMode === 'vibration_only' ? (
                    <Vibrate className="alarm-vibrate-shake w-8 h-8 text-[#00D68F]" />
                  ) : (
                    <BellRing className="alarm-bell-ring w-8 h-8 text-[#00D68F]" />
                  )}
                </div>
              </div>

              <div className="relative z-10 space-y-2">
                <div className="text-5xl sm:text-7xl font-bold font-mono tabular-nums tracking-tight text-[#F5F7F7]">
                  {liveClockStr}
                </div>
                <p className="text-sm font-medium text-[#929B9B]">
                  {now.toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'short',
                    day: 'numeric',
                  })}{' '}
                  ·{' '}
                  {alertMode === 'vibration_only'
                    ? 'Vibration Only'
                    : `${toneInfo.name} · ${ringingAlarm.volumePercent ?? 90}%${
                        ringingAlarm.highVolumeBoost ? ' (Boost)' : ''
                      }`}
                  {ringingAlarm.vibration || alertMode === 'vibration_only'
                    ? ` · ${VIBRATION_PATTERN_SPECS[vibMode].label}`
                    : ''}
                </p>
              </div>

              {isQrRequired && (
                <div className="rounded-xl bg-[#0D1012] border border-[#00D68F]/35 px-4 py-2.5 text-xs text-[#00D68F] font-medium inline-flex items-center justify-center gap-2">
                  <QrCode className="w-4 h-4 shrink-0" />
                  QR Scan to Dismiss Required ({maskQrTokenForDisplay(ringingAlarm.registeredQrPayload)})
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
                        gradualVolume: ringingAlarm.gradualVolume ?? false,
                        vibration: ringingAlarm.vibration,
                        vibrationMode: vibMode,
                        alertMode,
                        customRingtoneId: ringingAlarm.customRingtoneId,
                        loop: ringingAlarm.ringUntilAction !== false,
                      })
                      .then((res) => setAutoplayBlocked(res.blockedByAutoplay));
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-semibold text-amber-400 inline-flex items-center justify-center gap-2"
                >
                  <Volume2 className="w-4 h-4" />
                  Tap to Unmute Loud Alarm Audio
                </button>
              )}

              <div className="relative z-10 space-y-3 pt-2">
                <button
                  type="button"
                  onClick={advanceFromStop}
                  className="alarm-cta-pulse w-full min-h-[56px] rounded-2xl bg-[#00D68F] text-[#050607] text-base font-bold hover:bg-[#00C07F] active:scale-[0.985] transition-all inline-flex items-center justify-center gap-2.5 px-4"
                >
                  {isQrRequired && !ringingAlarm.enableMathChallenge && !ringingAlarm.enableMemoryChallenge && (
                    <QrCode className="w-5 h-5" />
                  )}
                  {isQrRequired
                    ? ringingAlarm.enableMathChallenge || ringingAlarm.enableMemoryChallenge
                      ? 'START CHALLENGE & QR SCAN'
                      : 'SCAN QR TO DISMISS'
                    : ringingAlarm.challengesEnabled
                    ? 'STOP & START DISMISS CHALLENGE'
                    : 'DISMISS ALARM'}
                </button>

                {snoozeAllowed && (
                  <div className="grid grid-cols-3 gap-2.5">
                    {SNOOZE_OPTIONS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => onSnoozeAlarm(ringingAlarm, mins)}
                        className={`min-h-[48px] rounded-xl border text-xs sm:text-sm font-semibold transition-colors ${
                          mins === snoozeDuration
                            ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                            : 'bg-[#0D1012] border-white/[0.1] text-[#F5F7F7]'
                        }`}
                      >
                        SNOOZE {mins}m
                      </button>
                    ))}
                  </div>
                )}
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
                  <p className="text-xs text-[#929B9B]">Memorize this sequence before it hides:</p>
                  <div className="text-4xl font-bold font-mono tracking-[0.25em] text-[#00D68F]">
                    {memorySeq}
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs text-[#929B9B] text-center">
                    Reproduce the {memorySeq.length}-digit sequence:
                  </p>
                  <input
                    type="text"
                    autoFocus
                    value={memoryInput}
                    onChange={(e) => setMemoryInput(e.target.value)}
                    placeholder="Enter digits"
                    className="w-full min-h-[48px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-4 text-center text-lg font-mono tracking-widest text-[#F5F7F7] focus:outline-none focus:border-[#438BFF]"
                  />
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

              {autoplayBlocked && alertMode !== 'vibration_only' && (
                <button
                  type="button"
                  onClick={() => {
                    alarmAudioEngine
                      .startPlayback({
                        soundId: ringingAlarm.soundId,
                        volumePercent: ringingAlarm.volumePercent ?? 90,
                        highVolumeBoost: ringingAlarm.highVolumeBoost ?? true,
                        gradualVolume: ringingAlarm.gradualVolume ?? false,
                        vibration: ringingAlarm.vibration,
                        vibrationMode: vibMode,
                        alertMode,
                        customRingtoneId: ringingAlarm.customRingtoneId,
                        loop: ringingAlarm.ringUntilAction !== false,
                      })
                      .then((res) => setAutoplayBlocked(res.blockedByAutoplay));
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {supportsCameraQr && (
                  <button
                    type="button"
                    onClick={startQrCamera}
                    className="min-h-[50px] px-4 py-2.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    {cameraPermissionDenied
                      ? 'Retry Camera & Scan QR'
                      : cameraActive
                      ? 'Camera Scanning QR...'
                      : 'Open Camera & Scan QR'}
                  </button>
                )}
                <label className="min-h-[50px] px-4 py-2.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center justify-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4 text-[#438BFF]" />
                  Scan from QR Image
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleQrFileVerify}
                    className="hidden"
                  />
                </label>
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

              {snoozeAllowed && (
                <div className="pt-2 border-t border-white/[0.06] grid grid-cols-3 gap-2">
                  {SNOOZE_OPTIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => onSnoozeAlarm(ringingAlarm, mins)}
                      className="min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-semibold text-[#438BFF]"
                    >
                      Snooze {mins}m
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Safe Emergency Recovery Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-white/[0.08]">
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
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F7F7]">Smart Alarm Pro</h1>
          <p className="mt-1 text-sm text-[#929B9B]">
            Loud ringtones, Strong/Continuous/Pulse vibration, Snooze, and QR Scan to Dismiss.
          </p>
        </div>
        <button
          type="button"
          onClick={handleNewAlarm}
          className="h-10 px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold hover:bg-[#00C07F] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>New Smart Alarm</span>
        </button>
      </div>

      {dismissSuccessBanner && (
        <div className="rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/35 px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#00D68F]">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {dismissSuccessBanner}
          </span>
          <button
            type="button"
            onClick={() => setDismissSuccessBanner('')}
            className="text-[#929B9B] hover:text-[#F5F7F7] font-medium"
          >
            Dismiss
          </button>
        </div>
      )}

      {isNativeCapacitor() && (
        <div className="rounded-2xl bg-[#121719] border border-[#00D68F]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#F5F7F7] inline-flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-[#00D68F]" />
              Screen-Off Lock-Screen Alarm Engine
            </div>
            <p className="text-[11px] text-[#929B9B] mt-0.5 leading-relaxed">
              Wakes your screen automatically when locked and shows Snooze &amp; Challenge controls right on the lock screen.
            </p>
            {hardwareTestFeedback && (
              <p className="text-[11px] font-medium text-[#00D68F] mt-1">
                {hardwareTestFeedback}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                const ok = await scheduleTestAlarmNotification(5);
                setHardwareTestFeedback(
                  ok
                    ? 'Test alarm set for 5s — lock your phone screen right now!'
                    : 'Allow Notifications & Exact Alarms first.'
                );
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
            >
              Test Screen-Off (5s)
            </button>
            <button
              type="button"
              onClick={async () => {
                await openFullScreenIntentSettings();
                setHardwareTestFeedback('Turn ON Full-Screen Alarm permission for lock-screen wake-up.');
              }}
              className="min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.12] text-xs font-medium text-[#F5F7F7]"
            >
              Lock-Screen Perm
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await requestIgnoreBatteryOptimizations();
                setHardwareTestFeedback(
                  res === 'already'
                    ? 'Battery optimization is already off.'
                    : 'Set Battery to Unrestricted for 100% reliable wake-ups.'
                );
              }}
              className="min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.12] text-xs font-medium text-[#F5F7F7]"
            >
              Battery
            </button>
          </div>
        </div>
      )}

      {/* Next Upcoming Alarm & Active Snooze / Hardware Self-Test Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs text-[#929B9B]">Next Scheduled Alarm</div>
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
                      ).name}{' '}
                  ·{' '}
                  {resolveAlarmDismissMethod(nextOccurrence.alarm) === 'qr'
                    ? 'QR Scan Dismiss'
                    : 'Normal Dismiss'}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-[#929B9B]">
                No enabled alarms. Turn on or create an alarm.
              </p>
            )}
          </div>
          <AlarmClock className="w-7 h-7 text-[#00D68F] shrink-0" />
        </div>

        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-xs text-[#929B9B]">Active Snooze &amp; Hardware Self-Test</div>
            {snoozedAlarms.length > 0 ? (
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
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-red-400 shrink-0"
                        >
                          Cancel Snooze
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunHardwareSelfTest}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:border-[#00D68F]/50 inline-flex items-center gap-1.5"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#00D68F]" />
                  Test Sound + Vibration
                </button>
                <button
                  type="button"
                  onClick={() => handleTestVibrationOnly('strong')}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:border-[#438BFF]/50 inline-flex items-center gap-1.5"
                >
                  <Vibrate className="w-3.5 h-3.5 text-[#438BFF]" />
                  Test Vibration
                </button>
              </div>
            )}
            {hardwareTestFeedback && (
              <p className="mt-2 text-[11px] text-[#929B9B] leading-snug">
                {hardwareTestFeedback}
              </p>
            )}
          </div>
          <Clock className="w-6 h-6 text-[#438BFF] shrink-0" />
        </div>
      </div>

      {/* Alarm Editor & QR Setup Wizard & Vibration/Ringtone Studio */}
      {editingAlarm && (
        <div className="rounded-2xl bg-[#121719] border border-[#00D68F]/40 p-5 sm:p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <h2 className="text-base font-semibold text-[#F5F7F7]">
              Configure Smart Alarm
            </h2>
            <button
              type="button"
              onClick={() => {
                alarmAudioEngine.stopAll();
                stopSetupCamera();
                setPreviewingSoundId(null);
                setEditingAlarm(null);
              }}
              className="min-h-[40px] px-3 rounded-lg text-xs text-[#929B9B] hover:text-[#F5F7F7]"
            >
              Cancel
            </button>
          </div>

          {/* Time & Label + Label Presets */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#929B9B] mb-1.5">Alarm Time</label>
              <input
                type="time"
                value={editingAlarm.time}
                onChange={(e) =>
                  setEditingAlarm({ ...editingAlarm, time: e.target.value })
                }
                className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-base font-mono text-[#F5F7F7]"
              />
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
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border transition-colors ${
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

          {/* Repeat Schedule */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs text-[#929B9B]">Repeat Days</label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditingAlarm({ ...editingAlarm, repeatDays: [] })}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs border ${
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
                    setEditingAlarm({ ...editingAlarm, repeatDays: [...ALL_DAYS] })
                  }
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs border ${
                    editingAlarm.repeatDays.length === 7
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
                      repeatDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
                    })
                  }
                  className="min-h-[34px] px-2.5 rounded-lg text-xs border bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]"
                >
                  Weekdays
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {ALL_DAYS.map((day) => {
                const active = editingAlarm.repeatDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => {
                      const next = active
                        ? editingAlarm.repeatDays.filter((d) => d !== day)
                        : [...editingAlarm.repeatDays, day];
                      setEditingAlarm({ ...editingAlarm, repeatDays: next });
                    }}
                    className={`min-h-[42px] rounded-xl text-xs font-medium border ${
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

          {/* 1. Dismiss Method Selector (Normal Dismiss vs QR Scan to Dismiss) */}
          <div className="space-y-4 pt-3 border-t border-white/[0.06]">
            <div>
              <h3 className="text-sm font-semibold text-[#F5F7F7] flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#00D68F]" />
                Dismiss Method
              </h3>
              <p className="text-xs text-[#929B9B] mt-0.5">
                Choose Normal Dismiss or require scanning your unique linked QR Code to silence this alarm.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    id: 'normal' as AlarmDismissMethod,
                    title: 'Normal Dismiss',
                    desc: 'Stop directly from screen (or optional Math/Memory puzzle).',
                  },
                  {
                    id: 'qr' as AlarmDismissMethod,
                    title: 'QR Scan to Dismiss',
                    desc: 'Must scan this alarm’s linked QR Code before sound & vibration stop.',
                  },
                ] as const
              ).map((opt) => {
                const active = (editingAlarm.dismissMethod ?? 'normal') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      stopSetupCamera();
                      setEditorError('');
                      const isQr = opt.id === 'qr';
                      setQrSetupOpen(isQr);
                      const alreadyLinked =
                        Boolean(editingAlarm.qrSetupCompleted) &&
                        Boolean(editingAlarm.registeredQrPayload.trim());
                      setEditingAlarm({
                        ...editingAlarm,
                        dismissMethod: opt.id,
                        enableQrChallenge: isQr,
                        challengesEnabled:
                          isQr ||
                          editingAlarm.enableMathChallenge ||
                          editingAlarm.enableMemoryChallenge,
                      });
                      if (isQr && !alreadyLinked) {
                        setQrSetupStatus({
                          tone: 'neutral',
                          message:
                            'Scan your QR Code now to link it to this alarm (camera or QR image).',
                        });
                        if (supportsCameraQr) {
                          window.setTimeout(() => {
                            startSetupQrCamera('register_scan');
                          }, 80);
                        }
                      }
                    }}
                    className={`rounded-xl p-4 border text-left transition-colors ${
                      active
                        ? 'bg-[#00D68F]/12 border-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.08] hover:border-white/[0.2]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#F5F7F7]">
                        {opt.title}
                      </span>
                      {active && (
                        <CheckCircle2 className="w-4 h-4 text-[#00D68F] shrink-0" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#929B9B] leading-relaxed">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* QR Setup Wizard Panel */}
            {(editingAlarm.dismissMethod ?? 'normal') === 'qr' && (
              <div className="rounded-xl bg-[#0D1012] border border-[#00D68F]/35 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#F5F7F7]">
                      Scan QR Code to Set Alarm
                    </div>
                    <div className="text-xs text-[#929B9B] mt-0.5">
                      Status:{' '}
                      {editingAlarm.qrSetupCompleted && editingAlarm.registeredQrPayload ? (
                        <span className="text-[#00D68F] font-semibold">
                          QR Scanned &amp; Linked ({maskQrTokenForDisplay(editingAlarm.registeredQrPayload)})
                        </span>
                      ) : (
                        <span className="text-amber-400 font-semibold">
                          Scan required — point camera at your QR code or upload QR image
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQrSetupOpen(true);
                      startSetupQrCamera('register_scan');
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    {editingAlarm.qrSetupCompleted ? 'Rescan / Change QR' : 'Scan & Set My QR Code'}
                  </button>
                </div>

                {(qrSetupOpen || editingAlarm.qrSetupCompleted) && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 border-t border-white/[0.06] items-start">
                    {/* Linked QR Preview & Download */}
                    <div className="md:col-span-5 flex flex-col items-center gap-2.5 p-4 rounded-xl bg-[#121719] border border-white/[0.08]">
                      {editingAlarm.qrSetupCompleted && editorQrPreviewUrl ? (
                        <>
                          <img
                            src={editorQrPreviewUrl}
                            alt="Linked Alarm QR Preview"
                            className="w-36 h-36 rounded-lg"
                          />
                          <div className="text-[11px] font-mono text-[#00D68F]">
                            Linked: {maskQrTokenForDisplay(editingAlarm.registeredQrPayload)}
                          </div>
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            <a
                              href={editorQrPreviewUrl}
                              download={`learvexa-alarm-qr-${editingAlarm.id}.png`}
                              className="min-h-[36px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#00D68F] inline-flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Save QR PNG
                            </a>
                            <button
                              type="button"
                              onClick={() => startSetupQrCamera('register_scan')}
                              className="min-h-[36px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] inline-flex items-center gap-1.5"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Scan New
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="py-5 text-center space-y-2">
                          <QrCode className="w-10 h-10 text-amber-400 mx-auto" />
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
                            className="w-full rounded-xl bg-black aspect-video object-cover border border-[#00D68F]/50"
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
                        {supportsCameraQr && (
                          <button
                            type="button"
                            onClick={() => startSetupQrCamera('register_scan')}
                            className="min-h-[40px] px-3.5 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/50 text-xs font-semibold text-[#00D68F] inline-flex items-center gap-1.5"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            Scan QR with Camera
                          </button>
                        )}
                        <label className="min-h-[40px] px-3.5 rounded-xl bg-[#121719] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:border-[#438BFF]/50 inline-flex items-center gap-1.5 cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-[#438BFF]" />
                          Scan from QR Image
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleSetupQrImageUpload(e, 'register_scan')}
                            className="hidden"
                          />
                        </label>
                      </div>

                      {editingAlarm.qrSetupCompleted && (
                        <div className="pt-2 border-t border-white/[0.06] space-y-2">
                          <div className="text-xs font-medium text-[#F5F7F7]">
                            Step 2: Retest Linked QR Before Saving
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {supportsCameraQr && (
                              <button
                                type="button"
                                onClick={() => startSetupQrCamera('retest_scan')}
                                className="min-h-[40px] px-3.5 rounded-xl bg-[#438BFF]/15 border border-[#438BFF]/40 text-xs font-semibold text-[#438BFF] inline-flex items-center gap-1.5"
                              >
                                <Camera className="w-3.5 h-3.5" />
                                Retest QR (Camera)
                              </button>
                            )}
                            <label className="min-h-[40px] px-3.5 rounded-xl bg-[#121719] border border-[#438BFF]/40 text-xs font-semibold text-[#438BFF] inline-flex items-center gap-1.5 cursor-pointer">
                              <Upload className="w-3.5 h-3.5" />
                              Retest QR Image
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleSetupQrImageUpload(e, 'retest_scan')}
                                className="hidden"
                              />
                            </label>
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
                            className="text-xs font-semibold text-[#00D68F] hover:underline inline-flex items-center gap-1"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            Generate Printable QR
                          </button>
                        </div>

                        {generatedPrintableQrUrl && (
                          <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-[#121719] border border-white/[0.08]">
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
                                <a
                                  href={generatedPrintableQrUrl}
                                  download={`learvexa-printable-qr-${editingAlarm.id}.png`}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.1] text-[#00D68F] inline-flex items-center gap-1"
                                >
                                  <Download className="w-3 h-3" />
                                  Download PNG
                                </a>
                                <button
                                  type="button"
                                  onClick={handleUseGeneratedQrDirectly}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-[#00D68F]/15 border border-[#00D68F]/40 text-[#00D68F] font-semibold"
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
                              ? 'bg-[#00D68F]/10 border-[#00D68F]/40 text-[#00D68F]'
                              : qrSetupStatus.tone === 'error'
                              ? 'bg-red-500/10 border-red-500/40 text-red-400'
                              : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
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

            {/* Optional Extra Wake-Up Puzzles (Math / Memory) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-[#0D1012] border border-white/[0.06] p-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#F5F7F7]">
                  Optional Extra Challenges
                </div>
                <label className="flex items-center gap-2.5 text-xs text-[#F5F7F7]">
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
                          editingAlarm.dismissMethod === 'qr',
                      })
                    }
                    className="accent-[#00D68F]"
                  />
                  Math Question Challenge
                </label>
                <label className="flex items-center gap-2.5 text-xs text-[#F5F7F7]">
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
                          editingAlarm.dismissMethod === 'qr',
                      })
                    }
                    className="accent-[#00D68F]"
                  />
                  Memory Sequence Challenge
                </label>
              </div>
              {(editingAlarm.enableMathChallenge || editingAlarm.enableMemoryChallenge) && (
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1.5">
                    Challenge Difficulty
                  </label>
                  <select
                    value={editingAlarm.difficulty}
                    onChange={(e) =>
                      setEditingAlarm({
                        ...editingAlarm,
                        difficulty: e.target.value as ChallengeDifficulty,
                      })
                    }
                    className="w-full min-h-[42px] rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* 2. Ringtone Studio + Strong Vibration System */}
          <div className="space-y-4 pt-3 border-t border-white/[0.06]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#F5F7F7] flex items-center gap-2">
                  <Music className="w-4 h-4 text-[#00D68F]" />
                  Ringtone &amp; Loud Audio Studio
                </h3>
                <p className="text-xs text-[#929B9B]">
                  Selected:{' '}
                  {editingAlarm.alertMode === 'vibration_only'
                    ? 'Vibration Only (Sound Muted)'
                    : getRingtoneInfo(
                        editingAlarm.soundId,
                        editingAlarm.customRingtoneName
                      ).name}
                </p>
              </div>

              <label className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:border-[#00D68F]/50 inline-flex items-center gap-2 cursor-pointer self-start sm:self-auto">
                <Upload className="w-3.5 h-3.5 text-[#00D68F]" />
                Upload Custom Ringtone
                <input
                  type="file"
                  accept="audio/*,.mp3,.wav,.ogg,.m4a"
                  onChange={handleUploadCustomRingtone}
                  className="hidden"
                />
              </label>
            </div>
            {customUploadStatus && (
              <p className="text-xs text-[#00D68F]">{customUploadStatus}</p>
            )}

            {/* Category Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {CATEGORY_TABS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setRingtoneCategory(cat.id)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    ringtoneCategory === cat.id
                      ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                      : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Ringtone Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
              {(ringtoneCategory === 'all' || ringtoneCategory === 'custom') &&
                editingAlarm.customRingtoneId && (
                  <div
                    className={`rounded-xl p-3 border flex items-center justify-between gap-2 ${
                      editingAlarm.soundId === 'custom_audio'
                        ? 'bg-[#00D68F]/10 border-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.08]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setEditingAlarm({ ...editingAlarm, soundId: 'custom_audio' })
                      }
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="text-xs font-semibold text-[#F5F7F7] truncate">
                        {editingAlarm.customRingtoneName || 'Custom Audio'}
                      </div>
                      <div className="text-[11px] text-[#00D68F] mt-0.5">
                        Custom File · Local
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePreviewTone('custom_audio')}
                      className="min-h-[40px] min-w-[40px] rounded-lg bg-[#121719] border border-white/[0.08] flex items-center justify-center text-[#00D68F]"
                      aria-label="Preview custom ringtone"
                    >
                      {previewingSoundId === 'custom_audio' ? (
                        <Square className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}

              {ringtoneCategory === 'custom' && !editingAlarm.customRingtoneId && (
                <div className="sm:col-span-2 lg:col-span-3 rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 text-xs text-[#929B9B]">
                  No custom audio file attached to this alarm yet. Use &ldquo;Upload Custom Ringtone&rdquo; above to pick a local MP3, WAV, OGG, or M4A file.
                </div>
              )}

              {filteredCatalog.map((tone) => {
                const selected = editingAlarm.soundId === tone.id;
                const isPreviewing = previewingSoundId === tone.id;
                return (
                  <div
                    key={tone.id}
                    className={`rounded-xl p-3 border flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'bg-[#00D68F]/10 border-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.08]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setEditingAlarm({ ...editingAlarm, soundId: tone.id })
                      }
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="text-xs font-semibold text-[#F5F7F7] truncate">
                        {tone.name}
                      </div>
                      <div className="text-[11px] text-[#929B9B] truncate mt-0.5">
                        {tone.categoryLabel} · {tone.loudnessLabel}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePreviewTone(tone.id)}
                      className="min-h-[40px] min-w-[40px] rounded-lg bg-[#121719] border border-white/[0.08] flex items-center justify-center text-[#00D68F] shrink-0"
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

            {/* Volume + Strong Vibration Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl bg-[#0D1012] border border-white/[0.06] p-4">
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
                      Test Vibration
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

                <div className="pt-1 flex items-center justify-between gap-2 text-xs">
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
                  <div className="flex gap-1.5">
                    {SNOOZE_OPTIONS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        disabled={editingAlarm.snoozeEnabled === false}
                        onClick={() =>
                          setEditingAlarm({ ...editingAlarm, snoozeMinutes: mins })
                        }
                        className={`min-h-[34px] px-2.5 rounded-lg font-mono text-xs border disabled:opacity-40 ${
                          (editingAlarm.snoozeMinutes ?? 5) === mins
                            ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                            : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {editorError && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/40 px-4 py-2.5 text-xs text-red-400">
              {editorError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleSaveEditorAlarm}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold"
            >
              Save Alarm
            </button>
          </div>
        </div>
      )}

      {/* Main Split: Alarms + History & Android Permission/QR Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          {db.alarms.length === 0 ? (
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 text-center space-y-3">
              <p className="text-sm font-medium text-[#F5F7F7]">No Smart Alarms Configured</p>
              <p className="text-xs text-[#929B9B]">
                Create loud Wake Up, Study, Library, or Revision alarms with custom ringtones, Strong Vibration, and optional QR Scan to Dismiss.
              </p>
              <button
                type="button"
                onClick={handleNewAlarm}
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
                alarm.enableMemoryChallenge && 'Memory',
              ]
                .filter(Boolean)
                .join(' + ');

              const dismissSummary = isQr
                ? extraChallenges
                  ? `${extraChallenges} + QR Scan`
                  : 'QR Scan to Dismiss'
                : extraChallenges || 'Normal Dismiss';

              const vibLabel =
                alarm.alertMode === 'vibration_only'
                  ? `Vibration Only (${alarm.vibrationMode ?? 'strong'})`
                  : alarm.vibration
                  ? `${alarm.vibrationMode ?? 'strong'} Vibration`
                  : 'Sound Only';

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
                      <span className="text-sm font-semibold text-[#F5F7F7] truncate">
                        {alarm.label}
                      </span>
                      {isQr && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00D68F]">
                          <QrCode className="w-3.5 h-3.5" />
                          QR Linked
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-[#929B9B]">
                      {formatRepeatSchedule(alarm.repeatDays)} ·{' '}
                      {alarm.alertMode === 'vibration_only' ? 'Muted' : `${toneInfo.name} (${alarm.volumePercent ?? 90}%)`}{' '}
                      · <span className="capitalize">{vibLabel}</span> ·{' '}
                      {alarm.snoozeEnabled !== false
                        ? `Snooze ${alarm.snoozeMinutes ?? 5}m`
                        : 'No Snooze'}{' '}
                      · {dismissSummary}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => onTriggerTestAlarm(alarm)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#438BFF] hover:bg-[#171D20] whitespace-nowrap"
                    >
                      Test Alarm
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectEditAlarm(alarm)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveAlarm({ ...alarm, enabled: !alarm.enabled })
                      }
                      className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        alarm.enabled
                          ? 'bg-[#00D68F]/15 text-[#00D68F] border border-[#00D68F]/40'
                          : 'bg-[#0D1012] text-[#929B9B] border border-white/[0.08]'
                      }`}
                    >
                      {alarm.enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAlarm(alarm.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-red-400"
                      aria-label="Delete alarm"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}

          {/* Alarm History & Missed Records */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6">
            <h2 className="text-base font-semibold text-[#F5F7F7] mb-3">
              Alarm History &amp; Missed Records
            </h2>
            {visibleHistory.length === 0 ? (
              <p className="text-xs text-[#929B9B]">No alarm triggers recorded yet.</p>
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
        </div>

        {/* Right Column: QR Summary & Android/Permission Readiness */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#00D68F]" />
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Per-Alarm QR Security Overview
              </h2>
            </div>
            <p className="text-xs text-[#929B9B] leading-relaxed">
              Each alarm using <strong className="text-[#F5F7F7]">QR Scan to Dismiss</strong> binds its own unique random token or physical QR code inside the alarm editor via <strong className="text-[#F5F7F7]">Set My QR Code</strong>.
            </p>
            {db.alarms.filter((a) => resolveAlarmDismissMethod(a) === 'qr').length === 0 ? (
              <div className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-4 text-xs text-[#929B9B]">
                No QR-locked alarms yet. Create an alarm or edit an existing one and choose &ldquo;QR Scan to Dismiss&rdquo;.
              </div>
            ) : (
              <div className="space-y-2">
                {db.alarms
                  .filter((a) => resolveAlarmDismissMethod(a) === 'qr')
                  .map((a) => (
                    <div
                      key={a.id}
                      className="rounded-xl bg-[#0D1012] border border-white/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#F5F7F7] truncate">
                          {a.time} · {a.label}
                        </div>
                        <div className="text-[11px] font-mono text-[#00D68F]">
                          {maskQrTokenForDisplay(a.registeredQrPayload)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectEditAlarm(a)}
                        className="min-h-[34px] px-3 rounded-lg bg-[#121719] border border-white/[0.08] text-[#F5F7F7] hover:border-[#00D68F]/50 shrink-0"
                      >
                        QR Setup / Retest
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Battery, Permissions & Native Android Readiness */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4 text-xs">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7F7]">
              <ShieldCheck className="w-4 h-4 text-[#438BFF]" />
              Permissions, Vibration &amp; Background Guide
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0D1012] border border-white/[0.06]">
                <div>
                  <div className="font-medium text-[#F5F7F7] inline-flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-[#00D68F]" />
                    Alert Notifications
                  </div>
                  <div className="text-[11px] text-[#929B9B] mt-0.5">
                    Status: {notifPermission}
                  </div>
                </div>
                {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={handleRequestNotifications}
                    className="min-h-[38px] px-3 rounded-lg bg-[#00D68F] text-[#050607] font-semibold shrink-0"
                  >
                    Enable
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0D1012] border border-white/[0.06]">
                <div>
                  <div className="font-medium text-[#F5F7F7] inline-flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-[#438BFF]" />
                    QR Camera Access
                  </div>
                  <div className="text-[11px] text-[#929B9B] mt-0.5">
                    Status: {supportsCameraQr ? cameraPermissionState : 'unsupported'}
                  </div>
                </div>
                {supportsCameraQr && cameraPermissionState !== 'granted' && (
                  <button
                    type="button"
                    onClick={handleRequestCameraPermissionCheck}
                    className="min-h-[38px] px-3 rounded-lg bg-[#438BFF]/15 border border-[#438BFF]/40 text-[#438BFF] font-semibold shrink-0"
                  >
                    Request
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5 text-[#929B9B] leading-relaxed">
              <div className="flex items-start gap-2">
                <Smartphone className="w-4 h-4 text-[#438BFF] shrink-0 mt-0.5" />
                <p>
                  <strong className="text-[#F5F7F7]">Native Android APK Engine:</strong> The Android module configures <code className="text-[#F5F7F7]">AlarmManager.setAlarmClock()</code>, <code className="text-[#F5F7F7]">SCHEDULE_EXACT_ALARM</code>, <code className="text-[#F5F7F7]">USE_FULL_SCREEN_INTENT</code> (lock-screen launch), <code className="text-[#F5F7F7]">VibrationEffect</code> with <code className="text-[#F5F7F7]">USAGE_ALARM</code>, and <code className="text-[#F5F7F7]">BOOT_COMPLETED</code> rescheduling.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <BatteryCharging className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <p>
                  <strong className="text-[#F5F7F7]">Battery Optimization:</strong> On Android, set LEARVEXA Battery to <em>Unrestricted</em> so Doze or OEM task managers do not delay scheduled wakeups.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-[#929B9B] shrink-0 mt-0.5" />
                <p>
                  <strong className="text-[#F5F7F7]">Platform Scope:</strong> In browser/web preview, alarms ring live while the app stays open; lock-screen wakeups, reboot rescheduling, and background execution require building &amp; installing the Android APK. Manual <em>Force Stop</em> in Android Settings halts background receivers until reopened.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
