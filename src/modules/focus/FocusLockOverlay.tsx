import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BellOff,
  BookOpen,
  Calculator as CalcIcon,
  CheckCircle2,
  Coffee,
  Eye,
  EyeOff,
  FileText,
  Headphones,
  Image as ImageIcon,
  ImageOff,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  PhoneCall,
  Play,
  RotateCw,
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
  getNativeDndStatus,
  setNativeScreenOrientation,
  startStrictScreenLock,
} from '../../core/nativeAndroid';
import {
  FOCUS_AMBIENT_SOUNDS,
  focusAmbientEngine,
  getAmbientSoundInfo,
} from '../../core/focusAmbientEngine';
import {
  DEFAULT_FOCUS_BG_PRESET,
  getCachedCustomBgSync,
  isLightNaturePreset,
  isRainyPreset,
  isWallpaperDecoded,
  loadCachedCustomBackground,
  preloadAllFocusWallpapers,
  preloadFocusWallpaper,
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
  onUpdateAmbientPrefs?: (patch: {
    focusAmbientSound?: AmbientSoundId;
    focusAmbientVolume?: number;
  }) => void;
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
      {/* Soft GPU-only breathing ambient aura behind the ring (no heavy blur-3xl shader) */}
      <div
        className={`pointer-events-none absolute -inset-4 rounded-full transition-colors duration-700 ${
          isActivelyFocusing
            ? 'focus-timer-breathe'
            : 'opacity-20 dark:opacity-30'
        }`}
        style={{
          background: isAmberState
            ? 'radial-gradient(circle, rgba(251,191,36,0.34) 0%, rgba(245,158,11,0.12) 42%, transparent 70%)'
            : isBlueState
            ? 'radial-gradient(circle, rgba(96,165,250,0.34) 0%, rgba(6,182,212,0.12) 42%, transparent 70%)'
            : 'radial-gradient(circle, rgba(0,214,143,0.32) 0%, rgba(6,182,212,0.11) 42%, transparent 70%)',
        }}
        aria-hidden="true"
      />
      <svg
        viewBox="0 0 280 280"
        className={`w-full h-full -rotate-90 ${
          isActivelyFocusing
            ? 'focus-timer-arc-glow'
            : 'drop-shadow-[0_10px_20px_rgba(15,23,42,0.08)]'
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
    <div
      className="focus-bg-layer"
      style={{ backgroundColor: isLightNatureBg ? '#DCEEE2' : '#070A0D' }}
    >
      {isVideo ? (
        <video
          key={bgUrl}
          src={bgUrl}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          className="focus-bg-media"
        />
      ) : (
        <img
          src={bgUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="sync"
          draggable={false}
          className="focus-bg-media"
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
          className={`pointer-events-none absolute -top-[240px] left-0 -right-[32px] bottom-0 ${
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
  onUpdateAmbientPrefs,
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
  const [actionToast, setActionToast] = useState('');
  const [showSoundPicker, setShowSoundPicker] = useState(false);
  const historyPushedRef = React.useRef(false);

  const isStrictLock =
    activeSession.mode === 'Strict' || activeSession.mode === 'DedicatedKiosk';
  const isBreakActive = Boolean(activeSession.emergencyBreak?.active);
  const [ambientMuted, setAmbientMuted] = useState(false);
  const [dndGranted, setDndGranted] = useState(false);
  const [hideBgImage, setHideBgImage] = useState(false);
  const [hideUiForWallpaper, setHideUiForWallpaper] = useState(false);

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
  const rotationTimerRef = React.useRef<number | null>(null);
  const overlayRootRef = React.useRef<HTMLDivElement | null>(null);
  const rotateFreezeTimerRef = React.useRef<number | null>(null);
  const lastIsLandscapeRef = React.useRef<boolean>(
    typeof window !== 'undefined' ? window.innerWidth > window.innerHeight : false
  );
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));
  const initialCustomBg =
    bgPreset === 'custom'
      ? getCachedCustomBgSync(db.preferences.focusBgCustomName)
      : null;
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(
    () => initialCustomBg?.url ?? null
  );
  const [customBgMime, setCustomBgMime] = useState<string>(
    () => initialCustomBg?.mimeType ?? ''
  );
  const [currentClockText, setCurrentClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    setLocalOrientationMode(savedOrientationMode);
  }, [savedOrientationMode]);

  useEffect(() => {
    let rafId: number | null = null;
    const pulseRotationFreeze = () => {
      const node = overlayRootRef.current;
      if (!node) return;
      node.classList.add('focus-overlay-rotating');
      if (rotateFreezeTimerRef.current !== null) {
        window.clearTimeout(rotateFreezeTimerRef.current);
      }
      rotateFreezeTimerRef.current = window.setTimeout(() => {
        rotateFreezeTimerRef.current = null;
        overlayRootRef.current?.classList.remove('focus-overlay-rotating');
      }, 170);
    };

    const commitViewport = () => {
      rafId = null;
      const w = window.visualViewport ? Math.round(window.visualViewport.width) : window.innerWidth;
      const h = window.visualViewport ? Math.round(window.visualViewport.height) : window.innerHeight;
      const nowLandscape = w > h;
      if (nowLandscape !== lastIsLandscapeRef.current) {
        lastIsLandscapeRef.current = nowLandscape;
        pulseRotationFreeze();
      }
      setViewport((prev) =>
        prev.width === w && prev.height === h ? prev : { width: w, height: h }
      );
    };

    const scheduleViewportUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(commitViewport);
    };

    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(orientation: landscape)')
        : null;
    const onMqChange = () => {
      pulseRotationFreeze();
      scheduleViewportUpdate();
    };

    window.addEventListener('resize', scheduleViewportUpdate, { passive: true });
    window.addEventListener('orientationchange', onMqChange, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleViewportUpdate, { passive: true });
    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onMqChange);
      } else {
        mq.addListener(onMqChange);
      }
    }
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (rotateFreezeTimerRef.current !== null) {
        window.clearTimeout(rotateFreezeTimerRef.current);
        rotateFreezeTimerRef.current = null;
      }
      window.removeEventListener('resize', scheduleViewportUpdate);
      window.removeEventListener('orientationchange', onMqChange);
      window.visualViewport?.removeEventListener('resize', scheduleViewportUpdate);
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', onMqChange);
        } else {
          mq.removeListener(onMqChange);
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!orientationToast) return;
    const id = window.setTimeout(() => setOrientationToast(''), 2200);
    return () => window.clearTimeout(id);
  }, [orientationToast]);

  useEffect(() => {
    if (!actionToast) return;
    const id = window.setTimeout(() => setActionToast(''), 2400);
    return () => window.clearTimeout(id);
  }, [actionToast]);

  useEffect(() => {
    if (!distractionNotice) return;
    const id = window.setTimeout(() => setDistractionNotice(''), 4200);
    return () => window.clearTimeout(id);
  }, [distractionNotice]);

  useEffect(() => {
    if (!awayNotice || !onDismissAwayNotice) return;
    const id = window.setTimeout(() => onDismissAwayNotice(), 6500);
    return () => window.clearTimeout(id);
  }, [awayNotice, onDismissAwayNotice]);

  // Allow Android hardware Back button to close inner overlays/tools without exiting Focus Lock
  useEffect(() => {
    const onFocusBack = (evt: Event) => {
      if (showEmergencyModal) {
        evt.preventDefault();
        setShowEmergencyModal(false);
      } else if (showNotesDrawer) {
        evt.preventDefault();
        setShowNotesDrawer(false);
      } else if (showSoundPicker) {
        evt.preventDefault();
        setShowSoundPicker(false);
      } else if (inLockTool !== 'none') {
        evt.preventDefault();
        setInLockTool('none');
      }
    };
    window.addEventListener('learvexa:focus-back-intercept', onFocusBack);
    return () => window.removeEventListener('learvexa:focus-back-intercept', onFocusBack);
  }, [showEmergencyModal, showNotesDrawer, showSoundPicker, inLockTool]);

  useEffect(() => {
    if (!isStrictLock || !isNativeCapacitor()) {
      setDndGranted(false);
      return;
    }
    let active = true;
    const refresh = () => {
      void getNativeDndStatus().then((status) => {
        if (active) setDndGranted(Boolean(status.supported && status.granted));
      });
    };
    refresh();
    const onVis = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isStrictLock, activeSession.mode]);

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

  // Load custom wallpaper through singleton cache (zero IndexedDB re-read or revoke flash)
  useEffect(() => {
    let active = true;
    if (bgPreset !== 'custom') {
      return;
    }
    const syncHit = getCachedCustomBgSync(db.preferences.focusBgCustomName);
    if (syncHit) {
      setCustomBgUrl(syncHit.url);
      setCustomBgMime(syncHit.mimeType);
      return;
    }
    loadCachedCustomBackground(db.preferences.focusBgCustomName).then((cached) => {
      if (!active) return;
      if (!cached) {
        setCustomBgUrl(null);
        setCustomBgMime('');
        return;
      }
      setCustomBgUrl(cached.url);
      setCustomBgMime(cached.mimeType);
    });
    return () => {
      active = false;
    };
  }, [bgPreset, db.preferences.focusBgCustomName]);

  const presetBgUrl = resolvePresetBgUrl(bgPreset);
  const targetBgUrl =
    bgPreset === 'custom' && customBgUrl ? customBgUrl : presetBgUrl;
  const targetIsVideo =
    bgPreset === 'custom' && Boolean(customBgUrl) && customBgMime.startsWith('video/');

  // Keep previous wallpaper visible until the new one finishes decoding (zero blank frame)
  const [displayedBg, setDisplayedBg] = useState<{ url: string | null; isVideo: boolean }>(() => ({
    url: targetBgUrl,
    isVideo: targetIsVideo,
  }));

  useEffect(() => {
    preloadAllFocusWallpapers(targetBgUrl);
  }, [targetBgUrl]);

  useEffect(() => {
    if (targetBgUrl === displayedBg.url && targetIsVideo === displayedBg.isVideo) {
      return;
    }
    if (!targetBgUrl || targetIsVideo || isWallpaperDecoded(targetBgUrl)) {
      setDisplayedBg({ url: targetBgUrl, isVideo: targetIsVideo });
      return;
    }
    let cancelled = false;
    preloadFocusWallpaper(targetBgUrl).then(() => {
      if (!cancelled) {
        setDisplayedBg({ url: targetBgUrl, isVideo: false });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [targetBgUrl, targetIsVideo, displayedBg.url, displayedBg.isVideo]);

  const effectiveBgUrl = displayedBg.url;
  const effectiveIsVideo = displayedBg.isVideo;

  const selectedAmbientId: AmbientSoundId =
    db.preferences.focusAmbientSound ?? 'none';
  const ambientVolume = db.preferences.focusAmbientVolume ?? 45;
  const ambientInfo = getAmbientSoundInfo(selectedAmbientId);
  const [localAmbientVolume, setLocalAmbientVolume] = useState(ambientVolume);
  const volumeSaveTimerRef = React.useRef<number | null>(null);

  useEffect(() => {
    setLocalAmbientVolume(ambientVolume);
  }, [ambientVolume]);

  useEffect(() => {
    return () => {
      if (volumeSaveTimerRef.current !== null) {
        window.clearTimeout(volumeSaveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    historyPushedRef.current = false;
  }, [activeSession.sessionId]);

  // Sync offline ambient soundscape with active session running/paused/break & foreground return
  useEffect(() => {
    const shouldPlay =
      selectedAmbientId !== 'none' &&
      !ambientMuted &&
      activeSession.isRunning &&
      !activeSession.isPaused &&
      !activeSession.autoPausedAway &&
      !isBreakActive;

    if (shouldPlay) {
      focusAmbientEngine.start(selectedAmbientId, localAmbientVolume);
    } else {
      focusAmbientEngine.stop();
    }

    const onVis = () => {
      if (document.visibilityState === 'visible' && shouldPlay) {
        focusAmbientEngine.start(selectedAmbientId, localAmbientVolume);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [
    selectedAmbientId,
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

    const node = overlayRootRef.current;
    if (node) {
      node.classList.add('focus-overlay-rotating');
      if (rotateFreezeTimerRef.current !== null) {
        window.clearTimeout(rotateFreezeTimerRef.current);
      }
      rotateFreezeTimerRef.current = window.setTimeout(() => {
        rotateFreezeTimerRef.current = null;
        overlayRootRef.current?.classList.remove('focus-overlay-rotating');
      }, 170);
    }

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
  };

  // Watch browser fullscreen & enforce automatic fullscreen in Strict / Kiosk modes (no manual button)
  useEffect(() => {
    if (!shouldRenderShield) return;

    const tryAutoFullscreen = () => {
      if (!isStrictLock) return;
      if (typeof document === 'undefined' || !document.fullscreenEnabled) return;
      if (document.fullscreenElement) return;
      try {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } catch {
        // Ignore if blocked by iframe/browser policy until user gesture
      }
    };

    setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    if (isStrictLock && !isBreakActive) {
      tryAutoFullscreen();
    }

    const handleFsChange = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsBrowserFullscreen(fsActive);
      if (!fsActive && isStrictLock && !isBreakActive) {
        setDistractionNotice(
          'Screen stays locked in fullscreen. Tap anywhere to restore.'
        );
      } else if (fsActive) {
        setDistractionNotice('');
      }
    };

    // If the browser blocked auto-fullscreen (e.g. scheduled auto-lock without gesture) or user exited it,
    // silently restore fullscreen on the very next tap inside Strict / Kiosk Lock.
    const handlePointerRestoreFs = () => {
      if (isStrictLock && !isBreakActive && !document.fullscreenElement) {
        tryAutoFullscreen();
      }
    };

    const handleVisRestoreFs = () => {
      if (
        document.visibilityState === 'visible' &&
        isStrictLock &&
        !isBreakActive &&
        !document.fullscreenElement
      ) {
        tryAutoFullscreen();
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isStrictLock) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    // Push ONE guard history entry per Strict session so Back does not silently exit or spam history
    if (isStrictLock && !historyPushedRef.current && typeof window !== 'undefined') {
      try {
        window.history.pushState({ vyroniqFocusLock: true }, '');
        historyPushedRef.current = true;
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
    document.addEventListener('visibilitychange', handleVisRestoreFs);
    document.addEventListener('pointerdown', handlePointerRestoreFs, { passive: true });
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('popstate', handlePopState);

    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('visibilitychange', handleVisRestoreFs);
      document.removeEventListener('pointerdown', handlePointerRestoreFs);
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
      ref={overlayRootRef}
      className="fixed inset-0 h-[100dvh] z-[90] bg-[#070A0D] text-white flex flex-col justify-between overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Focus Lock Active"
    >
      {/* Full HD Calm Background Layer (Memoized so 1s timer ticks never repaint bg image) */}
      {effectiveBgUrl && !hideBgImage && !isBreakActive && (
        <FocusBackgroundLayer
          bgUrl={effectiveBgUrl}
          isVideo={effectiveIsVideo}
          isLightNatureBg={isLightNatureBg}
          isRainyBg={isRainyBg}
          bgDimPercent={hideUiForWallpaper ? 10 : bgDimPercent}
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
          <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 sm:px-4 sm:py-3">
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
        <div
          className={`flex-1 flex flex-col justify-between bg-slate-50 dark:bg-[#090C10] text-slate-900 dark:text-[#F5F7F7] ${
            useHorizontalDeskLayout
              ? 'pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]'
              : 'p-5 sm:p-10 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400">
              <Coffee className="w-4 h-4 shrink-0" />
              <span className="truncate">Emergency Break · App Locked</span>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-[#929B9B] shrink-0">
              Paused at {formatMMSS(activeSession.remainingSeconds)}
            </span>
          </div>

          <div
            className={`my-auto flex items-center justify-center w-full mx-auto ${
              useHorizontalDeskLayout
                ? 'flex-row gap-8 sm:gap-12 max-w-3xl py-2'
                : 'flex-col text-center max-w-xl py-6'
            }`}
          >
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
              deskMode={useHorizontalDeskLayout}
              subLabel={`Resumes at ${formatEndClockFromRemaining(
                activeSession.emergencyBreak.remainingSeconds
              )}`}
              textColorClass="text-amber-700 dark:text-amber-300"
            />

            <div
              className={`flex flex-col ${
                useHorizontalDeskLayout ? 'items-start text-left max-w-sm' : 'items-center text-center mt-5'
              }`}
            >
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                {activeSession.emergencyBreak.reason}
              </p>
              <h2 className="mt-1.5 text-lg sm:text-2xl font-semibold text-slate-900 dark:text-[#F5F7F7]">
                Focus Lock resumes automatically at 00:00
              </h2>
              <p className="mt-2 text-xs text-slate-500 dark:text-[#929B9B] font-mono tabular-nums">
                {formatMMSS(activeSession.remainingSeconds)} study left · Resumes{' '}
                {formatEndClockFromRemaining(activeSession.emergencyBreak.remainingSeconds)}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (isStrictLock || db.preferences.focusFullscreenPreferred) {
                    requestEnterFullscreen();
                  }
                  onEndEmergencyBreakEarly();
                }}
                className="mt-6 min-h-[46px] px-6 rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold hover:bg-[#00C07F] inline-flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                End Break &amp; Resume
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-white/[0.08] text-xs text-slate-500 dark:text-[#929B9B]">
            <span>
              {breaksRemaining} break{breaksRemaining === 1 ? '' : 's'} left this session
            </span>
            <span>App stays sealed during break</span>
          </div>
        </div>
      ) : (
        /* Ultra-Clean Serene Locked Study Screen (Portrait + Horizontal Desk Clock) */
        <div
          onClick={
            hideUiForWallpaper && !isToolOpen
              ? () => setHideUiForWallpaper(false)
              : undefined
          }
          className={`relative z-10 flex-1 flex flex-col justify-between ${
            useHorizontalDeskLayout
              ? 'pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.65rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]'
              : 'px-4 sm:px-8 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]'
          } ${hideUiForWallpaper ? 'cursor-pointer' : ''}`}
        >
          {hideUiForWallpaper && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setHideUiForWallpaper(false);
              }}
              aria-label="Show focus controls"
              className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[96] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/45 border border-white/20 backdrop-blur-md text-xs font-medium text-white/90 hover:bg-black/60"
            >
              <Eye className="w-3.5 h-3.5 text-[#00D68F]" />
              <span>Tap anywhere to show timer</span>
            </button>
          )}
          {/* Minimal Top Controls — optional current clock only when enabled in Settings (OFF by default) */}
          <div className={`flex items-center justify-between gap-3 min-h-[38px] transition-opacity duration-200 ${hideUiForWallpaper ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
            <div className="min-w-0 flex items-center gap-2 flex-wrap">
              {showCurrentClock && (
                <span
                  className={`text-xs font-mono tabular-nums px-2.5 py-1 rounded-full backdrop-blur-sm border ${
                    isLightNatureBg
                      ? 'text-[#123126]/80 bg-white/55 border-[#123126]/12'
                      : 'text-white/60 bg-black/30 border-white/10'
                  }`}
                >
                  {currentClockText}
                </span>
              )}
              {isStrictLock && isNativeCapacitor() && dndGranted && (
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full backdrop-blur-sm border ${
                    isLightNatureBg
                      ? 'text-[#123126]/85 bg-white/60 border-[#123126]/15'
                      : 'text-white/75 bg-black/35 border-white/12'
                  }`}
                >
                  {activeSession.mode === 'Strict' ? (
                    <>
                      <BellOff className="w-3 h-3 text-[#00D68F]" />
                      DND: Silence
                    </>
                  ) : (
                    <>
                      <PhoneCall className="w-3 h-3 text-[#00D68F]" />
                      DND: Calls &amp; Msgs
                    </>
                  )}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowSoundPicker((v) => !v)}
                  title={`Sound: ${ambientInfo.name}`}
                  aria-label="Choose focus ambient sound"
                  className={`w-10 h-10 rounded-full border backdrop-blur-sm flex items-center justify-center transition-colors ${
                    isLightNatureBg
                      ? selectedAmbientId === 'none' || ambientMuted
                        ? 'bg-white/55 border-[#123126]/15 text-[#123126]/65 hover:text-[#123126]'
                        : 'bg-white/75 border-[#0E9F6E]/45 text-[#0E9F6E]'
                      : selectedAmbientId === 'none' || ambientMuted
                      ? 'bg-black/35 border-white/15 text-white/65 hover:text-white'
                      : 'bg-black/45 border-[#00D68F]/45 text-[#00D68F]'
                  }`}
                >
                  {selectedAmbientId === 'none' || ambientMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>

                {showSoundPicker && (
                  <>
                    <div
                      className="fixed inset-0 z-[96]"
                      onClick={() => setShowSoundPicker(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-[#141A1D] border border-[#263036] text-[#EEF2F4] p-3 shadow-2xl z-[97] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold flex items-center gap-1.5">
                        <Headphones className="w-3.5 h-3.5 text-[#00D68F]" />
                        Focus Sound
                      </span>
                      <div className="flex items-center gap-1.5">
                        {selectedAmbientId !== 'none' && (
                          <button
                            type="button"
                            onClick={() => setAmbientMuted((m) => !m)}
                            className="text-[11px] font-medium px-2 py-0.5 rounded-lg bg-[#0D1012] border border-[#263036] text-[#9AA5A8] hover:text-[#EEF2F4]"
                          >
                            {ambientMuted ? 'Unmute' : 'Mute'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowSoundPicker(false)}
                          aria-label="Close sound menu"
                          className="p-1 text-[#9AA5A8] hover:text-[#EEF2F4]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {selectedAmbientId !== 'none' && (
                      <div className="flex items-center gap-2 px-1">
                        <Volume2 className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={localAmbientVolume}
                          aria-label="Ambient sound volume"
                          onChange={(e) => {
                            const vol = Number(e.target.value);
                            setLocalAmbientVolume(vol);
                            focusAmbientEngine.setVolume(vol);
                            if (volumeSaveTimerRef.current !== null) {
                              window.clearTimeout(volumeSaveTimerRef.current);
                            }
                            volumeSaveTimerRef.current = window.setTimeout(() => {
                              volumeSaveTimerRef.current = null;
                              onUpdateAmbientPrefs?.({ focusAmbientVolume: vol });
                            }, 220);
                          }}
                          className="flex-1 accent-[#00D68F]"
                        />
                        <span className="text-[11px] font-mono tabular-nums w-8 text-right text-[#9AA5A8]">
                          {localAmbientVolume}%
                        </span>
                      </div>
                    )}

                    <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
                      {FOCUS_AMBIENT_SOUNDS.map((sound) => {
                        const active = selectedAmbientId === sound.id;
                        return (
                          <button
                            key={sound.id}
                            type="button"
                            onClick={() => {
                              setAmbientMuted(false);
                              onUpdateAmbientPrefs?.({ focusAmbientSound: sound.id });
                              if (sound.id === 'none') {
                                focusAmbientEngine.stop();
                              } else {
                                focusAmbientEngine.start(sound.id, localAmbientVolume);
                              }
                            }}
                            className={`w-full text-left px-2.5 py-2 rounded-xl border transition-colors ${
                              active
                                ? 'bg-[#00D68F]/15 border-[#00D68F]/50 text-[#00D68F]'
                                : 'bg-[#0E1316] border-[#263036] text-[#EEF2F4] hover:border-[#3A474F]'
                            }`}
                          >
                            <div className="text-xs font-medium truncate">{sound.name}</div>
                            <div className="text-[10px] text-[#9AA5A8] truncate">
                              {sound.subtitle}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  </>
                )}
              </div>

              {effectiveBgUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setHideBgImage((prev) => {
                        const next = !prev;
                        if (next) setHideUiForWallpaper(false);
                        return next;
                      });
                    }}
                    title={hideBgImage ? 'Show background image' : 'Hide background image'}
                    aria-label={hideBgImage ? 'Show background image' : 'Hide background image'}
                    className={`w-10 h-10 rounded-full backdrop-blur-sm border flex items-center justify-center transition-colors ${
                      hideBgImage
                        ? 'bg-black/45 border-[#00D68F]/45 text-[#00D68F]'
                        : isLightNatureBg
                        ? 'bg-white/55 border-[#123126]/12 text-[#123126]/75 hover:bg-white/75 hover:text-[#123126]'
                        : 'bg-black/35 border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    {hideBgImage ? (
                      <ImageIcon className="w-4 h-4" />
                    ) : (
                      <ImageOff className="w-4 h-4" />
                    )}
                  </button>

                  {!hideBgImage && (
                    <button
                      type="button"
                      onClick={() => setHideUiForWallpaper(true)}
                      title="Hide timer & controls (view full wallpaper)"
                      aria-label="Hide timer and controls"
                      className={`w-10 h-10 rounded-full backdrop-blur-sm border flex items-center justify-center transition-colors ${
                        isLightNatureBg
                          ? 'bg-white/55 border-[#123126]/12 text-[#123126]/75 hover:bg-white/75 hover:text-[#123126]'
                          : 'bg-black/35 border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      <EyeOff className="w-4 h-4" />
                    </button>
                  )}
                </>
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
                className={`w-10 h-10 rounded-full backdrop-blur-sm border flex items-center justify-center transition-colors ${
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

              {activeSession.mode === 'Normal' && (
                <button
                  type="button"
                  onClick={() => {
                    if (isBrowserFullscreen || document.fullscreenElement) {
                      requestExitFullscreen();
                    } else {
                      requestEnterFullscreen();
                      // If WebView lacks true Fullscreen API, toggle cleanly to minimized view
                      if (typeof document !== 'undefined' && !document.fullscreenEnabled) {
                        onSetFullscreenOpen(false);
                      }
                    }
                  }}
                  title={
                    isBrowserFullscreen ||
                    (typeof document !== 'undefined' && !document.fullscreenEnabled)
                      ? 'Exit Fullscreen'
                      : 'Enter Fullscreen'
                  }
                  aria-label={
                    isBrowserFullscreen ||
                    (typeof document !== 'undefined' && !document.fullscreenEnabled)
                      ? 'Exit Fullscreen'
                      : 'Enter Fullscreen'
                  }
                  className={`h-10 px-3 rounded-full backdrop-blur-sm border flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
                    isLightNatureBg
                      ? 'bg-white/60 border-[#123126]/12 text-[#123126]/85 hover:bg-white/80'
                      : 'bg-black/40 border-white/15 text-white/85 hover:text-white'
                  }`}
                >
                  {isBrowserFullscreen ||
                  (typeof document !== 'undefined' && !document.fullscreenEnabled) ? (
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
                  onClick={() => {
                    void startStrictScreenLock().then((locked) => {
                      setActionToast(
                        locked
                          ? 'Screen pinned for deep focus'
                          : 'Tap Pin on Android prompt if shown'
                      );
                    });
                  }}
                  title="Pin app screen"
                  aria-label="Pin app screen"
                  className={`w-10 h-10 rounded-full backdrop-blur-sm border flex items-center justify-center transition-colors ${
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
                  className={`w-10 h-10 rounded-full backdrop-blur-sm border flex items-center justify-center transition-colors ${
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

          {/* Brief Status, Orientation & Away/Distraction Notices */}
          {(orientationToast || actionToast || distractionNotice || awayNotice) && (
            <div className="fixed left-1/2 -translate-x-1/2 top-[max(3.75rem,calc(env(safe-area-inset-top)+3rem))] z-[96] flex flex-col items-center gap-2 max-w-[92vw]">
              {(orientationToast || actionToast) && (
                <div
                  className={`pointer-events-none px-3.5 py-1.5 rounded-full text-xs font-medium backdrop-blur-sm border shadow-lg whitespace-nowrap ${
                    isLightNatureBg
                      ? 'bg-white/85 border-[#123126]/15 text-[#123126]'
                      : 'bg-black/75 border-white/15 text-white'
                  }`}
                >
                  {actionToast || orientationToast}
                </div>
              )}
              {distractionNotice && (
                <div className="pointer-events-none px-3.5 py-2 rounded-2xl text-xs font-medium bg-[#141A1D]/92 border border-amber-400/40 text-[#FCD34D] shadow-xl text-center">
                  {distractionNotice}
                </div>
              )}
              {awayNotice && (
                <div className="px-3.5 py-2 rounded-2xl text-xs font-medium bg-[#141A1D]/95 border border-[#00D68F]/45 text-[#EEF2F4] shadow-xl flex items-center gap-2.5">
                  <span className="leading-snug">{awayNotice}</span>
                  {onDismissAwayNotice && (
                    <button
                      type="button"
                      onClick={onDismissAwayNotice}
                      aria-label="Dismiss notice"
                      className="p-0.5 text-[#9AA5A8] hover:text-white shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Unified Persistent Timer Container — zero unmount/remount or opacity flash on rotate */}
          <div
            className={`my-auto flex items-center justify-center transform-gpu transition-opacity duration-200 ${
              useHorizontalDeskLayout
                ? 'flex-row gap-7 sm:gap-12 lg:gap-16 px-2'
                : 'flex-col gap-0'
            } ${hideUiForWallpaper ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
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
                className={`flex flex-col items-start justify-center min-w-[180px] max-w-[300px] rounded-3xl backdrop-blur-sm border px-6 py-5 shadow-xl transform-gpu ${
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
                      className={`h-11 px-4 rounded-full backdrop-blur-sm border inline-flex items-center gap-2 text-xs font-semibold transition-colors shadow-sm ${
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
                    className={`w-12 h-12 rounded-full backdrop-blur-sm border flex items-center justify-center transition-colors shadow-sm ${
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
          <div className={`flex items-center justify-center transition-opacity duration-200 ${hideUiForWallpaper ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
            <div
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-full backdrop-blur-sm border shadow-xl ${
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
        <div
          className="fixed inset-0 z-[105] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowNotesDrawer(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mobile-sheet-enter w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#121719] border border-white/[0.1] p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-4"
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#F5F7F7]">
                Quick Study Note
              </h3>
              <button
                type="button"
                onClick={() => setShowNotesDrawer(false)}
                aria-label="Close quick note"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={quickNoteTitle}
              onChange={(e) => setQuickNoteTitle(e.target.value)}
              placeholder="Note title (optional)"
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
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!quickNoteBody.trim()}
                onClick={() => {
                  if (!quickNoteBody.trim()) return;
                  onSaveQuickNote(
                    activeSession.subjectId,
                    quickNoteTitle.trim() || 'Focus Session Note',
                    quickNoteBody.trim()
                  );
                  setQuickNoteTitle('');
                  setQuickNoteBody('');
                  setShowNotesDrawer(false);
                  setActionToast('Note saved');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Save Note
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
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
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
