import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Wind,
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

interface YogaAndMovementStudioViewProps {
  db: AppDatabaseState;
  initialTab?: 'yoga' | 'breathing' | 'activity';
  onSaveYogaLog: (log: YogaLog) => void;
  onSaveBreathingLog: (log: BreathingLog) => void;
  onSaveActivityLog: (log: PhysicalActivityLog) => void;
}

const PoseDiagramSvg: React.FC<{ diagramType: YogaPoseDefinition['diagramType'] }> = ({
  diagramType,
}) => {
  return (
    <svg
      viewBox="0 0 240 160"
      className="w-full h-44 rounded-xl bg-slate-900 dark:bg-[#050810] border border-slate-700/50"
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

  // Yoga Studio State
  const [selectedCategory, setSelectedCategory] = useState<YogaCategory | 'All'>('All');
  const [selectedPose, setSelectedPose] = useState<YogaPoseDefinition>(YOGA_POSES[0]);
  const [showSvgGuide, setShowSvgGuide] = useState(false);
  const [yogaTimerRunning, setYogaTimerRunning] = useState(false);
  const [yogaSecondsLeft, setYogaSecondsLeft] = useState(YOGA_POSES[0].suggestedMinutes * 60);
  const [yogaSavedMsg, setYogaSavedMsg] = useState('');

  // Breathing Studio State
  const [selectedBreath, setSelectedBreath] = useState<BreathingProtocol>(BREATHING_PROTOCOLS[0]);
  const [breathMinutes, setBreathMinutes] = useState(BREATHING_PROTOCOLS[0].defaultMinutes);
  const [breathRunning, setBreathRunning] = useState(false);
  const [breathPaused, setBreathPaused] = useState(false);
  const [breathElapsedSecs, setBreathElapsedSecs] = useState(0);
  const [breathSavedMsg, setBreathSavedMsg] = useState('');

  // Daily Physical Activity State
  const [selectedActivity, setSelectedActivity] = useState<PhysicalActivityGuide>(
    PHYSICAL_ACTIVITIES[0]
  );
  const [actDurationMins, setActDurationMins] = useState(PHYSICAL_ACTIVITIES[0].defaultMinutes);
  const [actDistanceKm, setActDistanceKm] = useState('');
  const [actTimerRunning, setActTimerRunning] = useState(false);
  const [actSecondsLeft, setActSecondsLeft] = useState(
    PHYSICAL_ACTIVITIES[0].defaultMinutes * 60
  );
  const [actSavedMsg, setActSavedMsg] = useState('');

  // Yoga Timer Effect
  useEffect(() => {
    if (!yogaTimerRunning) return;
    const t = window.setInterval(() => {
      setYogaSecondsLeft((prev) => {
        if (prev <= 1) {
          setYogaTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [yogaTimerRunning]);

  // Breathing Timer Effect
  useEffect(() => {
    if (!breathRunning || breathPaused) return;
    const totalTargetSecs = breathMinutes * 60;
    const t = window.setInterval(() => {
      setBreathElapsedSecs((prev) => {
        const next = prev + 1;
        if (next >= totalTargetSecs) {
          setBreathRunning(false);
          setBreathPaused(false);
          return totalTargetSecs;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [breathRunning, breathPaused, breathMinutes]);

  // Activity Timer Effect
  useEffect(() => {
    if (!actTimerRunning) return;
    const t = window.setInterval(() => {
      setActSecondsLeft((prev) => {
        if (prev <= 1) {
          setActTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [actTimerRunning]);

  const filteredPoses =
    selectedCategory === 'All'
      ? YOGA_POSES
      : YOGA_POSES.filter((p) => p.category === selectedCategory);

  const handleCompleteYoga = () => {
    setYogaTimerRunning(false);
    const totalPlanned = selectedPose.suggestedMinutes * 60;
    const elapsedMins = Math.max(
      1,
      Math.round((totalPlanned - yogaSecondsLeft) / 60) || selectedPose.suggestedMinutes
    );
    onSaveYogaLog({
      id: `yoga_${Date.now()}`,
      poseId: selectedPose.id,
      poseName: selectedPose.name,
      category: selectedPose.category,
      date: getTodayDateStr(),
      durationMinutes: elapsedMins,
      completedAt: new Date().toISOString(),
    });
    setYogaSecondsLeft(selectedPose.suggestedMinutes * 60);
    setYogaSavedMsg(`Logged ${selectedPose.name} (${elapsedMins}m).`);
    setTimeout(() => setYogaSavedMsg(''), 3000);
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

  const handleFinishBreathing = () => {
    const secs = Math.max(10, breathElapsedSecs || breathMinutes * 60);
    const cycles = Math.max(1, Math.floor(secs / Math.max(1, cycleLength)));
    onSaveBreathingLog({
      id: `breath_${Date.now()}`,
      sessionType: selectedBreath.id,
      title: selectedBreath.title,
      date: getTodayDateStr(),
      durationSeconds: secs,
      cyclesCompleted: cycles,
      completedAt: new Date().toISOString(),
    });
    setBreathRunning(false);
    setBreathPaused(false);
    setBreathElapsedSecs(0);
    setBreathSavedMsg(`Completed ${selectedBreath.title} (${cycles} cycles).`);
    setTimeout(() => setBreathSavedMsg(''), 3000);
  };

  const handleCompleteActivity = () => {
    setActTimerRunning(false);
    const dist = actDistanceKm ? Math.max(0, Number(actDistanceKm)) : undefined;
    onSaveActivityLog({
      id: `act_${Date.now()}`,
      activityType: selectedActivity.id,
      title: selectedActivity.title,
      date: getTodayDateStr(),
      durationMinutes: Math.max(1, actDurationMins),
      distanceKm: dist && !Number.isNaN(dist) ? dist : undefined,
      completedAt: new Date().toISOString(),
    });
    setActSecondsLeft(actDurationMins * 60);
    setActDistanceKm('');
    setActSavedMsg(`Logged ${selectedActivity.title} (${actDurationMins}m).`);
    setTimeout(() => setActSavedMsg(''), 3000);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800/80 pb-5">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100">
            Yoga, Breathing &amp; Movement Studio
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Beginner-safe yoga (Hindi &amp; English), paced breathing (1–10 min), and 11 comfort-paced student physical activities.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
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
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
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
        <div className="space-y-6">
          {/* 7 Categories Bar */}
          <div className="flex flex-wrap gap-2">
            {(['All', ...YOGA_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  if (cat !== 'All') {
                    const match = YOGA_POSES.find((p) => p.category === cat);
                    if (match) {
                      setSelectedPose(match);
                      setYogaTimerRunning(false);
                      setYogaSecondsLeft(match.suggestedMinutes * 60);
                    }
                  }
                }}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border transition-colors ${
                  selectedCategory === cat
                    ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300'
                    : 'bg-white dark:bg-[#101726] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Pose Selector List */}
            <div className="lg:col-span-5 space-y-3">
              {filteredPoses.map((pose) => {
                const active = selectedPose.id === pose.id;
                return (
                  <button
                    key={pose.id}
                    type="button"
                    onClick={() => {
                      setSelectedPose(pose);
                      setYogaTimerRunning(false);
                      setYogaSecondsLeft(pose.suggestedMinutes * 60);
                    }}
                    className={`w-full text-left rounded-2xl p-4 border transition-colors ${
                      active
                        ? 'bg-white dark:bg-[#101726] border-cyan-500'
                        : 'bg-white dark:bg-[#101726] border-slate-200 dark:border-slate-800/80 hover:border-blue-500/40'
                    }`}
                  >
                    <div className="text-[11px] text-blue-600 dark:text-cyan-400 font-medium">
                      {pose.category} · {pose.difficulty} · {pose.suggestedMinutes} min
                    </div>
                    <h2 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {pose.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {pose.sanskritName} · {pose.hindiName}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Selected Pose Detail + Timer + Hindi/English Guide */}
            <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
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
                    className="min-h-[34px] px-3 rounded-lg bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {showSvgGuide ? 'Studio Illustration' : 'Alignment Diagram'}
                  </button>
                )}
              </div>

              {/* High-resolution Studio Illustration or Alignment Diagram */}
              {!showSvgGuide && selectedPose.imageUrl ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900">
                  <img
                    src={selectedPose.imageUrl}
                    alt={`${selectedPose.name} yoga studio guide`}
                    className="w-full h-56 object-cover"
                  />
                </div>
              ) : (
                <PoseDiagramSvg diagramType={selectedPose.diagramType} />
              )}

              {/* Bilingual Explanations */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs leading-relaxed">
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

              {/* Pose Session Timer */}
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Session Timer
                  </span>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatRunDuration(yogaSecondsLeft)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setYogaTimerRunning(!yogaTimerRunning)}
                    className="min-h-[40px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {yogaTimerRunning ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        Start Timer
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setYogaTimerRunning(false);
                      setYogaSecondsLeft(selectedPose.suggestedMinutes * 60);
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 text-xs"
                    aria-label="Reset yoga timer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCompleteYoga}
                    className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Log Complete
                  </button>
                </div>
              </div>
              {yogaSavedMsg && <p className="text-xs text-emerald-500">{yogaSavedMsg}</p>}
            </div>
          </div>

          {/* Yoga Completion History */}
          <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Yoga Completion History
            </h2>
            {db.vitalPro.yogaLogs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No yoga sessions completed yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                {db.vitalPro.yogaLogs.slice(0, 8).map((log) => (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {log.poseName}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 ml-2">
                        · {log.category} · {log.date}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-cyan-600 dark:text-cyan-400 font-semibold">
                      {log.durationMinutes}m
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BREATHING & CALM TAB */}
      {activeTab === 'breathing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3">
            {BREATHING_PROTOCOLS.map((prot) => {
              const active = selectedBreath.id === prot.id;
              return (
                <button
                  key={prot.id}
                  type="button"
                  onClick={() => {
                    setSelectedBreath(prot);
                    setBreathMinutes(prot.defaultMinutes);
                    setBreathRunning(false);
                    setBreathPaused(false);
                    setBreathElapsedSecs(0);
                  }}
                  className={`w-full text-left rounded-2xl p-4 border transition-colors ${
                    active
                      ? 'bg-white dark:bg-[#101726] border-cyan-500'
                      : 'bg-white dark:bg-[#101726] border-slate-200 dark:border-slate-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-blue-600 dark:text-cyan-400 font-medium">
                      {prot.subtitle}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {prot.defaultMinutes}m
                    </span>
                  </div>
                  <h2 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {prot.title}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {prot.guidance}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 flex flex-col items-center text-center space-y-6">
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
                  transform: breathRunning ? `scale(${phaseScale})` : 'scale(0.88)',
                }}
              >
                <Wind className="w-6 h-6 text-cyan-500 mb-1" />
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {breathRunning ? breathPhase : 'Ready'}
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
                  onClick={() => setBreathMinutes(m)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-mono border disabled:opacity-40 ${
                    breathMinutes === m
                      ? 'bg-blue-600/15 border-blue-500 text-blue-600 dark:text-cyan-400'
                      : 'bg-slate-50 dark:bg-[#0B111E] border-slate-200 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {!breathRunning ? (
                <button
                  type="button"
                  onClick={() => {
                    setBreathElapsedSecs(0);
                    setBreathPaused(false);
                    setBreathRunning(true);
                  }}
                  className="min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-semibold inline-flex items-center gap-2"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Guided Breathing
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setBreathPaused(!breathPaused)}
                    className="min-h-[44px] px-5 rounded-xl bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  >
                    {breathPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={handleFinishBreathing}
                    className="min-h-[44px] px-5 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Stop &amp; Save
                  </button>
                </>
              )}
            </div>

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
                  {db.vitalPro.breathingLogs.slice(0, 5).map((b) => (
                    <div key={b.id} className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>
                        {b.title} · {b.date}
                      </span>
                      <span className="font-mono tabular-nums">
                        {b.cyclesCompleted} cycles
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DAILY PHYSICAL ACTIVITY TAB (All 9 Types) */}
      {activeTab === 'activity' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            {PHYSICAL_ACTIVITIES.map((act) => {
              const active = selectedActivity.id === act.id;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => {
                    setSelectedActivity(act);
                    setActDurationMins(act.defaultMinutes);
                    setActSecondsLeft(act.defaultMinutes * 60);
                    setActTimerRunning(false);
                  }}
                  className={`text-left rounded-2xl p-4 border transition-colors ${
                    active
                      ? 'bg-white dark:bg-[#101726] border-cyan-500'
                      : 'bg-white dark:bg-[#101726] border-slate-200 dark:border-slate-800/80'
                  }`}
                >
                  <div className="text-[11px] text-blue-600 dark:text-cyan-400 font-medium">
                    {act.categoryLabel} · {act.defaultMinutes} min suggested
                  </div>
                  <h2 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {act.title}
                  </h2>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-5">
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
                      if (!actTimerRunning) setActSecondsLeft(val * 60);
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

              <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Activity Timer
                  </span>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatRunDuration(actSecondsLeft)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActTimerRunning(!actTimerRunning)}
                    className="min-h-[40px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                  >
                    {actTimerRunning ? 'Pause' : 'Start Timer'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCompleteActivity}
                    className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Log Activity
                  </button>
                </div>
              </div>
              {actSavedMsg && <p className="text-xs text-emerald-500">{actSavedMsg}</p>}
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Saved Activity History
              </h3>
              {db.vitalPro.activityLogs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No physical activity breaks logged yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                  {db.vitalPro.activityLogs.slice(0, 8).map((a) => (
                    <div key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {a.title}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 ml-2">
                          · {a.date}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-cyan-600 dark:text-cyan-400 font-semibold">
                        {a.durationMinutes}m{a.distanceKm ? ` · ${a.distanceKm} km` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
