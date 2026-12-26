import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Square,
  Wind,
  X,
} from 'lucide-react';
import {
  AppDatabaseState,
  BreathingLog,
  PhysicalActivityLog,
  YogaCategory,
  YogaLog,
} from '../../core/types';
import { getTodayDateStr } from '../../core/storage';
import {
  BREATHING_PROTOCOLS,
  BreathingProtocol,
  formatRunDuration,
  PHYSICAL_ACTIVITIES,
  PhysicalActivityGuide,
  YOGA_CATEGORIES,
  YOGA_POSES,
  YogaPoseDefinition,
} from '../../core/vitalEngine';
import { setKeepScreenOn, triggerNativeHaptic } from '../../core/nativeAndroid';

type SessionStatus = 'idle' | 'running' | 'paused' | 'completed';

const MIN_YOGA_ELAPSED_SECS = 15;
const MIN_BREATH_ELAPSED_SECS = 10;
const MIN_ACTIVITY_ELAPSED_SECS = 15;

interface YogaAndMovementStudioViewProps {
  db: AppDatabaseState;
  initialTab?: 'yoga' | 'breathing' | 'activity';
  onSaveYogaLog: (log: YogaLog) => void;
  onSaveBreathingLog: (log: BreathingLog) => void;
  onSaveActivityLog: (log: PhysicalActivityLog) => void;
}

const PoseDiagramSvg: React.FC<{
  diagramType: YogaPoseDefinition['diagramType'];
  compact?: boolean;
}> = ({ diagramType, compact = false }) => {
  return (
    <svg
      viewBox="0 0 240 160"
      className={`w-full ${compact ? 'h-32' : 'h-44'} rounded-xl bg-slate-900 dark:bg-[#06080B] border border-slate-700/50`}
      aria-label={`Posture alignment diagram for ${diagramType}`}
    >
      <line x1="24" y1="138" x2="216" y2="138" stroke="#334155" strokeWidth="2" />
      {diagramType === 'standing' && (
        <g stroke="#22D3EE" strokeWidth="3.5" fill="none" strokeLinecap="round">
          <circle cx="120" cy="40" r="9" />
          <line x1="120" y1="50" x2="120" y2="92" />
          <polyline points="102,22 108,48 120,56 132,48 138,22" />
          <polyline points="112,136 116,92 124,92 128,136" />
        </g>
      )}
      {diagramType === 'child' && (
        <g stroke="#22D3EE" strokeWidth="3.5" fill="none" strokeLinecap="round">
          <circle cx="164" cy="118" r="8" />
          <path d="M 76 128 Q 108 92 152 114" />
          <polyline points="72,134 102,134 86,118" />
          <line x1="152" y1="114" x2="196" y2="134" />
        </g>
      )}
      {diagramType === 'cat_cow' && (
        <g stroke="#22D3EE" strokeWidth="3.5" fill="none" strokeLinecap="round">
          <circle cx="166" cy="84" r="8" />
          <path d="M 80 86 Q 120 62 156 84" />
          <line x1="80" y1="86" x2="80" y2="135" />
          <line x1="154" y1="84" x2="154" y2="135" />
        </g>
      )}
      {diagramType === 'seated' && (
        <g stroke="#22D3EE" strokeWidth="3.5" fill="none" strokeLinecap="round">
          <circle cx="136" cy="86" r="8" />
          <path d="M 86 132 Q 108 94 128 92" />
          <polyline points="86,132 178,134" />
          <line x1="128" y1="92" x2="168" y2="126" />
        </g>
      )}
      {diagramType === 'desk' && (
        <g stroke="#3B82F6" strokeWidth="3.5" fill="none" strokeLinecap="round">
          <polyline points="82,76 82,114 126,114" stroke="#64748B" />
          <line x1="88" y1="114" x2="88" y2="136" stroke="#64748B" />
          <line x1="122" y1="114" x2="122" y2="136" stroke="#64748B" />
          <circle cx="106" cy="54" r="8" stroke="#22D3EE" />
          <line x1="106" y1="64" x2="106" y2="110" stroke="#22D3EE" />
          <polyline points="106,110 132,110 132,136" stroke="#22D3EE" />
        </g>
      )}
      {diagramType === 'wall' && (
        <g stroke="#22D3EE" strokeWidth="3.5" fill="none" strokeLinecap="round">
          <line x1="156" y1="26" x2="156" y2="138" stroke="#64748B" />
          <circle cx="80" cy="126" r="8" />
          <line x1="90" y1="130" x2="148" y2="130" />
          <line x1="148" y1="130" x2="148" y2="42" />
        </g>
      )}
      {diagramType === 'twist' && (
        <g stroke="#22D3EE" strokeWidth="3.5" fill="none" strokeLinecap="round">
          <circle cx="120" cy="48" r="9" />
          <line x1="120" y1="58" x2="120" y2="112" />
          <path d="M 102 74 C 122 64, 138 78, 118 92" />
          <polyline points="96,134 120,112 144,134" />
        </g>
      )}
    </svg>
  );
};

function playSoftYogaBell() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.45);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1600);
  } catch {
    // Ignore audio context restrictions
  }
}

export const YogaAndMovementStudioView: React.FC<YogaAndMovementStudioViewProps> = ({
  db,
  initialTab = 'yoga',
  onSaveYogaLog,
  onSaveBreathingLog,
  onSaveActivityLog,
}) => {
  const [activeTab, setActiveTab] = useState<'yoga' | 'breathing' | 'activity'>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Refs for smooth mobile scroll-to-detail when user picks an item from the list
  const yogaDetailRef = useRef<HTMLDivElement | null>(null);
  const breathDetailRef = useRef<HTMLDivElement | null>(null);
  const activityDetailRef = useRef<HTMLDivElement | null>(null);

  // Yoga Studio State (strict state machine + independent elapsed counter)
  const [selectedCategory, setSelectedCategory] = useState<YogaCategory | 'All'>('All');
  const [selectedPose, setSelectedPose] = useState<YogaPoseDefinition>(YOGA_POSES[0]);
  const [showSvgGuide, setShowSvgGuide] = useState(false);
  const [yogaStatus, setYogaStatus] = useState<SessionStatus>('idle');
  const [yogaSecondsLeft, setYogaSecondsLeft] = useState(YOGA_POSES[0].suggestedMinutes * 60);
  const [yogaTotalPlannedSecs, setYogaTotalPlannedSecs] = useState(
    YOGA_POSES[0].suggestedMinutes * 60
  );
  const [yogaElapsedSecs, setYogaElapsedSecs] = useState(0);
  const [yogaTimerViewOpen, setYogaTimerViewOpen] = useState(false);
  const [yogaSavedMsg, setYogaSavedMsg] = useState('');
  const [yogaValidationMsg, setYogaValidationMsg] = useState('');
  const [confirmManualYoga, setConfirmManualYoga] = useState(false);
  const yogaTimerRunning = yogaStatus === 'running';
  const yogaTimerCompleted = yogaStatus === 'completed';
  const canLogTimedYoga =
    yogaStatus === 'completed' || yogaElapsedSecs >= MIN_YOGA_ELAPSED_SECS;

  // Breathing Studio State (strict state machine)
  const [selectedBreath, setSelectedBreath] = useState<BreathingProtocol>(BREATHING_PROTOCOLS[0]);
  const [breathMinutes, setBreathMinutes] = useState(BREATHING_PROTOCOLS[0].defaultMinutes);
  const [breathStatus, setBreathStatus] = useState<SessionStatus>('idle');
  const [breathElapsedSecs, setBreathElapsedSecs] = useState(0);
  const [breathSavedMsg, setBreathSavedMsg] = useState('');
  const [breathValidationMsg, setBreathValidationMsg] = useState('');
  const [confirmManualBreath, setConfirmManualBreath] = useState(false);
  const breathRunning = breathStatus === 'running' || breathStatus === 'paused';
  const breathPaused = breathStatus === 'paused';
  const canLogTimedBreath =
    breathStatus === 'completed' || breathElapsedSecs >= MIN_BREATH_ELAPSED_SECS;

  // Daily Physical Activity State (strict state machine + independent elapsed counter)
  const [selectedActivity, setSelectedActivity] = useState<PhysicalActivityGuide>(
    PHYSICAL_ACTIVITIES[0]
  );
  const [actDurationMins, setActDurationMins] = useState(PHYSICAL_ACTIVITIES[0].defaultMinutes);
  const [actDistanceKm, setActDistanceKm] = useState('');
  const [actStatus, setActStatus] = useState<SessionStatus>('idle');
  const [actSecondsLeft, setActSecondsLeft] = useState(
    PHYSICAL_ACTIVITIES[0].defaultMinutes * 60
  );
  const [actElapsedSecs, setActElapsedSecs] = useState(0);
  const [actSavedMsg, setActSavedMsg] = useState('');
  const [actValidationMsg, setActValidationMsg] = useState('');
  const [confirmManualAct, setConfirmManualAct] = useState(false);
  const actTimerRunning = actStatus === 'running';
  const canLogTimedAct =
    actStatus === 'completed' || actElapsedSecs >= MIN_ACTIVITY_ELAPSED_SECS;

  const filteredPoses =
    selectedCategory === 'All'
      ? YOGA_POSES
      : YOGA_POSES.filter((p) => p.category === selectedCategory);

  const currentPoseIndex = Math.max(
    0,
    filteredPoses.findIndex((p) => p.id === selectedPose.id)
  );
  const nextPose =
    filteredPoses.length > 1
      ? filteredPoses[(currentPoseIndex + 1) % filteredPoses.length]
      : null;
  const prevPose =
    filteredPoses.length > 1
      ? filteredPoses[(currentPoseIndex - 1 + filteredPoses.length) % filteredPoses.length]
      : null;

  // Keep screen awake during dedicated Yoga timer view
  useEffect(() => {
    if (!yogaTimerViewOpen) return;
    void setKeepScreenOn(true);
    return () => {
      void setKeepScreenOn(false);
    };
  }, [yogaTimerViewOpen]);

  // Intercept Android back gesture/button when dedicated Yoga Timer View is open
  useEffect(() => {
    if (!yogaTimerViewOpen) return;
    const onBackIntercept = (e: Event) => {
      e.preventDefault();
      setYogaTimerViewOpen(false);
    };
    window.addEventListener('learvexa:back-intercept', onBackIntercept);
    return () => window.removeEventListener('learvexa:back-intercept', onBackIntercept);
  }, [yogaTimerViewOpen]);

  // Yoga Timer Effect
  useEffect(() => {
    if (yogaStatus !== 'running') return;
    const t = window.setInterval(() => {
      setYogaElapsedSecs((el) => el + 1);
      setYogaSecondsLeft((prev) => {
        if (prev <= 1) {
          setYogaStatus('completed');
          void triggerNativeHaptic('MEDIUM');
          playSoftYogaBell();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [yogaStatus]);

  // Breathing Timer Effect
  useEffect(() => {
    if (breathStatus !== 'running') return;
    const totalTargetSecs = breathMinutes * 60;
    const t = window.setInterval(() => {
      setBreathElapsedSecs((prev) => {
        const next = prev + 1;
        if (next >= totalTargetSecs) {
          setBreathStatus('completed');
          void triggerNativeHaptic('MEDIUM');
          playSoftYogaBell();
          return totalTargetSecs;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [breathStatus, breathMinutes]);

  // Activity Timer Effect
  useEffect(() => {
    if (actStatus !== 'running') return;
    const t = window.setInterval(() => {
      setActElapsedSecs((el) => el + 1);
      setActSecondsLeft((prev) => {
        if (prev <= 1) {
          setActStatus('completed');
          void triggerNativeHaptic('MEDIUM');
          playSoftYogaBell();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [actStatus]);

  const scrollToRefOnMobile = (ref: React.RefObject<HTMLDivElement | null>) => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.setTimeout(() => {
        ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const selectPose = (pose: YogaPoseDefinition, autoStartTimer = false) => {
    const secs = pose.suggestedMinutes * 60;
    setSelectedPose(pose);
    setYogaSecondsLeft(secs);
    setYogaTotalPlannedSecs(secs);
    setYogaElapsedSecs(0);
    setYogaValidationMsg('');
    setConfirmManualYoga(false);
    setShowSvgGuide(false);
    if (autoStartTimer) {
      void triggerNativeHaptic('LIGHT');
      setYogaStatus('running');
      setYogaTimerViewOpen(true);
    } else {
      setYogaStatus('idle');
      scrollToRefOnMobile(yogaDetailRef);
    }
  };

  const handleStartOrToggleDedicatedYogaTimer = () => {
    void triggerNativeHaptic('LIGHT');
    setYogaValidationMsg('');
    setConfirmManualYoga(false);
    if (yogaSecondsLeft <= 0) {
      const secs = selectedPose.suggestedMinutes * 60;
      setYogaSecondsLeft(secs);
      setYogaTotalPlannedSecs(secs);
      setYogaElapsedSecs(0);
    }
    if (!yogaTimerViewOpen) {
      setYogaStatus('running');
      setYogaTimerViewOpen(true);
    } else {
      setYogaStatus((s) => (s === 'running' ? 'paused' : 'running'));
    }
  };

  const handleResetYogaTimer = () => {
    const secs = selectedPose.suggestedMinutes * 60;
    setYogaStatus('idle');
    setYogaSecondsLeft(secs);
    setYogaTotalPlannedSecs(secs);
    setYogaElapsedSecs(0);
    setYogaValidationMsg('');
    setConfirmManualYoga(false);
  };

  const handleAdjustYogaTime = (deltaSecs: number) => {
    if (yogaStatus === 'completed') setYogaStatus('paused');
    setYogaSecondsLeft((prev) => {
      const next = Math.max(15, Math.min(3600, prev + deltaSecs));
      if (next > yogaTotalPlannedSecs) {
        setYogaTotalPlannedSecs(next);
      }
      return next;
    });
  };

  const handleCompleteYoga = (advanceToNext = false, isManual = false) => {
    if (!isManual && !canLogTimedYoga) {
      setYogaValidationMsg(
        `Start timer for at least ${MIN_YOGA_ELAPSED_SECS}s to log a timed session, or use Manual (No Timer).`
      );
      return;
    }
    setYogaStatus('idle');
    const elapsedMins = isManual
      ? Math.max(1, selectedPose.suggestedMinutes)
      : Math.max(1, Math.round(yogaElapsedSecs / 60));
    const noteText = isManual
      ? '[Manual — No Timer] Marked done without running timer'
      : yogaStatus === 'completed'
      ? `Completed timed session (${formatRunDuration(yogaElapsedSecs)})`
      : `Partial timed session (${formatRunDuration(yogaElapsedSecs)})`;
    onSaveYogaLog({
      id: `yoga_${Date.now()}`,
      poseId: selectedPose.id,
      poseName: selectedPose.name,
      category: selectedPose.category,
      date: getTodayDateStr(),
      durationMinutes: elapsedMins,
      completedAt: new Date().toISOString(),
      notes: noteText,
    });
    setYogaSavedMsg(
      isManual
        ? `Manual log saved: ${selectedPose.name} (No Timer).`
        : `Logged ${selectedPose.name} (${formatRunDuration(yogaElapsedSecs)}).`
    );
    setYogaValidationMsg('');
    setConfirmManualYoga(false);
    setTimeout(() => setYogaSavedMsg(''), 3000);
    void triggerNativeHaptic('MEDIUM');

    if (advanceToNext && nextPose) {
      selectPose(nextPose, true);
    } else {
      const secs = selectedPose.suggestedMinutes * 60;
      setYogaSecondsLeft(secs);
      setYogaTotalPlannedSecs(secs);
      setYogaElapsedSecs(0);
      setYogaTimerViewOpen(false);
    }
  };

  // Breathing Phase Computation
  const cycleLength =
    selectedBreath.inhaleSec + selectedBreath.softPauseSec + selectedBreath.exhaleSec;
  const posInCycle = breathElapsedSecs % Math.max(1, cycleLength);
  let breathPhase: 'Inhale Gently' | 'Soft Settle' | 'Exhale Slowly' = 'Inhale Gently';
  let phaseScale = 1;
  if (posInCycle < selectedBreath.inhaleSec) {
    breathPhase = 'Inhale Gently';
    const progress = (posInCycle + 1) / Math.max(1, selectedBreath.inhaleSec);
    phaseScale = 0.72 + progress * 0.38;
  } else if (posInCycle < selectedBreath.inhaleSec + selectedBreath.softPauseSec) {
    breathPhase = 'Soft Settle';
    phaseScale = 1.1;
  } else {
    breathPhase = 'Exhale Slowly';
    const exIdx =
      posInCycle - (selectedBreath.inhaleSec + selectedBreath.softPauseSec);
    const progress = (exIdx + 1) / Math.max(1, selectedBreath.exhaleSec);
    phaseScale = 1.1 - progress * 0.38;
  }

  const handleResetBreathing = () => {
    setBreathStatus('idle');
    setBreathElapsedSecs(0);
    setBreathValidationMsg('');
    setConfirmManualBreath(false);
  };

  const handleFinishBreathing = (isManual = false) => {
    if (!isManual && !canLogTimedBreath) {
      setBreathValidationMsg(
        `Breathe for at least ${MIN_BREATH_ELAPSED_SECS}s to log a timed session, or use Manual (No Timer).`
      );
      return;
    }
    const secs = isManual ? breathMinutes * 60 : breathElapsedSecs;
    const cycles = isManual
      ? Math.max(1, Math.floor(secs / Math.max(1, cycleLength)))
      : Math.floor(secs / Math.max(1, cycleLength));
    onSaveBreathingLog({
      id: `breath_${Date.now()}`,
      sessionType: selectedBreath.id,
      title: isManual ? `${selectedBreath.title} [Manual]` : selectedBreath.title,
      date: getTodayDateStr(),
      durationSeconds: secs,
      cyclesCompleted: cycles,
      completedAt: new Date().toISOString(),
    });
    setBreathStatus('idle');
    setBreathElapsedSecs(0);
    setBreathValidationMsg('');
    setConfirmManualBreath(false);
    setBreathSavedMsg(
      isManual
        ? `Manual log saved: ${selectedBreath.title} (No Timer).`
        : `Completed ${selectedBreath.title} (${formatRunDuration(secs)} · ${cycles} cycles).`
    );
    setTimeout(() => setBreathSavedMsg(''), 3000);
    void triggerNativeHaptic('MEDIUM');
  };

  const handleResetActivity = () => {
    setActStatus('idle');
    setActSecondsLeft(actDurationMins * 60);
    setActElapsedSecs(0);
    setActValidationMsg('');
    setConfirmManualAct(false);
  };

  const handleCompleteActivity = (isManual = false) => {
    if (!isManual && !canLogTimedAct) {
      setActValidationMsg(
        `Run timer for at least ${MIN_ACTIVITY_ELAPSED_SECS}s to log a timed activity, or use Manual (No Timer).`
      );
      return;
    }
    const dist = actDistanceKm ? Math.max(0, Number(actDistanceKm)) : undefined;
    const loggedMins = isManual
      ? Math.max(1, actDurationMins)
      : Math.max(1, Math.round(actElapsedSecs / 60));
    const noteText = isManual
      ? '[Manual — No Timer] Logged without running timer'
      : actStatus === 'completed'
      ? `Completed timed session (${formatRunDuration(actElapsedSecs)})`
      : `Partial timed session (${formatRunDuration(actElapsedSecs)})`;
    onSaveActivityLog({
      id: `act_${Date.now()}`,
      activityType: selectedActivity.id,
      title: selectedActivity.title,
      date: getTodayDateStr(),
      durationMinutes: loggedMins,
      distanceKm: dist && !Number.isNaN(dist) ? dist : undefined,
      completedAt: new Date().toISOString(),
      notes: noteText,
    });
    setActStatus('idle');
    setActSecondsLeft(actDurationMins * 60);
    setActElapsedSecs(0);
    setActDistanceKm('');
    setActValidationMsg('');
    setConfirmManualAct(false);
    setActSavedMsg(
      isManual
        ? `Manual log saved: ${selectedActivity.title} (No Timer).`
        : `Logged ${selectedActivity.title} (${formatRunDuration(actElapsedSecs)}).`
    );
    setTimeout(() => setActSavedMsg(''), 3000);
    void triggerNativeHaptic('MEDIUM');
  };

  const yogaProgressRatio =
    yogaTotalPlannedSecs > 0
      ? Math.max(0, Math.min(1, 1 - yogaSecondsLeft / yogaTotalPlannedSecs))
      : 0;
  const ringRadius = 104;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - yogaProgressRatio);

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200 dark:border-slate-800/80 pb-4">
        <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100">
          Yoga &amp; Movement
        </h2>

        <div className="inline-flex p-1 rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 self-stretch sm:self-auto overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'yoga', label: 'Yoga Studio' },
              { id: 'breathing', label: 'Breathing & Calm' },
              { id: 'activity', label: 'Daily Activity' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex-1 sm:flex-initial min-h-[40px] sm:min-h-[36px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap active:scale-95 ${
                activeTab === t.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* YOGA STUDIO TAB */}
      {activeTab === 'yoga' && (
        <div className="space-y-5">
          {/* Categories Horizontal Scroll Bar (compact single row on mobile!) */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap">
            {(['All', ...YOGA_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  if (cat !== 'All') {
                    const match = YOGA_POSES.find((p) => p.category === cat);
                    if (match) {
                      const secs = match.suggestedMinutes * 60;
                      setSelectedPose(match);
                      setYogaStatus('idle');
                      setYogaSecondsLeft(secs);
                      setYogaTotalPlannedSecs(secs);
                      setYogaElapsedSecs(0);
                      setYogaValidationMsg('');
                      setConfirmManualYoga(false);
                    }
                  }
                }}
                className={`min-h-[40px] sm:min-h-[36px] px-3.5 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 active:scale-95 transition-all ${
                  selectedCategory === cat
                    ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300'
                    : 'bg-white dark:bg-[#101726] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6">
            {/* Pose Selector List with Direct Quick-Start Button */}
            <div className="lg:col-span-5 space-y-2.5">
              {filteredPoses.map((pose) => {
                const active = selectedPose.id === pose.id;
                const isThisRunning = active && yogaTimerRunning;
                return (
                  <div
                    key={pose.id}
                    className={`rounded-2xl p-3.5 sm:p-4 border transition-colors flex items-center justify-between gap-3 ${
                      active
                        ? 'bg-white dark:bg-[#101726] border-cyan-500 shadow-sm'
                        : 'bg-white dark:bg-[#101726] border-slate-200 dark:border-slate-800/80 hover:border-blue-500/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectPose(pose, false)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="text-[11px] text-blue-600 dark:text-cyan-400 font-medium truncate">
                        {pose.category} · {pose.difficulty} · {pose.suggestedMinutes} min
                      </div>
                      <h2 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {pose.name}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {pose.sanskritName} · {pose.hindiName}
                      </p>
                    </button>

                    {/* Direct 1-Tap Quick-Start Button (opens dedicated Timer View immediately!) */}
                    <button
                      type="button"
                      onClick={() => {
                        if (active && yogaTimerRunning) {
                          setYogaTimerViewOpen(true);
                        } else {
                          selectPose(pose, true);
                        }
                      }}
                      aria-label={`Quick start timer for ${pose.name}`}
                      className={`min-h-[44px] min-w-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 active:scale-95 transition-transform ${
                        isThisRunning
                          ? 'bg-emerald-600 text-white'
                          : 'bg-blue-600 text-white hover:bg-blue-500'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span className="hidden sm:inline">
                        {isThisRunning ? 'Open' : 'Start'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Selected Pose Detail + Sticky/Fixed Bottom Action Bar */}
            <div
              ref={yogaDetailRef}
              className="lg:col-span-7 scroll-mt-20 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-4 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-cyan-600 dark:text-cyan-400 font-medium">
                    {selectedPose.category} · {selectedPose.difficulty} · {selectedPose.sanskritName}
                  </p>
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mt-1">
                    {selectedPose.name}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                    {selectedPose.hindiName}
                  </p>
                </div>

                {selectedPose.imageUrl && (
                  <button
                    type="button"
                    onClick={() => setShowSvgGuide(!showSvgGuide)}
                    className="min-h-[40px] sm:min-h-[34px] px-3 rounded-lg bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 active:scale-95"
                  >
                    {showSvgGuide ? 'Studio Illustration' : 'Alignment Diagram'}
                  </button>
                )}
              </div>

              {/* Single Clean Inline Timer Action Bar (right under pose title — zero scrolling, zero duplicate floating bar!) */}
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] text-cyan-600 dark:text-cyan-400 font-medium block truncate">
                      Pose Timer ·{' '}
                      {yogaStatus === 'running'
                        ? 'Hold'
                        : yogaStatus === 'paused'
                        ? 'Paused'
                        : yogaStatus === 'completed'
                        ? 'Completed'
                        : 'Ready'}
                    </span>
                    <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-tight">
                      {formatRunDuration(yogaSecondsLeft)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleStartOrToggleDedicatedYogaTimer}
                      className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-blue-500 active:scale-95"
                    >
                      {yogaTimerRunning ? (
                        <>
                          <Pause className="w-4 h-4 fill-current" />
                          Open Timer
                        </>
                      ) : yogaStatus === 'paused' ? (
                        <>
                          <Play className="w-4 h-4 fill-current" />
                          Resume
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 fill-current" />
                          Start Timer
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleResetYogaTimer}
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center active:scale-95"
                      aria-label="Reset yoga timer"
                      title="Reset timer"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!canLogTimedYoga}
                      onClick={() => handleCompleteYoga(false, false)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Log Done
                    </button>
                    {!canLogTimedYoga && (
                      <button
                        type="button"
                        onClick={() => setConfirmManualYoga(true)}
                        className="min-h-[44px] px-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-medium active:scale-95"
                      >
                        Manual
                      </button>
                    )}
                  </div>
                </div>
                {!canLogTimedYoga && !confirmManualYoga && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {yogaValidationMsg ||
                      `Run timer at least ${MIN_YOGA_ELAPSED_SECS}s to log completed session, or choose Manual (No Timer).`}
                  </p>
                )}
                {confirmManualYoga && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-500/10 border border-amber-500/35 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                    <span>Mark &ldquo;{selectedPose.name}&rdquo; done without timer?</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleCompleteYoga(false, true)}
                        className="min-h-[36px] px-3 rounded-lg bg-amber-600 text-white font-semibold"
                      >
                        Save Manual Log
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmManualYoga(false)}
                        className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {yogaSavedMsg && <p className="text-xs text-emerald-500">{yogaSavedMsg}</p>}

              {/* High-resolution Studio Illustration or Alignment Diagram */}
              {!showSvgGuide && selectedPose.imageUrl ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900">
                  <img
                    src={selectedPose.imageUrl}
                    alt={`${selectedPose.name} yoga studio guide`}
                    className="w-full h-52 sm:h-56 object-cover"
                  />
                </div>
              ) : (
                <PoseDiagramSvg diagramType={selectedPose.diagramType} />
              )}

              {/* Bilingual Explanations */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 text-xs leading-relaxed">
                <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] p-4 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    English Guide
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    {selectedPose.englishExplanation}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] p-4 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    हिन्दी मार्गदर्शन (Hindi)
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    {selectedPose.hindiExplanation}
                  </p>
                </div>
              </div>

              {/* Step-by-Step + Safety Precautions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-2">
                  <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                    Step-by-Step Instructions
                  </h3>
                  <ol className="list-decimal pl-4 space-y-1.5 text-slate-600 dark:text-slate-300">
                    {selectedPose.steps.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ol>
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Safety Precautions
                  </h3>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-600 dark:text-slate-300">
                    {selectedPose.precautions.map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Yoga Completion History */}
          <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 sm:p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Yoga Completion History
            </h2>
            {db.vitalPro.yogaLogs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No yoga sessions completed yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                {db.vitalPro.yogaLogs.slice(0, 8).map((log) => {
                  const isManual = log.notes?.includes('[Manual');
                  return (
                    <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {log.poseName}
                        </span>
                        {isManual && (
                          <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-medium">
                            Manual
                          </span>
                        )}
                        <span className="text-slate-500 dark:text-slate-400 ml-2">
                          · {log.category} · {log.date}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-cyan-600 dark:text-cyan-400 font-semibold shrink-0">
                        {log.durationMinutes}m
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dedicated Full-Screen Focused Yoga Timer View (NO scrolling needed!) */}
          {yogaTimerViewOpen &&
            typeof document !== 'undefined' &&
            createPortal(
              <div className="fixed inset-0 h-[100dvh] z-[92] bg-slate-50 dark:bg-[#06080B] text-slate-900 dark:text-white flex flex-col justify-between px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-hidden">
                {/* Top Header */}
                <div className="flex items-center justify-between gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setYogaTimerViewOpen(false)}
                    className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-xs font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 shadow-sm dark:shadow-none active:scale-95"
                    aria-label="Back to pose guide"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Guide
                  </button>

                  <div className="text-center min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400 truncate">
                      {selectedPose.category} · {currentPoseIndex + 1}/{filteredPoses.length}
                    </p>
                    <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                      {selectedPose.name}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => setYogaTimerViewOpen(false)}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0 shadow-sm dark:shadow-none active:scale-95"
                    aria-label="Close timer view"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Center Big Countdown Ring + Optional Mini Pose Hint */}
                <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-4">
                  <p className="text-xs text-slate-600 dark:text-slate-300 text-center max-w-xs truncate">
                    {selectedPose.hindiName} · {selectedPose.sanskritName}
                  </p>

                  <div className="relative w-60 h-60 sm:w-72 sm:h-72 flex items-center justify-center shrink-0">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 240 240">
                      <circle
                        cx="120"
                        cy="120"
                        r={ringRadius}
                        stroke="currentColor"
                        strokeWidth="10"
                        fill="none"
                        className="text-slate-200 dark:text-white/[0.08]"
                      />
                      <circle
                        cx="120"
                        cy="120"
                        r={ringRadius}
                        stroke={yogaTimerCompleted ? '#10B981' : '#0891B2'}
                        strokeWidth="10"
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringDashOffset}
                        className="transition-[stroke-dashoffset] duration-700 ease-linear"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                      <span className="text-[11px] font-semibold uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
                        {yogaTimerCompleted
                          ? 'Completed'
                          : yogaTimerRunning
                          ? 'Hold & Breathe'
                          : 'Paused'}
                      </span>
                      <span className="mt-1 text-5xl sm:text-6xl font-bold font-mono tabular-nums text-slate-900 dark:text-white tracking-tight">
                        {formatRunDuration(yogaSecondsLeft)}
                      </span>
                      <span className="mt-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {Math.round(yogaProgressRatio * 100)}% done
                      </span>
                    </div>
                  </div>

                  {/* Quick Time Adjustment Pills */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAdjustYogaTime(-30)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-xs font-mono text-slate-800 dark:text-slate-200 shadow-sm dark:shadow-none active:scale-95"
                    >
                      −30s
                    </button>
                    <button
                      type="button"
                      onClick={handleResetYogaTimer}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 shadow-sm dark:shadow-none active:scale-95"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustYogaTime(30)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-xs font-mono text-slate-800 dark:text-slate-200 shadow-sm dark:shadow-none active:scale-95"
                    >
                      +30s
                    </button>
                  </div>

                  {/* Next Asana Preview Hint */}
                  {nextPose && (
                    <div className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                      Next:{' '}
                      <span className="text-slate-800 dark:text-slate-200 font-medium">{nextPose.name}</span> (
                      {nextPose.suggestedMinutes}m)
                    </div>
                  )}
                </div>

                {/* Big Thumb-Friendly Bottom Controls (Pause/Resume, Complete, Next Asana) */}
                <div className="space-y-2.5 shrink-0 max-w-md w-full mx-auto">
                  {yogaTimerCompleted ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleCompleteYoga(false)}
                        className="min-h-[52px] rounded-2xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-95"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Save &amp; Done
                      </button>
                      {nextPose && (
                        <button
                          type="button"
                          onClick={() => handleCompleteYoga(true)}
                          className="min-h-[52px] rounded-2xl bg-blue-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 active:scale-95"
                        >
                          Log &amp; Next
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          void triggerNativeHaptic('LIGHT');
                          setYogaStatus((s) => (s === 'running' ? 'paused' : 'running'));
                        }}
                        className={`w-full min-h-[54px] rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform shadow-lg ${
                          yogaTimerRunning
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-cyan-500 text-slate-950'
                        }`}
                      >
                        {yogaTimerRunning ? (
                          <>
                            <Pause className="w-5 h-5 fill-current" />
                            Pause Timer
                          </>
                        ) : (
                          <>
                            <Play className="w-5 h-5 fill-current" />
                            Resume Timer
                          </>
                        )}
                      </button>

                      {!canLogTimedYoga && (
                        <div className="text-center text-[11px] text-slate-600 dark:text-slate-400">
                          {yogaValidationMsg ||
                            `Hold at least ${MIN_YOGA_ELAPSED_SECS}s to log timed (${Math.max(0, MIN_YOGA_ELAPSED_SECS - yogaElapsedSecs)}s left)`}
                        </div>
                      )}

                      {confirmManualYoga && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-500/15 border border-amber-500/35 px-3 py-2 text-xs text-amber-900 dark:text-amber-100">
                          <span>Save manual log without timer?</span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleCompleteYoga(false, true)}
                              className="min-h-[36px] px-3 rounded-lg bg-amber-600 text-white font-semibold"
                            >
                              Save Manual
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmManualYoga(false)}
                              className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-white/[0.1] border border-slate-200 dark:border-transparent text-slate-800 dark:text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          disabled={!prevPose}
                          onClick={() => prevPose && selectPose(prevPose, true)}
                          className="min-h-[46px] rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1 disabled:opacity-35 shadow-sm dark:shadow-none active:scale-95"
                        >
                          <ChevronLeft className="w-4 h-4" />
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={!canLogTimedYoga}
                          onClick={() => handleCompleteYoga(false, false)}
                          className="min-h-[46px] rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Log Done
                        </button>
                        <button
                          type="button"
                          disabled={!nextPose}
                          onClick={() => nextPose && selectPose(nextPose, true)}
                          className="min-h-[46px] rounded-xl bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-35 active:scale-95"
                        >
                          Next Asana
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                      {!canLogTimedYoga && !confirmManualYoga && (
                        <button
                          type="button"
                          onClick={() => setConfirmManualYoga(true)}
                          className="w-full min-h-[40px] rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs font-medium"
                        >
                          Mark Done Manually (No Timer)
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>,
              document.body
            )}
        </div>
      )}

      {/* BREATHING & CALM TAB */}
      {activeTab === 'breathing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6">
          <div className="lg:col-span-5 space-y-2.5">
            {BREATHING_PROTOCOLS.map((prot) => {
              const active = selectedBreath.id === prot.id;
              return (
                <div
                  key={prot.id}
                  className={`rounded-2xl p-4 border transition-colors flex items-center justify-between gap-3 ${
                    active
                      ? 'bg-white dark:bg-[#101726] border-cyan-500'
                      : 'bg-white dark:bg-[#101726] border-slate-200 dark:border-slate-800/80'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBreath(prot);
                      setBreathMinutes(prot.defaultMinutes);
                      setBreathStatus('idle');
                      setBreathElapsedSecs(0);
                      setBreathValidationMsg('');
                      setConfirmManualBreath(false);
                      scrollToRefOnMobile(breathDetailRef);
                    }}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-blue-600 dark:text-cyan-400 font-medium truncate">
                        {prot.subtitle}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 ml-2 shrink-0">
                        {prot.defaultMinutes}m
                      </span>
                    </div>
                    <h2 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {prot.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {prot.guidance}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBreath(prot);
                      setBreathMinutes(prot.defaultMinutes);
                      setBreathElapsedSecs(0);
                      setBreathValidationMsg('');
                      setConfirmManualBreath(false);
                      setBreathStatus('running');
                      void triggerNativeHaptic('LIGHT');
                      scrollToRefOnMobile(breathDetailRef);
                    }}
                    aria-label={`Quick start ${prot.title}`}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 active:scale-95"
                  >
                    <Play className="w-4 h-4 fill-current" />
                  </button>
                </div>
              );
            })}
          </div>

          <div
            ref={breathDetailRef}
            className="lg:col-span-7 scroll-mt-20 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 sm:p-6 flex flex-col items-center text-center space-y-5"
          >
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {selectedBreath.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Gentle rhythmic pacing — breathe comfortably without forcing or straining.
              </p>
            </div>

            {/* Animated Breathing Circle */}
            <div className="relative w-56 h-56 flex items-center justify-center">
              <div
                className="w-40 h-40 rounded-full bg-gradient-to-br from-blue-500/25 to-cyan-400/25 border-2 border-cyan-400 flex flex-col items-center justify-center transition-transform duration-1000 ease-in-out motion-reduce:transition-none"
                style={{
                  transform: breathStatus === 'running' ? `scale(${phaseScale})` : 'scale(0.88)',
                }}
              >
                <Wind className="w-6 h-6 text-cyan-500 mb-1" />
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {breathStatus === 'running'
                    ? breathPhase
                    : breathStatus === 'paused'
                    ? 'Paused'
                    : breathStatus === 'completed'
                    ? 'Completed'
                    : 'Ready'}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatRunDuration(breathElapsedSecs)} /{' '}
                  {formatRunDuration(breathMinutes * 60)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {[1, 3, 5, 10].map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={breathRunning}
                  onClick={() => {
                    setBreathMinutes(m);
                    setBreathElapsedSecs(0);
                    setBreathStatus('idle');
                  }}
                  className={`min-h-[40px] sm:min-h-[36px] px-3.5 rounded-lg text-xs font-mono border disabled:opacity-40 active:scale-95 ${
                    breathMinutes === m
                      ? 'bg-blue-600/15 border-blue-500 text-blue-600 dark:text-cyan-400'
                      : 'bg-slate-50 dark:bg-[#0B111E] border-slate-200 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 w-full max-w-md">
              {breathStatus === 'idle' ? (
                <button
                  type="button"
                  onClick={() => {
                    setBreathElapsedSecs(0);
                    setBreathValidationMsg('');
                    setConfirmManualBreath(false);
                    setBreathStatus('running');
                  }}
                  className="flex-1 min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-95"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Guided Breathing
                </button>
              ) : breathStatus === 'completed' ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleFinishBreathing(false)}
                    className="flex-1 min-h-[48px] px-5 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-95"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Save Completed Session
                  </button>
                  <button
                    type="button"
                    onClick={handleResetBreathing}
                    className="min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-700 text-xs font-medium active:scale-95"
                  >
                    Reset
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setBreathStatus((s) => (s === 'running' ? 'paused' : 'running'))
                    }
                    className="flex-1 min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-700 text-xs font-semibold active:scale-95"
                  >
                    {breathPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetBreathing}
                    className="min-h-[48px] min-w-[48px] rounded-xl bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-700 flex items-center justify-center active:scale-95"
                    aria-label="Reset breathing session"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={!canLogTimedBreath}
                    onClick={() => handleFinishBreathing(false)}
                    className="flex-1 min-h-[48px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Stop &amp; Save
                  </button>
                </>
              )}
            </div>

            {!canLogTimedBreath && (
              <div className="w-full max-w-md pt-1 flex flex-col items-center gap-2">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {breathValidationMsg ||
                    `Minimum ${MIN_BREATH_ELAPSED_SECS}s required to save timed session, or log manually:`}
                </p>
                {!confirmManualBreath ? (
                  <button
                    type="button"
                    onClick={() => setConfirmManualBreath(true)}
                    className="min-h-[40px] px-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-medium active:scale-95"
                  >
                    Manual Log (No Timer)
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                    <span>Save without running timer?</span>
                    <button
                      type="button"
                      onClick={() => handleFinishBreathing(true)}
                      className="min-h-[36px] px-3 rounded-lg bg-amber-600 text-white font-semibold"
                    >
                      Save Manual
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmManualBreath(false)}
                      className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}

            {breathSavedMsg && <p className="text-xs text-emerald-500">{breathSavedMsg}</p>}

            <div className="w-full pt-4 border-t border-slate-200 dark:border-slate-800/80 text-left">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Recent Mindfulness &amp; Breathing History ({db.vitalPro.breathingLogs.length})
              </h3>
              {db.vitalPro.breathingLogs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No sessions logged yet.
                </p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {db.vitalPro.breathingLogs.slice(0, 5).map((b) => {
                    const isManual = b.title.includes('[Manual');
                    const displayTitle = b.title.replace(' [Manual]', '');
                    return (
                      <div key={b.id} className="flex justify-between gap-2 text-slate-600 dark:text-slate-300">
                        <span className="min-w-0 truncate">
                          {displayTitle}
                          {isManual && (
                            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-medium">
                              Manual
                            </span>
                          )}{' '}
                          · {b.date}
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {b.cyclesCompleted} cycles
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DAILY PHYSICAL ACTIVITY TAB (All 9 Types) */}
      {activeTab === 'activity' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6">
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
            {PHYSICAL_ACTIVITIES.map((act) => {
              const active = selectedActivity.id === act.id;
              return (
                <div
                  key={act.id}
                  className={`rounded-2xl p-3.5 border transition-colors flex items-center justify-between gap-2.5 ${
                    active
                      ? 'bg-white dark:bg-[#101726] border-cyan-500'
                      : 'bg-white dark:bg-[#101726] border-slate-200 dark:border-slate-800/80'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedActivity(act);
                      setActDurationMins(act.defaultMinutes);
                      setActSecondsLeft(act.defaultMinutes * 60);
                      setActElapsedSecs(0);
                      setActStatus('idle');
                      setActValidationMsg('');
                      setConfirmManualAct(false);
                      scrollToRefOnMobile(activityDetailRef);
                    }}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="text-[11px] text-blue-600 dark:text-cyan-400 font-medium truncate">
                      {act.categoryLabel} · {act.defaultMinutes} min
                    </div>
                    <h2 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {act.title}
                    </h2>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedActivity(act);
                      setActDurationMins(act.defaultMinutes);
                      setActSecondsLeft(act.defaultMinutes * 60);
                      setActElapsedSecs(0);
                      setActValidationMsg('');
                      setConfirmManualAct(false);
                      setActStatus('running');
                      void triggerNativeHaptic('LIGHT');
                      scrollToRefOnMobile(activityDetailRef);
                    }}
                    aria-label={`Quick start ${act.title}`}
                    className="min-h-[42px] min-w-[42px] rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 active:scale-95"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>
              );
            })}
          </div>

          <div ref={activityDetailRef} className="lg:col-span-7 scroll-mt-20 space-y-5">
            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-cyan-600 dark:text-cyan-400 font-medium">
                    {selectedActivity.categoryLabel}
                  </p>
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mt-1">
                    {selectedActivity.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {selectedActivity.summary}
                  </p>
                </div>
                <Activity className="w-6 h-6 text-blue-500 shrink-0" />
              </div>

              {/* Single Clean Inline Activity Timer (right under title — zero scrolling, zero duplicate bar!) */}
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] text-cyan-600 dark:text-cyan-400 font-medium">
                      Activity Timer ·{' '}
                      {actStatus === 'running'
                        ? 'Running'
                        : actStatus === 'paused'
                        ? 'Paused'
                        : actStatus === 'completed'
                        ? 'Completed'
                        : 'Ready'}
                    </span>
                    <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatRunDuration(actSecondsLeft)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void triggerNativeHaptic('LIGHT');
                        setActValidationMsg('');
                        setConfirmManualAct(false);
                        setActStatus((s) => (s === 'running' ? 'paused' : 'running'));
                      }}
                      className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold active:scale-95"
                    >
                      {actTimerRunning
                        ? 'Pause'
                        : actStatus === 'paused'
                        ? 'Resume'
                        : 'Start Timer'}
                    </button>
                    <button
                      type="button"
                      onClick={handleResetActivity}
                      aria-label="Reset activity timer"
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center active:scale-95"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!canLogTimedAct}
                      onClick={() => handleCompleteActivity(false)}
                      className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Log Activity
                    </button>
                  </div>
                </div>

                {!canLogTimedAct && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {actValidationMsg ||
                        `Run timer at least ${MIN_ACTIVITY_ELAPSED_SECS}s to log timed session.`}
                    </p>
                    {!confirmManualAct ? (
                      <button
                        type="button"
                        onClick={() => setConfirmManualAct(true)}
                        className="min-h-[40px] px-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-medium active:scale-95"
                      >
                        Manual Log (No Timer)
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="text-amber-700 dark:text-amber-300">Log without timer?</span>
                        <button
                          type="button"
                          onClick={() => handleCompleteActivity(true)}
                          className="min-h-[36px] px-3 rounded-lg bg-amber-600 text-white font-semibold"
                        >
                          Save Manual
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmManualAct(false)}
                          className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {actSavedMsg && <p className="text-xs text-emerald-500">{actSavedMsg}</p>}

              <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] p-4 space-y-2 text-xs">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                  Instruction Guide
                </h3>
                <ul className="list-disc pl-4 space-y-1.5 text-slate-600 dark:text-slate-300">
                  {selectedActivity.instructions.map((ins, i) => (
                    <li key={i}>{ins}</li>
                  ))}
                </ul>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    Duration (minutes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={actDurationMins}
                    onChange={(e) => {
                      const val = Math.max(1, Number(e.target.value));
                      setActDurationMins(val);
                      if (actStatus === 'idle') {
                        setActSecondsLeft(val * 60);
                        setActElapsedSecs(0);
                      }
                    }}
                    className="w-full min-h-[42px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                {(selectedActivity.id === 'walking' ||
                  selectedActivity.id === 'light_jogging') && (
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                      Optional Distance (km)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={actDistanceKm}
                      onChange={(e) => setActDistanceKm(e.target.value)}
                      placeholder="e.g., 1.8"
                      className="w-full min-h-[42px] rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-5 sm:p-6">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Saved Activity History
              </h3>
              {db.vitalPro.activityLogs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No physical activity breaks logged yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                  {db.vitalPro.activityLogs.slice(0, 8).map((a) => {
                    const isManual = a.notes?.includes('[Manual');
                    return (
                      <div key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {a.title}
                          </span>
                          {isManual && (
                            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-medium">
                              Manual
                            </span>
                          )}
                          <span className="text-slate-500 dark:text-slate-400 ml-2">
                            · {a.date}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-cyan-600 dark:text-cyan-400 font-semibold shrink-0">
                          {a.durationMinutes}m{a.distanceKm ? ` · ${a.distanceKm} km` : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
