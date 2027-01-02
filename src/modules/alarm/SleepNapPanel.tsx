import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  Moon,
  Play,
  Square,
  Sunrise,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import { computeSleepCycleOptions } from '../../core/alarmUtils';
import {
  SLEEP_SOUNDS,
  SleepSoundId,
  sleepAudioEngine,
} from '../../core/sleepAudioEngine';
import { ProBadge } from '../../components/ProBadge';

interface SleepNapPanelProps {
  onQuickCreateAlarm: (timeHHMM: string, label: string) => void;
  onStartPowerNap: (minutes: number) => void;
  activeNapEndsAtMs: number | null;
  onCancelPowerNap: () => void;
}

const NAP_PRESETS = [15, 20, 30, 45, 90] as const;
const SLEEP_TIMER_PRESETS = [0, 15, 30, 45, 60] as const; // 0 = continuous

export const SleepNapPanel: React.FC<SleepNapPanelProps> = ({
  onQuickCreateAlarm,
  onStartPowerNap,
  activeNapEndsAtMs,
  onCancelPowerNap,
}) => {
  const [cycleMode, setCycleMode] = useState<'sleep_now' | 'wake_at'>('sleep_now');
  const [targetWakeHHMM, setTargetWakeHHMM] = useState('06:00');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [activeSound, setActiveSound] = useState<SleepSoundId | null>(() =>
    sleepAudioEngine.getActiveSound()
  );
  const [soundVolume, setSoundVolume] = useState<number>(() =>
    Math.round(sleepAudioEngine.getVolume() * 100)
  );
  const [soundTimerMins, setSoundTimerMins] = useState<number>(() =>
    sleepAudioEngine.getAutoStopMinutes()
  );
  const [soundEndsAtMs, setSoundEndsAtMs] = useState<number | null>(() =>
    sleepAudioEngine.getAutoStopEndsAtMs()
  );

  useEffect(() => {
    const hasFastTimer = Boolean(activeNapEndsAtMs || soundEndsAtMs);
    const delayMs = hasFastTimer ? 1000 : 30_000;
    setNowMs(Date.now());
    const t = window.setInterval(() => {
      setNowMs(Date.now());
    }, delayMs);
    return () => window.clearInterval(t);
  }, [activeNapEndsAtMs, soundEndsAtMs]);

  // Keep UI in sync with global sleep sound engine stop and auto-stop timer events
  useEffect(() => {
    const unsubStop = sleepAudioEngine.subscribeStop(() => {
      setActiveSound(null);
      setSoundEndsAtMs(null);
    });
    const unsubTimer = sleepAudioEngine.subscribeAutoStop((endsAt) => {
      setSoundEndsAtMs(endsAt);
    });
    setActiveSound(sleepAudioEngine.getActiveSound());
    setSoundEndsAtMs(sleepAudioEngine.getAutoStopEndsAtMs());
    return () => {
      unsubStop();
      unsubTimer();
    };
  }, []);

  const cycleOptions = useMemo(
    () => computeSleepCycleOptions(cycleMode, targetWakeHHMM),
    // Refresh "sleep_now" suggestions once per minute
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cycleMode, targetWakeHHMM, Math.floor(nowMs / 60_000)]
  );

  const napRemainingSec = activeNapEndsAtMs
    ? Math.max(0, Math.ceil((activeNapEndsAtMs - nowMs) / 1000))
    : 0;
  const napM = Math.floor(napRemainingSec / 60);
  const napS = napRemainingSec % 60;

  const soundRemainingMin = soundEndsAtMs
    ? Math.max(0, Math.ceil((soundEndsAtMs - nowMs) / 60_000))
    : 0;

  const handleToggleSound = (id: SleepSoundId) => {
    if (activeSound === id) {
      sleepAudioEngine.cancelAutoStopTimer();
      sleepAudioEngine.fadeOutAndStop(600);
      setActiveSound(null);
      setSoundEndsAtMs(null);
      return;
    }
    sleepAudioEngine.start(id, soundVolume / 100);
    setActiveSound(id);
    sleepAudioEngine.setAutoStopTimer(soundTimerMins);
  };

  return (
    <div className="space-y-5">
      {/* 1. Power Nap */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Timer className="w-4 h-4 text-[#00D68F]" />
            <h2 className="text-sm font-semibold text-[#F5F7F7]">Power Nap</h2>
          </div>
          {activeNapEndsAtMs && (
            <button
              type="button"
              onClick={onCancelPowerNap}
              className="min-h-[40px] sm:min-h-[32px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-red-400 active:scale-95 inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              Stop
            </button>
          )}
        </div>

        {activeNapEndsAtMs ? (
          <div className="rounded-xl bg-[#0D1012] border border-[#00D68F]/35 px-4 py-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-medium text-[#00D68F]">Nap running</div>
              <div className="mt-0.5 text-3xl font-bold font-mono tabular-nums text-[#F5F7F7]">
                {String(napM).padStart(2, '0')}:{String(napS).padStart(2, '0')}
              </div>
            </div>
            <AlarmClock className="w-7 h-7 text-[#00D68F]" />
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-2">
            {NAP_PRESETS.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => onStartPowerNap(mins)}
                className="min-h-[48px] rounded-xl bg-[#0D1012] border border-white/[0.08] hover:border-[#00D68F]/50 text-xs sm:text-sm font-semibold font-mono tabular-nums text-[#F5F7F7] transition-colors active:scale-95"
              >
                {mins}m
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. Sleep Cycle Calculator */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {cycleMode === 'sleep_now' ? (
              <Moon className="w-4 h-4 text-[#438BFF]" />
            ) : (
              <Sunrise className="w-4 h-4 text-amber-400" />
            )}
            <h2 className="text-sm font-semibold text-[#F5F7F7]">Sleep Cycles</h2>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-[#0D1012] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setCycleMode('sleep_now')}
              className={`min-h-[40px] sm:min-h-[32px] px-3.5 rounded-lg text-xs font-semibold active:scale-95 transition-all ${
                cycleMode === 'sleep_now'
                  ? 'bg-[#00D68F] text-[#050607]'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              Sleep Now
            </button>
            <button
              type="button"
              onClick={() => setCycleMode('wake_at')}
              className={`min-h-[40px] sm:min-h-[32px] px-3.5 rounded-lg text-xs font-semibold active:scale-95 transition-all ${
                cycleMode === 'wake_at'
                  ? 'bg-[#00D68F] text-[#050607]'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              Wake At
            </button>
          </div>
        </div>

        {cycleMode === 'wake_at' && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#0D1012] border border-white/[0.06] px-4 py-2.5">
            <span className="text-xs font-medium text-[#929B9B]">Target wake time</span>
            <input
              type="time"
              value={targetWakeHHMM}
              onChange={(e) => setTargetWakeHHMM(e.target.value)}
              className="min-h-[38px] rounded-lg bg-[#121719] border border-white/[0.1] px-3 text-sm font-mono font-semibold text-[#F5F7F7]"
            />
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {cycleOptions.map((opt) => (
            <button
              key={opt.cycles}
              type="button"
              onClick={() => {
                const safeWakeHHMM = /^([01]\d|2[0-3]):([0-5]\d)$/.test(
                  (targetWakeHHMM || '').trim()
                )
                  ? targetWakeHHMM.trim()
                  : '06:00';
                onQuickCreateAlarm(
                  cycleMode === 'sleep_now' ? opt.timeHHMM : safeWakeHHMM,
                  `Wake (${opt.hoursLabel})`
                );
              }}
              className={`rounded-xl border p-3.5 text-left transition-colors active:scale-95 ${
                opt.cycles === 5
                  ? 'bg-[#00D68F]/10 border-[#00D68F]/45'
                  : 'bg-[#0D1012] border-white/[0.08] hover:border-[#00D68F]/40'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[10px] font-semibold">
                <span className={opt.cycles === 5 ? 'text-[#00D68F]' : 'text-[#929B9B]'}>
                  {opt.hoursLabel}
                </span>
                <span className="text-[#929B9B]">{opt.cycles} cycles</span>
              </div>
              <div className="mt-1.5 text-base font-bold font-mono tabular-nums text-[#F5F7F7]">
                {opt.displayTime}
              </div>
              <div className="mt-1 text-[11px] font-medium text-[#00D68F]">
                {cycleMode === 'sleep_now'
                  ? 'Set alarm'
                  : `Set ${
                      /^([01]\d|2[0-3]):([0-5]\d)$/.test((targetWakeHHMM || '').trim())
                        ? targetWakeHHMM.trim()
                        : '06:00'
                    } wake`}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Ambient Sleep Sounds (100% Offline) */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#00D68F]" />
            <h2 className="text-sm font-semibold text-[#F5F7F7]">Sleep Sounds</h2>
            <ProBadge />
          </div>
          {activeSound && soundEndsAtMs && (
            <span className="text-xs font-mono tabular-nums text-[#00D68F]">
              {soundRemainingMin}m left
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {SLEEP_SOUNDS.map((sound) => {
            const isPlaying = activeSound === sound.id;
            return (
              <button
                key={sound.id}
                type="button"
                onClick={() => handleToggleSound(sound.id)}
                className={`min-h-[48px] px-3 rounded-xl border flex items-center justify-between gap-2 text-xs font-semibold transition-colors active:scale-95 ${
                  isPlaying
                    ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                    : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7] hover:border-white/[0.18]'
                }`}
              >
                <span className="truncate">{sound.label}</span>
                {isPlaying ? (
                  <Square className="w-3.5 h-3.5 shrink-0 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#929B9B]">Volume</span>
              <span className="font-mono tabular-nums text-[#F5F7F7]">{soundVolume}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={soundVolume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSoundVolume(v);
                sleepAudioEngine.setVolume(v / 100);
              }}
              className="w-full accent-[#00D68F]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-xs text-[#929B9B]">Auto-stop</div>
            <div className="flex gap-1.5">
              {SLEEP_TIMER_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setSoundTimerMins(m);
                    if (activeSound) {
                      sleepAudioEngine.setAutoStopTimer(m);
                    }
                  }}
                  className={`flex-1 min-h-[42px] sm:min-h-[34px] rounded-lg text-xs sm:text-[11px] font-semibold font-mono border active:scale-95 transition-transform ${
                    soundTimerMins === m
                      ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                      : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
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
  );
};
