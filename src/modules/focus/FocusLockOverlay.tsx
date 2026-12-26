import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BookOpen,
  Calculator as CalcIcon,
  CheckCircle2,
  Coffee,
  Crown,
  FileText,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCw,
  Shield,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ActiveFocusState,
  AmbientSoundId,
  AppDatabaseState,
  CalculationHistoryItem,
  FlashcardItem,
  FocusOrientationMode,
  PDFDocumentRecord,
  PDFProgress,
  StudyNote,
} from '../../core/types';
import {
  formatAwayDuration,
  formatEndClockFromRemaining,
} from '../../core/focusLockEngine';
import { PdfLibraryView } from '../pdf/PdfLibraryView';
import { CalculatorView } from '../calculator/CalculatorView';
import { isNativeCapacitor } from '../../core/nativeNotifications';
import {
  setNativeScreenOrientation,
  startStrictScreenLock,
} from '../../core/nativeAndroid';
import {
  focusAmbientEngine,
  getAmbientSoundInfo,
} from '../../core/focusAmbientEngine';
import { getFocusBackgroundBlob } from '../../core/storage';
import {
  DEFAULT_FOCUS_BG_PRESET,
  isLightNaturePreset,
  isRainyPreset,
  resolvePresetBgUrl,
} from '../../core/focusProBackground';

interface FocusLockOverlayProps {
  db: AppDatabaseState;
  activeSession: ActiveFocusState;
  fullscreenOpen: boolean;
  onSetFullscreenOpen: (open: boolean) => void;
  onTogglePause: () => void;
  onCompleteSession: () => void;
  onStartEmergencyBreak: (durationMinutes: number, reason: string) => void;
  onEndEmergencyBreakEarly: () => void;
  onEmergencyExit: (reason: string) => void;
  awayNotice?: string;
  onDismissAwayNotice?: () => void;
  onRecordTabSwitch: () => void;
  onUpdateOrientationMode?: (mode: FocusOrientationMode) => void;
  onSaveQuickNote: (subjectId: string, title: string, content: string) => void;
  // Whitelisted in-lock PDF & Calculator callbacks
  onAddPdfDocument: (doc: PDFDocumentRecord) => void;
  onRenamePdfDocument: (docId: string, newTitle: string) => void;
  onDeletePdfDocument: (docId: string) => void;
  onUpdatePdfProgress: (progress: PDFProgress, pagesDelta: number) => void;
  onAddStudyNote: (note: Omit<StudyNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateStudyNote?: (note: StudyNote) => void;
  onDeleteStudyNote?: (noteId: string) => void;
  onSaveFlashcard: (card: FlashcardItem) => void;
  onDeleteFlashcard: (cardId: string) => void;
  onAddCalculation: (item: CalculationHistoryItem) => void;
  onClearCalcHistory: () => void;
}

const BREAK_DURATION_CHOICES = [2, 5, 10] as const;
const QUICK_BREAK_REASONS = ['Water / Washroom', 'Urgent Family Call', 'Quick Eye Rest'];

function formatMMSS(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface FocusTimerRingProps {
  remainingSeconds: number;
  progressPct: number;
  strokeColor: string;
  glowClass: string;
  statusLabel: string;
  subLabel?: string;
  textColorClass?: string;
  glassMode?: boolean;
  lightNatureMode?: boolean;
  deskMode?: boolean;
}

const RING_RADIUS = 122;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const FocusTimerRing: React.FC<FocusTimerRingProps> = React.memo(({
  remainingSeconds,
  progressPct,
  strokeColor,
  glowClass,
  statusLabel,
  subLabel,
  textColorClass = 'text-[#F5F7F7]',
  glassMode = false,
  lightNatureMode = false,
  deskMode = false,
}) => {
  const uid = React.useId().replace(/:/g, '');
  const gradId = `focus-ring-grad-${uid}`;
  const clampedPct = Math.max(0, Math.min(100, progressPct));
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - clampedPct / 100);
  const timeText = formatMMSS(remainingSeconds);
  const isLongTime = timeText.length > 5;
  const isActivelyFocusing = statusLabel === 'Focusing';
  const isAmberState =
    strokeColor.toUpperCase() === '#FBBF24' ||
    strokeColor.toUpperCase() === '#D97706';
  const isBlueState =
    strokeColor.toUpperCase() === '#438BFF' ||
    strokeColor.toUpperCase() === '#2563EB';
  const midColor = isAmberState
    ? '#F59E0B'
    : isBlueState
    ? '#06B6D4'
    : '#06B6D4';
  const endColor = isAmberState
    ? '#FB923C'
    : isBlueState
    ? '#6366F1'
    : '#3B82F6';

  return (
    <div
      className={`relative flex items-center justify-center select-none ${
        deskMode
          ? 'mt-0 w-[min(256px,56dvh)] h-[min(256px,56dvh)] shrink-0'
          : 'mt-7 w-[264px] h-[264px] sm:w-[320px] sm:h-[320px]'
      }`}
    >
      {/* Soft breathing ambient glow behind the ring */}
      <div
        className={`pointer-events-none absolute inset-6 rounded-full blur-3xl transition-colors duration-700 ${
          isActivelyFocusing
            ? 'focus-timer-breathe'
            : 'opacity-18 dark:opacity-30'
        } ${glowClass}`}
      />
      <svg
        viewBox="0 0 280 280"
        className={`w-full h-full -rotate-90 drop-shadow-[0_14px_32px_rgba(15,23,42,0.09)] dark:drop-shadow-[0_0_24px_rgba(0,0,0,0.45)] ${
          isActivelyFocusing ? 'focus-timer-arc-glow' : ''
        }`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop
              offset="0%"
              stopColor={strokeColor}
              style={{ transition: 'stop-color 700ms ease' }}
            />
            <stop
              offset="55%"
              stopColor={midColor}
              style={{ transition: 'stop-color 700ms ease' }}
            />
            <stop
              offset="100%"
              stopColor={endColor}
              style={{ transition: 'stop-color 700ms ease' }}
            />
          </linearGradient>
        </defs>
        <circle
          cx="140"
          cy="140"
          r={RING_RADIUS}
          fill={
            lightNatureMode
              ? 'rgba(244, 250, 246, 0.64)'
              : glassMode
              ? 'rgba(5, 8, 12, 0.34)'
              : 'var(--surface-card)'
          }
          stroke={
            lightNatureMode
              ? 'rgba(18, 49, 38, 0.14)'
              : glassMode
              ? 'rgba(255, 255, 255, 0.16)'
              : 'var(--border-hairline)'
          }
          strokeWidth="10"
        />
        <circle
          cx="140"
          cy="140"
          r={RING_RADIUS}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={strokeDashoffset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <span
          className="text-[11px] font-semibold uppercase tracking-[0.2em] transition-colors duration-500 flex items-center gap-1.5"
          style={{
            color: lightNatureMode
              ? 'rgba(18, 49, 38, 0.72)'
              : glassMode
              ? 'rgba(255,255,255,0.78)'
              : strokeColor,
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: strokeColor }}
          />
          {statusLabel}
        </span>
        <span
          className={`mt-2 font-semibold font-mono tabular-nums tracking-tight leading-none ${
            lightNatureMode
              ? 'text-[#123126] drop-shadow-[0_2px_10px_rgba(255,255,255,0.65)]'
              : glassMode
              ? 'text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.45)]'
              : textColorClass
          } ${
            deskMode
              ? isLongTime
                ? 'text-3xl sm:text-4xl'
                : 'text-[42px] sm:text-5xl'
              : isLongTime
              ? 'text-4xl sm:text-5xl'
              : 'text-[52px] sm:text-6xl'
          }`}
        >
          {timeText}
        </span>
        {subLabel && (
          <span
            className={`mt-2.5 text-xs font-mono tabular-nums ${
              lightNatureMode
                ? 'text-[#123126]/60'
                : glassMode
                ? 'text-white/65'
                : 'text-[#929B9B]'
            }`}
          >
            {subLabel}
          </span>
        )}
      </div>
    </div>
  );
});

interface FocusBackgroundLayerProps {
  bgUrl: string;
  isVideo: boolean;
  isLightNatureBg: boolean;
  isRainyBg: boolean;
  bgDimPercent: number;
  rainPaused: boolean;
}

const FocusBackgroundLayer: React.FC<FocusBackgroundLayerProps> = React.memo(
  ({ bgUrl, isVideo, isLightNatureBg, isRainyBg, bgDimPercent, rainPaused }) => (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden contain-strict">
      {isVideo ? (
        <video
          key={bgUrl}
          src={bgUrl}
          autoPlay
          loop
          muted
          playsInline
          className="w-full h-full object-cover object-center transform-gpu"
        />
      ) : (
        <img
          src={bgUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          decoding="async"
          className="w-full h-full object-cover object-center scale-[1.01] transform-gpu"
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background: isLightNatureBg
            ? bgDimPercent > 50
              ? `linear-gradient(180deg, rgba(16,38,30,${(bgDimPercent - 45) / 100}) 0%, rgba(12,30,24,${(bgDimPercent - 40) / 100}) 100%)`
              : `linear-gradient(180deg, rgba(235,246,238,${Math.min(0.45, (bgDimPercent / 100) * 0.9)}) 0%, rgba(220,239,227,${Math.min(0.32, (bgDimPercent / 100) * 0.65)}) 50%, rgba(212,233,218,${Math.min(0.42, (bgDimPercent / 100) * 0.8)}) 100%)`
            : `linear-gradient(180deg, rgba(4,6,8,${Math.min(
                0.88,
                bgDimPercent / 100 + 0.08
              )}) 0%, rgba(4,6,8,${bgDimPercent / 100}) 45%, rgba(4,6,8,${Math.min(
                0.9,
                bgDimPercent / 100 + 0.12
              )}) 100%)`,
        }}
      />
      {isRainyBg && !rainPaused && (
        <div
          className={`pointer-events-none absolute inset-0 ${
            isLightNatureBg ? 'focus-rain-veil opacity-45' : 'focus-rain-veil-dark opacity-40'
          }`}
          aria-hidden="true"
        />
      )}
    </div>
  )
);

export const FocusLockOverlay: React.FC<FocusLockOverlayProps> = ({
  db,
  activeSession,
  fullscreenOpen,
  onSetFullscreenOpen,
  onTogglePause,
  onCompleteSession,
  onStartEmergencyBreak,
  onEndEmergencyBreakEarly,
  onEmergencyExit,
  awayNotice,
  onDismissAwayNotice,
  onRecordTabSwitch,
  onUpdateOrientationMode,
  onSaveQuickNote,
  onAddPdfDocument,
  onRenamePdfDocument,
  onDeletePdfDocument,
  onUpdatePdfProgress,
  onAddStudyNote,
  onUpdateStudyNote,
  onDeleteStudyNote,
  onSaveFlashcard,
  onDeleteFlashcard,
  onAddCalculation,
  onClearCalcHistory,
}) => {
  const [inLockTool, setInLockTool] = useState<'none' | 'pdf' | 'calc'>('none');
  const [showNotesDrawer, setShowNotesDrawer] = useState(false);
  const [quickNoteTitle, setQuickNoteTitle] = useState('');
  const [quickNoteBody, setQuickNoteBody] = useState('');

  // Emergency Modal State (Timed Break + Strict Permanent Exit)
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [selectedBreakMins, setSelectedBreakMins] = useState<number>(5);
  const [breakReason, setBreakReason] = useState('Water / Washroom');
  const [showPermanentExitPane, setShowPermanentExitPane] = useState(false);
  const [unlockPhrase, setUnlockPhrase] = useState('');
  const [unlockCooldown, setUnlockCooldown] = useState(10);

  // Native Fullscreen Tracking
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState<boolean>(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  );
  const [distractionNotice, setDistractionNotice] = useState('');

  const isStrictLock =
    activeSession.mode === 'Strict' || activeSession.mode === 'DedicatedKiosk';
  const isBreakActive = Boolean(activeSession.emergencyBreak?.active);
  const [ambientMuted, setAmbientMuted] = useState(false);

  // Calm Pro Full-Screen Background (preset 4K natural image or saved custom image/video)
  const bgPreset = db.preferences.focusBgPreset ?? DEFAULT_FOCUS_BG_PRESET;
  const bgDimPercent = Math.max(15, Math.min(80, db.preferences.focusBgDimPercent ?? 30));
  const isLightNatureBg = bgPreset !== 'custom' && isLightNaturePreset(bgPreset);
  const isRainyBg = bgPreset !== 'custom' && isRainyPreset(bgPreset);
  const showCurrentClock = db.preferences.focusShowCurrentClock === true;
  const savedOrientationMode: FocusOrientationMode =
    db.preferences.focusOrientationMode ?? 'portrait';
  const [localOrientationMode, setLocalOrientationMode] = useState<FocusOrientationMode>(
    savedOrientationMode
  );
  const autoPortraitForTools = db.preferences.focusAutoPortraitForTools !== false;
  const [orientationToast, setOrientationToast] = useState('');
  const [isRotating, setIsRotating] = useState(false);
  const rotationTimerRef = React.useRef<number | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [customBgMime, setCustomBgMime] = useState<string>('');
  const [currentClockText, setCurrentClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    setLocalOrientationMode(savedOrientationMode);
  }, [savedOrientationMode]);

  useEffect(() => {
    const updateViewport = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, []);

  useEffect(() => {
    if (!orientationToast) return;
    const id = window.setTimeout(() => setOrientationToast(''), 2200);
    return () => window.clearTimeout(id);
  }, [orientationToast]);

  useEffect(() => {
    if (!showCurrentClock) return;
    const tick = () =>
      setCurrentClockText(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
    tick();
    const id = window.setInterval(tick, 15000);
    return () => window.clearInterval(id);
  }, [showCurrentClock]);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (bgPreset !== 'custom') {
      setCustomBgUrl(null);
      setCustomBgMime('');
      return;
    }
    getFocusBackgroundBlob()
      .then((stored) => {
        if (!active) return;
        if (!stored || !stored.data) {
          setCustomBgUrl(null);
          setCustomBgMime('');
          return;
        }
        const blob = new Blob([stored.data], {
          type: stored.mimeType || 'image/jpeg',
        });
        objectUrl = URL.createObjectURL(blob);
        setCustomBgUrl(objectUrl);
        setCustomBgMime(stored.mimeType || 'image/jpeg');
      })
      .catch(() => {
        if (active) {
          setCustomBgUrl(null);
          setCustomBgMime('');
        }
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [bgPreset, db.preferences.focusBgCustomName]);

  const presetBgUrl = resolvePresetBgUrl(bgPreset);
  const effectiveBgUrl =
    bgPreset === 'custom' && customBgUrl ? customBgUrl : presetBgUrl;
  const effectiveIsVideo =
    bgPreset === 'custom' && Boolean(customBgUrl) && customBgMime.startsWith('video/');

  const selectedAmbientId: AmbientSoundId =
    db.preferences.focusAmbientSound ?? 'none';
  const ambientVolume = db.preferences.focusAmbientVolume ?? 45;
  const ambientInfo = getAmbientSoundInfo(selectedAmbientId);

  // Sync offline ambient soundscape with active session running/paused/break state
  useEffect(() => {
    const shouldPlay =
      selectedAmbientId !== 'none' &&
      !ambientMuted &&
      activeSession.isRunning &&
      !activeSession.isPaused &&
      !activeSession.autoPausedAway &&
      !isBreakActive;

    if (shouldPlay) {
      focusAmbientEngine.start(selectedAmbientId, ambientVolume);
    } else {
      focusAmbientEngine.stop();
    }
  }, [
    selectedAmbientId,
    ambientVolume,
    ambientMuted,
    activeSession.isRunning,
    activeSession.isPaused,
    activeSession.autoPausedAway,
    isBreakActive,
  ]);

  useEffect(() => {
    return () => {
      focusAmbientEngine.stop();
    };
  }, []);

  // Lock shield stays forced open in Strict / DedicatedKiosk or during an Emergency Break
  const shouldRenderShield =
    typeof document !== 'undefined' &&
    (isStrictLock || isBreakActive || fullscreenOpen);

  const isViewportLandscape = viewport.width > viewport.height;
  const isCompactHeight = viewport.height <= 560;
  const isToolOpen = inLockTool !== 'none' || showNotesDrawer;
  const useHorizontalDeskLayout =
    (localOrientationMode === 'landscape' &&
      (isViewportLandscape || viewport.width >= 600)) ||
    (localOrientationMode === 'auto' && isViewportLandscape && isCompactHeight);

  // Sync native Android (and supporting mobile browser) screen orientation off the critical click frame
  useEffect(() => {
    if (!shouldRenderShield) {
      void setNativeScreenOrientation('auto');
      return;
    }
    const targetMode: FocusOrientationMode =
      isToolOpen && autoPortraitForTools ? 'portrait' : localOrientationMode;
    let cancelled = false;
    const rafId = window.requestAnimationFrame(() => {
      const tid = window.setTimeout(() => {
        if (!cancelled) void setNativeScreenOrientation(targetMode);
      }, 40);
      rotationTimerRef.current = tid;
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (rotationTimerRef.current !== null) {
        window.clearTimeout(rotationTimerRef.current);
        rotationTimerRef.current = null;
      }
    };
  }, [shouldRenderShield, isToolOpen, autoPortraitForTools, localOrientationMode]);

  useEffect(() => {
    return () => {
      void setNativeScreenOrientation('auto');
    };
  }, []);

  const cycleOrientationMode = () => {
    const order: FocusOrientationMode[] = ['portrait', 'landscape', 'auto'];
    const nextIdx = (order.indexOf(localOrientationMode) + 1) % order.length;
    const nextMode = order[nextIdx];

    setIsRotating(true);
    setLocalOrientationMode(nextMode);
    onUpdateOrientationMode?.(nextMode);

    if (nextMode === 'landscape') {
      setOrientationToast(
        isViewportLandscape || viewport.width >= 600
          ? 'Horizontal Desk Mode'
          : 'Horizontal Mode — rotating...'
      );
    } else if (nextMode === 'portrait') {
      setOrientationToast('Vertical (Portrait)');
    } else {
      setOrientationToast('Auto-Rotate');
    }

    window.setTimeout(() => {
      setIsRotating(false);
    }, 260);
  };

  // Watch browser fullscreen & visibility changes to deter escape in Strict / Kiosk modes
  useEffect(() => {
    if (!shouldRenderShield) return;

    setIsBrowserFullscreen(Boolean(document.fullscreenElement));

    const handleFsChange = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsBrowserFullscreen(fsActive);
      if (!fsActive && isStrictLock && !isBreakActive) {
        setDistractionNotice(
          'Screen remains locked inside LEARVEXA. Tap Re-enter Fullscreen to stay deep-focused.'
        );
      } else if (fsActive) {
        setDistractionNotice('');
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isStrictLock) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    // Push a guard history entry so browser Back does not silently exit the locked study view
    if (isStrictLock && typeof window !== 'undefined') {
      try {
        window.history.pushState({ vyroniqFocusLock: true }, '');
      } catch {
        // Ignore
      }
    }

    const handlePopState = () => {
      if (isStrictLock && typeof window !== 'undefined') {
        try {
          window.history.pushState({ vyroniqFocusLock: true }, '');
        } catch {
          // Ignore
        }
        setDistractionNotice('Back navigation is locked during Strict Focus.');
      }
    };

    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('popstate', handlePopState);

    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [shouldRenderShield, isStrictLock, isBreakActive]);

  // Cooldown countdown when Permanent Override pane is opened in Strict/Kiosk
  useEffect(() => {
    if (!showEmergencyModal || !showPermanentExitPane || !isStrictLock) {
      setUnlockCooldown(10);
      return;
    }
    if (unlockCooldown <= 0) return;
    const t = window.setTimeout(() => setUnlockCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [showEmergencyModal, showPermanentExitPane, isStrictLock, unlockCooldown]);

  if (!shouldRenderShield) return null;

  const isDarkTheme =
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : db.vitalPro.themeMode !== 'light';
  const activeSubject = db.subjects.find((s) => s.id === activeSession.subjectId);
  const totalSecs = Math.max(1, activeSession.plannedMinutes * 60);
  const progressPct = Math.min(
    100,
    Math.round(((totalSecs - activeSession.remainingSeconds) / totalSecs) * 100)
  );
  const pauseAllowed =
    activeSession.mode === 'Normal' &&
    db.preferences.focusAllowPauseInNormal !== false;
  const breaksRemaining = Math.max(
    0,
    activeSession.maxEmergencyBreaks - activeSession.emergencyBreakUsedCount
  );

  const requestEnterFullscreen = () => {
    try {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } catch {
      // Ignore if blocked by iframe policy
    }
  };

  const requestExitFullscreen = () => {
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // Ignore if blocked by iframe policy
    }
  };

  const canConfirmPermanentExit = isStrictLock
    ? unlockCooldown === 0 && unlockPhrase.trim().toUpperCase() === 'UNLOCK STUDY'
    : true;

  return createPortal(
    <div
      className="fixed inset-0 h-[100dvh] z-[90] bg-[#050607] text-white flex flex-col justify-between overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Focus Lock Active"
    >
      {/* Full HD Calm Background Layer (Memoized so 1s timer ticks never repaint bg image) */}
      {effectiveBgUrl && !isBreakActive && (
        <FocusBackgroundLayer
          bgUrl={effectiveBgUrl}
          isVideo={effectiveIsVideo}
          isLightNatureBg={isLightNatureBg}
          isRainyBg={isRainyBg}
          bgDimPercent={bgDimPercent}
          rainPaused={Boolean(activeSession.isPaused || activeSession.autoPausedAway)}
        />
      )}

      {/* Whitelisted In-Lock PDF Reader Layer */}
      {inLockTool === 'pdf' && !isBreakActive && (
        <div className="fixed inset-0 z-[95] bg-[#050607] text-[#F5F7F7] flex flex-col overflow-hidden h-[100dvh]">
          <div className="px-3 sm:px-5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 bg-[#0D1012] border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Lock className="w-4 h-4 text-[#00D68F] shrink-0" />
              <span className="font-mono tabular-nums text-sm font-bold text-[#00D68F] shrink-0">
                {formatMMSS(activeSession.remainingSeconds)}
              </span>
              <span className="hidden sm:inline text-xs font-medium text-[#929B9B] truncate">
                · {activeSubject?.name || 'Study'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setInLockTool('none')}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold shrink-0"
            >
              Back to Timer
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5">
            <PdfLibraryView
              db={db}
              focusLockEmbedded
              onAddPdfDocument={onAddPdfDocument}
              onRenamePdfDocument={onRenamePdfDocument}
              onDeletePdfDocument={onDeletePdfDocument}
              onUpdatePdfProgress={onUpdatePdfProgress}
              onAddStudyNote={onAddStudyNote}
              onUpdateStudyNote={onUpdateStudyNote}
              onDeleteStudyNote={onDeleteStudyNote}
              onSaveFlashcard={onSaveFlashcard}
              onDeleteFlashcard={onDeleteFlashcard}
            />
          </div>
        </div>
      )}

      {/* Whitelisted In-Lock Scientific Calculator Layer */}
      {inLockTool === 'calc' && !isBreakActive && (
        <div className="fixed inset-0 z-[95] bg-[#050607] text-[#F5F7F7] flex flex-col overflow-hidden h-[100dvh]">
          <div className="px-3 sm:px-5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 bg-[#0D1012] border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Lock className="w-4 h-4 text-[#00D68F] shrink-0" />
              <span className="font-mono tabular-nums text-sm font-bold text-[#00D68F] shrink-0">
                {formatMMSS(activeSession.remainingSeconds)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setInLockTool('none')}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold shrink-0"
            >
              Back to Timer
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 sm:p-6 max-w-4xl w-full mx-auto">
            <CalculatorView
              db={db}
              onAddCalculation={onAddCalculation}
              onClearHistory={onClearCalcHistory}
            />
          </div>
        </div>
      )}

      {/* Emergency Break Active Shield (Auto-Resumes Focus Lock at 00:00) */}
      {isBreakActive && activeSession.emergencyBreak ? (
        <div className="flex-1 flex flex-col justify-between p-5 sm:p-10 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-amber-400">
              <Coffee className="w-4 h-4" />
              <span>Emergency Break Active · App Remains Sealed</span>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#929B9B]">
              Study paused at {formatMMSS(activeSession.remainingSeconds)}
            </span>
          </div>

          <div className="my-auto py-8 flex flex-col items-center text-center max-w-xl mx-auto w-full">
            <p className="text-xs font-medium text-amber-400">
              Emergency Break ({activeSession.emergencyBreak.reason})
            </p>
            <h2 className="mt-2 text-xl sm:text-2xl font-semibold text-[#F5F7F7]">
              Study Lock Automatically Resumes When Break Ends
            </h2>

            <FocusTimerRing
              remainingSeconds={activeSession.emergencyBreak.remainingSeconds}
              progressPct={Math.min(
                100,
                Math.round(
                  ((activeSession.emergencyBreak.durationSeconds -
                    activeSession.emergencyBreak.remainingSeconds) /
                    Math.max(1, activeSession.emergencyBreak.durationSeconds)) *
                    100
                )
              )}
              strokeColor={isDarkTheme ? '#FBBF24' : '#D97706'}
              glowClass="bg-amber-400"
              statusLabel="Break Time"
              subLabel={`Resumes at ${formatEndClockFromRemaining(
                activeSession.emergencyBreak.remainingSeconds
              )}`}
              textColorClass="text-amber-300"
            />

            <p className="mt-5 text-xs text-[#929B9B] font-mono tabular-nums">
              Focus Lock &amp; {formatMMSS(activeSession.remainingSeconds)} study timer auto-resume at{' '}
              {formatEndClockFromRemaining(activeSession.emergencyBreak.remainingSeconds)}
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (db.preferences.focusFullscreenPreferred) {
                    requestEnterFullscreen();
                  }
                  onEndEmergencyBreakEarly();
                }}
                className="min-h-[46px] px-6 rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold hover:bg-[#00C07F] inline-flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                End Break &amp; Resume Study Now
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-white/[0.08] text-xs text-[#929B9B]">
            <span>
              {breaksRemaining} emergency break{breaksRemaining === 1 ? '' : 's'} remaining this session
            </span>
            <span>Navigation locked during break</span>
          </div>
        </div>
      ) : (
        /* Ultra-Clean Serene Locked Study Screen (Portrait + Horizontal Desk Clock) */
        <div
          className={`relative z-10 flex-1 flex flex-col justify-between ${
            useHorizontalDeskLayout
              ? 'pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.65rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]'
              : 'px-4 sm:px-8 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]'
          }`}
        >
          {/* Minimal Top Controls — optional current clock only when enabled in Settings (OFF by default) */}
          <div className="flex items-center justify-between gap-3 min-h-[38px]">
            <div className="min-w-0">
              {showCurrentClock && (
                <span
                  className={`text-xs font-mono tabular-nums px-2.5 py-1 rounded-full backdrop-blur-md border ${
                    isLightNatureBg
                      ? 'text-[#123126]/80 bg-white/55 border-[#123126]/12'
                      : 'text-white/60 bg-black/30 border-white/10'
                  }`}
                >
                  {currentClockText}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {selectedAmbientId !== 'none' && (
                <button
                  type="button"
                  onClick={() => setAmbientMuted((m) => !m)}
                  title={
                    ambientMuted
                      ? `Unmute ${ambientInfo.name}`
                      : `Mute ${ambientInfo.name}`
                  }
                  aria-label={
                    ambientMuted
                      ? `Unmute ${ambientInfo.name}`
                      : `Mute ${ambientInfo.name}`
                  }
                  className={`w-10 h-10 rounded-full border backdrop-blur-md flex items-center justify-center transition-colors ${
                    isLightNatureBg
                      ? ambientMuted
                        ? 'bg-white/55 border-[#123126]/15 text-[#123126]/55 hover:text-[#123126]'
                        : 'bg-white/75 border-[#0E9F6E]/45 text-[#0E9F6E]'
                      : ambientMuted
                      ? 'bg-black/35 border-white/15 text-white/60 hover:text-white'
                      : 'bg-black/45 border-[#00D68F]/45 text-[#00D68F]'
                  }`}
                >
                  {ambientMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={cycleOrientationMode}
                title={
                  localOrientationMode === 'portrait'
                    ? 'Screen: Vertical (tap for Horizontal Desk Mode)'
                    : localOrientationMode === 'landscape'
                    ? 'Screen: Horizontal Desk Mode (tap for Auto-Rotate)'
                    : 'Screen: Auto-Rotate (tap for Vertical)'
                }
                aria-label="Toggle screen orientation"
                className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                  isLightNatureBg
                    ? localOrientationMode === 'landscape'
                      ? 'bg-white/75 border-[#0E9F6E]/45 text-[#0E9F6E]'
                      : 'bg-white/55 border-[#123126]/12 text-[#123126]/75 hover:bg-white/75 hover:text-[#123126]'
                    : localOrientationMode === 'landscape'
                    ? 'bg-black/45 border-[#00D68F]/45 text-[#00D68F]'
                    : 'bg-black/35 border-white/15 text-white/75 hover:text-white'
                }`}
              >
                {localOrientationMode === 'auto' ? (
                  <RotateCw className="w-4 h-4" />
                ) : (
                  <Smartphone
                    className={`w-4 h-4 transition-transform duration-300 ${
                      localOrientationMode === 'landscape' ? 'rotate-90' : ''
                    }`}
                  />
                )}
              </button>

              {(activeSession.mode === 'Normal' ||
                (typeof document !== 'undefined' && document.fullscreenEnabled)) && (
                <button
                  type="button"
                  onClick={() => {
                    if (isBrowserFullscreen) {
                      requestExitFullscreen();
                    } else if (
                      typeof document !== 'undefined' &&
                      document.fullscreenEnabled &&
                      activeSession.mode !== 'Normal'
                    ) {
                      requestEnterFullscreen();
                    } else if (activeSession.mode === 'Normal') {
                      if (document.fullscreenElement) {
                        requestExitFullscreen();
                      } else {
                        requestEnterFullscreen();
                        // If WebView lacks true Fullscreen API, toggle cleanly to minimized view
                        if (typeof document !== 'undefined' && !document.fullscreenEnabled) {
                          onSetFullscreenOpen(false);
                        }
                      }
                    } else {
                      requestEnterFullscreen();
                    }
                  }}
                  title={
                    isBrowserFullscreen ||
                    (activeSession.mode === 'Normal' &&
                      typeof document !== 'undefined' &&
                      !document.fullscreenEnabled)
                      ? 'Exit Fullscreen'
                      : 'Enter Fullscreen'
                  }
                  aria-label={
                    isBrowserFullscreen ||
                    (activeSession.mode === 'Normal' &&
                      typeof document !== 'undefined' &&
                      !document.fullscreenEnabled)
                      ? 'Exit Fullscreen'
                      : 'Enter Fullscreen'
                  }
                  className={`h-10 px-3 rounded-full backdrop-blur-md border flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
                    isLightNatureBg
                      ? 'bg-white/60 border-[#123126]/12 text-[#123126]/85 hover:bg-white/80'
                      : 'bg-black/40 border-white/15 text-white/85 hover:text-white'
                  }`}
                >
                  {isBrowserFullscreen ||
                  (activeSession.mode === 'Normal' &&
                    typeof document !== 'undefined' &&
                    !document.fullscreenEnabled) ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">Exit Fullscreen</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">Enter Fullscreen</span>
                    </>
                  )}
                </button>
              )}

              {activeSession.mode !== 'Normal' && isNativeCapacitor() && (
                <button
                  type="button"
                  onClick={() => void startStrictScreenLock()}
                  title="Pin app screen"
                  aria-label="Pin app screen"
                  className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                    isLightNatureBg
                      ? 'bg-white/55 border-[#123126]/12 text-[#123126]/75 hover:text-[#0E9F6E]'
                      : 'bg-black/35 border-white/15 text-white/75 hover:text-[#00D68F]'
                  }`}
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}

              {activeSession.mode === 'Normal' && (
                <button
                  type="button"
                  onClick={() => {
                    requestExitFullscreen();
                    onSetFullscreenOpen(false);
                  }}
                  title="Minimize to normal view"
                  aria-label="Minimize to normal view"
                  className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                    isLightNatureBg
                      ? 'bg-white/55 border-[#123126]/12 text-[#123126]/75 hover:bg-white/75 hover:text-[#123126]'
                      : 'bg-black/35 border-white/15 text-white/75 hover:text-white'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Brief Orientation Switch Pill */}
          {orientationToast && (
            <div className="pointer-events-none fixed left-1/2 -translate-x-1/2 top-[max(3.75rem,calc(env(safe-area-inset-top)+3rem))] z-[96]">
              <div
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium backdrop-blur-md border shadow-lg whitespace-nowrap ${
                  isLightNatureBg
                    ? 'bg-white/80 border-[#123126]/15 text-[#123126]'
                    : 'bg-black/70 border-white/15 text-white'
                }`}
              >
                {orientationToast}
              </div>
            </div>
          )}

          {/* Unified Persistent Timer Container — GPU-composited swap prevents unmount/remount lag */}
          <div
            className={`my-auto flex items-center justify-center transform-gpu will-change-transform ${
              isRotating ? 'transition-none opacity-95' : 'transition-opacity duration-200 opacity-100'
            } ${
              useHorizontalDeskLayout
                ? 'flex-row gap-7 sm:gap-12 lg:gap-16 px-2'
                : 'flex-col gap-0'
            }`}
          >
            <FocusTimerRing
              remainingSeconds={activeSession.remainingSeconds}
              progressPct={progressPct}
              glassMode
              lightNatureMode={isLightNatureBg}
              deskMode={useHorizontalDeskLayout}
              subLabel={
                useHorizontalDeskLayout ||
                activeSession.isPaused ||
                activeSession.autoPausedAway
                  ? undefined
                  : `Ends ${formatEndClockFromRemaining(activeSession.remainingSeconds)}`
              }
              strokeColor={
                activeSession.autoPausedAway
                  ? isLightNatureBg
                    ? '#D97706'
                    : '#FBBF24'
                  : activeSession.isPaused
                  ? isLightNatureBg
                    ? '#2563EB'
                    : '#60A5FA'
                  : isLightNatureBg
                  ? '#0E9F6E'
                  : '#00D68F'
              }
              glowClass={
                activeSession.autoPausedAway
                  ? 'bg-amber-400'
                  : activeSession.isPaused
                  ? 'bg-[#438BFF]'
                  : isLightNatureBg
                  ? 'bg-emerald-300/60'
                  : 'bg-[#00D68F]'
              }
              statusLabel={
                activeSession.autoPausedAway
                  ? 'Auto-Paused'
                  : activeSession.isPaused
                  ? 'Paused'
                  : 'Focusing'
              }
            />

            {useHorizontalDeskLayout ? (
              <div
                className={`flex flex-col items-start justify-center min-w-[180px] max-w-[300px] rounded-3xl backdrop-blur-md border px-6 py-5 shadow-xl transform-gpu ${
                  isLightNatureBg
                    ? 'bg-white/55 border-[#123126]/12 text-[#123126]'
                    : 'bg-black/38 border-white/12 text-white'
                }`}
              >
                <span
                  className={`text-[11px] font-semibold uppercase tracking-[0.2em] ${
                    isLightNatureBg ? 'text-[#0E9F6E]' : 'text-[#00D68F]'
                  }`}
                >
                  Desk Focus Mode
                </span>
                <div className="mt-1.5 text-lg sm:text-xl font-semibold leading-snug line-clamp-2">
                  {activeSubject?.name || 'Deep Study Session'}
                </div>
                <div
                  className={`mt-1 text-xs font-mono tabular-nums ${
                    isLightNatureBg ? 'text-[#123126]/70' : 'text-white/70'
                  }`}
                >
                  {activeSession.autoPausedAway
                    ? 'Timer auto-paused while away'
                    : activeSession.isPaused
                    ? 'Timer paused'
                    : `Ends at ${formatEndClockFromRemaining(activeSession.remainingSeconds)}`}
                </div>
                {pauseAllowed && (
                  <div className="mt-5 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={onTogglePause}
                      aria-label={activeSession.isPaused ? 'Resume timer' : 'Pause timer'}
                      title={activeSession.isPaused ? 'Resume' : 'Pause'}
                      className={`h-11 px-4 rounded-full backdrop-blur-md border inline-flex items-center gap-2 text-xs font-semibold transition-colors shadow-sm ${
                        isLightNatureBg
                          ? 'bg-white/75 border-[#123126]/15 text-[#123126] hover:bg-white'
                          : 'bg-black/45 border-white/20 text-white hover:bg-black/65'
                      }`}
                    >
                      {activeSession.isPaused ? (
                        <>
                          <Play
                            className={`w-4 h-4 fill-current ${
                              isLightNatureBg ? 'text-[#0E9F6E]' : 'text-[#00D68F]'
                            }`}
                          />
                          Resume
                        </>
                      ) : (
                        <>
                          <Pause className="w-4 h-4" />
                          Pause
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onCompleteSession}
                      aria-label="Complete session"
                      title="Complete Session"
                      className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors shadow-sm shrink-0 ${
                        isLightNatureBg
                          ? 'bg-[#0E9F6E] hover:bg-[#059669] text-white'
                          : 'bg-[#00D68F]/90 hover:bg-[#00D68F] text-[#050607]'
                      }`}
                    >
                      <CheckCircle2 className="w-5 h-5" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              pauseAllowed && (
                <div className="mt-8 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onTogglePause}
                    aria-label={activeSession.isPaused ? 'Resume timer' : 'Pause timer'}
                    title={activeSession.isPaused ? 'Resume' : 'Pause'}
                    className={`w-12 h-12 rounded-full backdrop-blur-md border flex items-center justify-center transition-colors shadow-sm ${
                      isLightNatureBg
                        ? 'bg-white/65 border-[#123126]/15 text-[#123126] hover:bg-white/85'
                        : 'bg-black/40 border-white/20 text-white hover:bg-black/55'
                    }`}
                  >
                    {activeSession.isPaused ? (
                      <Play
                        className={`w-5 h-5 fill-current ml-0.5 ${
                          isLightNatureBg ? 'text-[#0E9F6E]' : 'text-[#00D68F]'
                        }`}
                      />
                    ) : (
                      <Pause className="w-5 h-5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onCompleteSession}
                    aria-label="Complete session"
                    title="Complete Session"
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors shadow-sm ${
                      isLightNatureBg
                        ? 'bg-[#0E9F6E] hover:bg-[#059669] text-white'
                        : 'bg-[#00D68F]/90 hover:bg-[#00D68F] text-[#050607]'
                    }`}
                  >
                    <CheckCircle2 className="w-5 h-5" />
                  </button>
                </div>
              )
            )}
          </div>

          {/* Minimal Floating Bottom Icon Dock */}
          <div className="flex items-center justify-center">
            <div
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-full backdrop-blur-md border shadow-xl ${
                isLightNatureBg
                  ? 'bg-white/60 border-[#123126]/12 shadow-[#123126]/5'
                  : 'bg-black/38 border-white/15 shadow-2xl'
              }`}
            >
              {activeSession.allowPdfInsideLock && (
                <button
                  type="button"
                  onClick={() => setInLockTool('pdf')}
                  title="PDF Reader"
                  aria-label="Open PDF Reader"
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                    isLightNatureBg
                      ? 'hover:bg-[#123126]/8 text-[#123126]/80 hover:text-[#123126]'
                      : 'hover:bg-white/10 text-white/80 hover:text-white'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNotesDrawer(true)}
                title="Quick Note"
                aria-label="Open Quick Note"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  isLightNatureBg
                    ? 'hover:bg-[#123126]/8 text-[#123126]/80 hover:text-[#123126]'
                    : 'hover:bg-white/10 text-white/80 hover:text-white'
                }`}
              >
                <FileText className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setInLockTool('calc')}
                title="Calculator"
                aria-label="Open Calculator"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  isLightNatureBg
                    ? 'hover:bg-[#123126]/8 text-[#123126]/80 hover:text-[#123126]'
                    : 'hover:bg-white/10 text-white/80 hover:text-white'
                }`}
              >
                <CalcIcon className="w-4 h-4" />
              </button>
              <span
                className={`w-px h-5 mx-0.5 ${
                  isLightNatureBg ? 'bg-[#123126]/15' : 'bg-white/15'
                }`}
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={() => {
                  setShowPermanentExitPane(false);
                  setUnlockPhrase('');
                  setUnlockCooldown(10);
                  setShowEmergencyModal(true);
                }}
                title="Break or Exit"
                aria-label="Emergency Break or Exit"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  isLightNatureBg
                    ? 'hover:bg-amber-600/12 text-[#123126]/70 hover:text-amber-700'
                    : 'hover:bg-amber-400/15 text-white/70 hover:text-amber-300'
                }`}
              >
                <Coffee className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Study Notes Modal (In-Lock) */}
      {showNotesDrawer && (
        <div className="fixed inset-0 z-[105] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="mobile-sheet-enter w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#121719] border border-white/[0.1] p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-4">
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#F5F7F7]">
                Quick Study Note
              </h3>
              <button
                type="button"
                onClick={() => setShowNotesDrawer(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={quickNoteTitle}
              onChange={(e) => setQuickNoteTitle(e.target.value)}
              placeholder="Note title (e.g., Key Formula)"
              className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 py-2.5 text-sm text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]"
            />
            <textarea
              rows={4}
              value={quickNoteBody}
              onChange={(e) => setQuickNoteBody(e.target.value)}
              placeholder="Write concise notes without breaking Focus Lock..."
              className="w-full rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 py-2.5 text-sm text-[#F5F7F7] placeholder:text-[#929B9B] focus:outline-none focus:border-[#00D68F]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNotesDrawer(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0D1012] text-xs font-medium text-[#929B9B]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (quickNoteBody.trim()) {
                    onSaveQuickNote(
                      activeSession.subjectId,
                      quickNoteTitle.trim() || 'Focus Session Note',
                      quickNoteBody.trim()
                    );
                    setQuickNoteTitle('');
                    setQuickNoteBody('');
                    setShowNotesDrawer(false);
                  }
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
              >
                Save Locally
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Timed Emergency Break (Auto-Resumes) + Strict Override Modal */}
      {showEmergencyModal && (
        <div className="fixed inset-0 z-[105] bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="mobile-sheet-enter w-full sm:max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#121719] border border-white/[0.12] p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-5">
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#F5F7F7]">
                Emergency Break &amp; Session Override
              </h3>
              <button
                type="button"
                onClick={() => setShowEmergencyModal(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#0D1012] text-[#929B9B] hover:text-[#F5F7F7]"
                aria-label="Return to study"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Section 1: Timed Emergency Break that auto-resumes Focus */}
            <div className="rounded-xl bg-[#0D1012] border border-amber-500/30 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
                  <Coffee className="w-4 h-4" />
                  <span>Timed Emergency Break</span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#929B9B]">
                  {breaksRemaining} of {activeSession.maxEmergencyBreaks} left
                </span>
              </div>
              <p className="text-xs text-[#929B9B] leading-relaxed">
                Freezes your study timer safely while keeping the app locked. As soon as the break timer hits 00:00, your study timer restarts automatically.
              </p>

              <div className="grid grid-cols-3 gap-2">
                {BREAK_DURATION_CHOICES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={breaksRemaining <= 0}
                    onClick={() => setSelectedBreakMins(m)}
                    className={`min-h-[40px] rounded-xl text-xs font-mono font-semibold border transition-colors disabled:opacity-40 ${
                      selectedBreakMins === m
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                        : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    {m} min break
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_BREAK_REASONS.map((reasonText) => (
                  <button
                    key={reasonText}
                    type="button"
                    onClick={() => setBreakReason(reasonText)}
                    className={`min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg text-[11px] border ${
                      breakReason === reasonText
                        ? 'bg-[#171D20] border-white/25 text-[#F5F7F7]'
                        : 'bg-[#121719] border-white/[0.06] text-[#929B9B]'
                    }`}
                  >
                    {reasonText}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={breakReason}
                onChange={(e) => setBreakReason(e.target.value)}
                placeholder="Reason (e.g., water, urgent call)"
                className="w-full min-h-[40px] rounded-xl bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7] placeholder:text-[#929B9B]"
              />

              <button
                type="button"
                disabled={breaksRemaining <= 0}
                onClick={() => {
                  onStartEmergencyBreak(selectedBreakMins, breakReason);
                  setShowEmergencyModal(false);
                }}
                className="w-full min-h-[44px] rounded-xl bg-amber-500 text-[#050607] text-xs font-semibold hover:bg-amber-400 disabled:opacity-40"
              >
                {breaksRemaining > 0
                  ? `Start ${selectedBreakMins}m Emergency Break (Auto-Resumes)`
                  : 'Emergency Break Limit Reached'}
              </button>
            </div>

            {/* Section 2: Strict Permanent Abort (collapsed by default) */}
            <div className="pt-2 border-t border-white/[0.08] space-y-3">
              {!showPermanentExitPane ? (
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setShowEmergencyModal(false)}
                    className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
                  >
                    Return to Study Lock
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPermanentExitPane(true)}
                    className="text-xs text-red-400 hover:underline"
                  >
                    Permanent Abort Session
                  </button>
                </div>
              ) : (
                <div className="rounded-xl bg-red-500/8 border border-red-500/30 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-red-400">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Permanent Session Cancellation</span>
                  </div>
                  <p className="text-xs text-[#929B9B] leading-relaxed">
                    {isStrictLock
                      ? 'Strict Mode friction active: wait for the cooldown and type UNLOCK STUDY to terminate your session early.'
                      : 'Exiting early logs this session as an interruption in your Focus history.'}
                  </p>

                  {isStrictLock && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-mono tabular-nums text-amber-300">
                        {unlockCooldown > 0
                          ? `Cooldown remaining: ${unlockCooldown}s — take a breath and keep studying`
                          : 'Cooldown finished. Type UNLOCK STUDY below to override:'}
                      </div>
                      <input
                        type="text"
                        value={unlockPhrase}
                        onChange={(e) => setUnlockPhrase(e.target.value)}
                        placeholder="Type UNLOCK STUDY"
                        className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-red-500/30 px-3 text-xs font-mono text-[#F5F7F7]"
                      />
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEmergencyModal(false)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] text-xs font-medium text-[#F5F7F7]"
                    >
                      Keep Studying
                    </button>
                    <button
                      type="button"
                      disabled={!canConfirmPermanentExit}
                      onClick={() => {
                        if (document.fullscreenElement) {
                          document.exitFullscreen?.().catch(() => {});
                        }
                        onEmergencyExit(breakReason.trim() || 'Manual override exit');
                        setShowEmergencyModal(false);
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-red-500 text-white text-xs font-semibold disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      Confirm Abort
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
