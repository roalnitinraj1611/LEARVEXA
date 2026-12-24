import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BookOpen,
  Calculator as CalcIcon,
  CheckCircle2,
  Coffee,
  FileText,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Shield,
  X,
} from 'lucide-react';
import {
  ActiveFocusState,
  AppDatabaseState,
  CalculationHistoryItem,
  FlashcardItem,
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
import { startStrictScreenLock } from '../../core/nativeAndroid';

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
  subLabel: string;
  textColorClass?: string;
}

const RING_RADIUS = 122;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const FocusTimerRing: React.FC<FocusTimerRingProps> = ({
  remainingSeconds,
  progressPct,
  strokeColor,
  glowClass,
  statusLabel,
  subLabel,
  textColorClass = 'text-[#F5F7F7]',
}) => {
  const clampedPct = Math.max(0, Math.min(100, progressPct));
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - clampedPct / 100);
  const timeText = formatMMSS(remainingSeconds);
  const isLongTime = timeText.length > 5;

  return (
    <div className="relative mt-7 w-[264px] h-[264px] sm:w-[320px] sm:h-[320px] flex items-center justify-center select-none">
      {/* Soft ambient glow behind the ring */}
      <div
        className={`pointer-events-none absolute inset-6 rounded-full blur-3xl opacity-20 dark:opacity-35 ${glowClass}`}
      />
      <svg
        viewBox="0 0 280 280"
        className="w-full h-full -rotate-90 drop-shadow-[0_14px_32px_rgba(15,23,42,0.09)] dark:drop-shadow-[0_0_24px_rgba(0,0,0,0.45)]"
        aria-hidden="true"
      >
        <circle
          cx="140"
          cy="140"
          r={RING_RADIUS}
          fill="var(--surface-card)"
          stroke="var(--border-hairline)"
          strokeWidth="12"
        />
        <circle
          cx="140"
          cy="140"
          r={RING_RADIUS}
          fill="none"
          stroke={strokeColor}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={strokeDashoffset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <span
          className="text-[11px] font-semibold uppercase tracking-[0.18em]"
          style={{ color: strokeColor }}
        >
          {statusLabel}
        </span>
        <span
          className={`mt-1.5 font-bold font-mono tabular-nums tracking-tight leading-none ${textColorClass} ${
            isLongTime ? 'text-4xl sm:text-5xl' : 'text-5xl sm:text-6xl'
          }`}
        >
          {timeText}
        </span>
        <span className="mt-2.5 text-xs font-mono tabular-nums text-[#929B9B]">
          {subLabel}
        </span>
      </div>
    </div>
  );
};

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

  // Lock shield stays forced open in Strict / DedicatedKiosk or during an Emergency Break
  const shouldRenderShield =
    typeof document !== 'undefined' &&
    (isStrictLock || isBreakActive || fullscreenOpen);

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
      className="fixed inset-0 z-[90] bg-[#050607] text-[#F5F7F7] flex flex-col justify-between overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Focus Lock Active"
    >
      {/* Whitelisted In-Lock PDF Reader Layer */}
      {inLockTool === 'pdf' && !isBreakActive && (
        <div className="fixed inset-0 z-[95] bg-[#050607] flex flex-col overflow-hidden">
          <div className="px-3 sm:px-5 py-2.5 bg-[#0D1012] border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <Lock className="w-4 h-4 text-[#00D68F] shrink-0" />
              <span className="text-xs font-medium text-[#929B9B] truncate">
                Focus Locked · {activeSubject?.name || 'General Study'}
              </span>
              <span className="font-mono tabular-nums text-sm font-bold text-[#00D68F] shrink-0">
                {formatMMSS(activeSession.remainingSeconds)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setInLockTool('none')}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold shrink-0"
            >
              Back to Lock Timer
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 sm:p-5">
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
        <div className="fixed inset-0 z-[95] bg-[#050607] flex flex-col overflow-hidden">
          <div className="px-3 sm:px-5 py-2.5 bg-[#0D1012] border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <Lock className="w-4 h-4 text-[#00D68F] shrink-0" />
              <span className="text-xs font-medium text-[#929B9B] truncate">
                Focus Locked Calculator
              </span>
              <span className="font-mono tabular-nums text-sm font-bold text-[#00D68F] shrink-0">
                {formatMMSS(activeSession.remainingSeconds)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setInLockTool('none')}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold shrink-0"
            >
              Back to Lock Timer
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
        /* Main Locked Study Screen */
        <div className="flex-1 flex flex-col justify-between p-5 sm:p-10 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {/* Top Minimal Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#929B9B]">
              <Lock className="w-3.5 h-3.5 text-[#00D68F]" />
              <span>
                {activeSession.mode === 'DedicatedKiosk'
                  ? 'Dedicated Kiosk Lock'
                  : activeSession.mode === 'Strict'
                  ? 'Strict App Lock'
                  : 'Normal Focus'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#F5F7F7] font-medium">
                {activeSubject?.name || 'General Study'}
              </span>
              {activeSession.tabSwitches > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-400 font-mono tabular-nums">
                    {activeSession.tabSwitches} switch
                    {activeSession.tabSwitches === 1 ? '' : 'es'}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {typeof document !== 'undefined' &&
                document.fullscreenEnabled &&
                (activeSession.mode === 'Normal' ? (
                  <button
                    type="button"
                    onClick={
                      isBrowserFullscreen
                        ? requestExitFullscreen
                        : requestEnterFullscreen
                    }
                    className="min-h-[38px] px-3 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center gap-1.5"
                  >
                    {isBrowserFullscreen ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5" />
                        Exit Fullscreen
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5 text-[#00D68F]" />
                        Fullscreen
                      </>
                    )}
                  </button>
                ) : (
                  !isBrowserFullscreen && (
                    <button
                      type="button"
                      onClick={requestEnterFullscreen}
                      className="min-h-[38px] px-3 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/40 text-xs font-medium text-[#00D68F] inline-flex items-center gap-1.5"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      Re-enter Fullscreen
                    </button>
                  )
                ))}

              {activeSession.mode === 'Normal' ? (
                <button
                  type="button"
                  onClick={() => {
                    requestExitFullscreen();
                    onSetFullscreenOpen(false);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#121719] border border-white/[0.08] text-xs text-[#929B9B] hover:text-[#F5F7F7]"
                >
                  Minimize
                </button>
              ) : (
                <>
                  {isNativeCapacitor() && (
                    <button
                      type="button"
                      onClick={() => void startStrictScreenLock()}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/40 text-xs font-semibold text-[#00D68F] inline-flex items-center gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Pin &amp; Lock App
                    </button>
                  )}
                  <span className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#121719] border border-white/[0.08] text-xs text-[#929B9B] inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <Shield className="w-3.5 h-3.5 text-[#00D68F]" />
                    Locked until {formatEndClockFromRemaining(activeSession.remainingSeconds)}
                  </span>
                </>
              )}
            </div>
          </div>

          {(awayNotice || distractionNotice) && (
            <div className="mt-3 mx-auto max-w-xl w-full rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-300">
              <span>{awayNotice || distractionNotice}</span>
              <button
                type="button"
                onClick={() => {
                  if (awayNotice) onDismissAwayNotice?.();
                  setDistractionNotice('');
                }}
                className="text-amber-300 hover:text-[#F5F7F7] shrink-0"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Center Countdown Anchor */}
          <div className="my-auto py-8 flex flex-col items-center text-center max-w-2xl mx-auto w-full">
            <p className="text-xs font-medium text-[#00D68F]">
              {activeSubject ? activeSubject.name : 'General Study'}
            </p>
            <h2 className="mt-2 text-xl sm:text-2xl font-semibold text-[#F5F7F7] max-w-xl">
              {activeSession.studyTarget}
            </h2>

            <FocusTimerRing
              remainingSeconds={activeSession.remainingSeconds}
              progressPct={progressPct}
              strokeColor={
                activeSession.autoPausedAway
                  ? isDarkTheme
                    ? '#FBBF24'
                    : '#D97706'
                  : activeSession.isPaused
                  ? isDarkTheme
                    ? '#438BFF'
                    : '#2563EB'
                  : isDarkTheme
                  ? '#00D68F'
                  : '#059669'
              }
              glowClass={
                activeSession.autoPausedAway
                  ? 'bg-amber-400'
                  : activeSession.isPaused
                  ? 'bg-[#438BFF]'
                  : 'bg-[#00D68F]'
              }
              statusLabel={
                activeSession.autoPausedAway
                  ? 'Auto-Paused'
                  : activeSession.isPaused
                  ? 'Paused'
                  : 'Focusing'
              }
              subLabel={`${progressPct}% · Ends ${formatEndClockFromRemaining(
                activeSession.remainingSeconds
              )}`}
            />

            {activeSession.autoPausedAway && (
              <p className="mt-4 text-xs font-medium text-amber-400">
                Auto-paused while you switched away — resumes on return
              </p>
            )}

            <p className="mt-4 text-xs font-mono tabular-nums text-[#929B9B]">
              {activeSession.plannedMinutes}m planned
              {activeSession.tabSwitches > 0
                ? ` · Away: ${activeSession.tabSwitches}× (${formatAwayDuration(
                    activeSession.totalAwaySeconds || 0
                  )})`
                : ''}
            </p>

            {/* Session Controls */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {pauseAllowed ? (
                <>
                  <button
                    type="button"
                    onClick={onTogglePause}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#121719] border border-white/[0.1] text-sm font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center gap-2"
                  >
                    {activeSession.isPaused ? (
                      <>
                        <Play className="w-4 h-4 text-[#00D68F]" />
                        Resume
                      </>
                    ) : (
                      <>
                        <Pause className="w-4 h-4 text-[#438BFF]" />
                        Pause
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCompleteSession();
                    }}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00D68F] text-[#050607] text-sm font-semibold hover:bg-[#00C07F] inline-flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Complete Session
                  </button>
                </>
              ) : (
                <div className="text-xs text-[#929B9B] px-4 py-2 rounded-xl bg-[#121719] border border-white/[0.06]">
                  App navigation, pause &amp; early completion locked until timer reaches 00:00
                </div>
              )}
            </div>
          </div>

          {/* Bottom Whitelisted Study-Only Tools & Emergency Break */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/[0.08]">
            <div className="flex flex-wrap items-center gap-2">
              {activeSession.allowPdfInsideLock && (
                <button
                  type="button"
                  onClick={() => setInLockTool('pdf')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center gap-2"
                >
                  <BookOpen className="w-4 h-4 text-[#438BFF]" />
                  Study PDFs (In-Lock)
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNotesDrawer(true)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center gap-2"
              >
                <FileText className="w-4 h-4 text-[#00D68F]" />
                Quick Study Note
              </button>
              <button
                type="button"
                onClick={() => setInLockTool('calc')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] inline-flex items-center gap-2"
              >
                <CalcIcon className="w-4 h-4 text-[#929B9B]" />
                Calculator
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowPermanentExitPane(false);
                setUnlockPhrase('');
                setUnlockCooldown(10);
                setShowEmergencyModal(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#121719] border border-amber-500/35 text-xs font-medium text-amber-400 hover:bg-amber-500/10 inline-flex items-center gap-2"
            >
              <Coffee className="w-4 h-4" />
              Emergency Break / Exit
            </button>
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
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] border ${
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
