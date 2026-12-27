import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  Flashlight,
  Settings2,
  Smartphone,
} from 'lucide-react';
import {
  AlarmCategory,
  AlarmConfiguration,
  AlarmMemoryMode,
  AlarmProSettings,
  AlarmShakeSensitivity,
  AlarmSoundId,
  AlarmVibrationMode,
  ChallengeDifficulty,
  DayOfWeek,
  TimetableEntry,
} from '../../core/types';
import { ALARM_RINGTONE_CATALOG } from '../../core/alarmAudioEngine';
import {
  ALARM_CATEGORY_OPTIONS,
  DEFAULT_ALARM_PRO_SETTINGS,
} from '../../core/alarmUtils';

interface AlarmSettingsPanelProps {
  settings: AlarmProSettings;
  timetable: TimetableEntry[];
  alarms: AlarmConfiguration[];
  onSaveSettings: (next: AlarmProSettings) => void;
  onSyncTimetableAlarm: (entry: TimetableEntry, existingAlarm?: AlarmConfiguration) => void;
}

const VALID_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const AlarmSettingsPanel: React.FC<AlarmSettingsPanelProps> = ({
  settings,
  timetable,
  alarms,
  onSaveSettings,
  onSyncTimetableAlarm,
}) => {
  const merged = { ...DEFAULT_ALARM_PRO_SETTINGS, ...settings };
  const [sensorTesting, setSensorTesting] = useState(false);
  const [sensorPeak, setSensorPeak] = useState<number>(0);
  const [sensorStatus, setSensorStatus] = useState('');
  const [torchStatus, setTorchStatus] = useState('');
  const [confirmOverwrite, setConfirmOverwrite] = useState<{
    entry: TimetableEntry;
    existing: AlarmConfiguration;
  } | null>(null);
  const torchStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!sensorTesting) return;
    let received = false;
    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity || e.acceleration;
      if (!acc) return;
      received = true;
      const mag = Math.sqrt((acc.x ?? 0) ** 2 + (acc.y ?? 0) ** 2 + (acc.z ?? 0) ** 2);
      setSensorPeak((prev) => Math.max(prev, Math.round(mag * 10) / 10));
    };
    window.addEventListener('devicemotion', onMotion);
    const timeout = window.setTimeout(() => {
      if (!received) {
        setSensorStatus('No live motion sensor events detected on this device/browser.');
      } else {
        setSensorStatus('Motion sensor active and responding.');
      }
    }, 1800);
    return () => {
      window.removeEventListener('devicemotion', onMotion);
      window.clearTimeout(timeout);
    };
  }, [sensorTesting]);

  useEffect(() => {
    return () => {
      if (torchStreamRef.current) {
        torchStreamRef.current.getTracks().forEach((t) => t.stop());
        torchStreamRef.current = null;
      }
    };
  }, []);

  const handleTestFlashlight = async () => {
    setTorchStatus('Checking flashlight support...');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setTorchStatus('Flashlight API unavailable in this browser.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      torchStreamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      const caps = track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
      if (!caps || !caps.torch) {
        stream.getTracks().forEach((t) => t.stop());
        torchStreamRef.current = null;
        setTorchStatus('Camera torch/flashlight not supported on this device.');
        return;
      }
      await track.applyConstraints({
        advanced: [{ torch: true } as MediaTrackConstraintSet],
      });
      setTorchStatus('Flashlight test ON (auto-off in 1.5s).');
      window.setTimeout(() => {
        track.applyConstraints({
          advanced: [{ torch: false } as MediaTrackConstraintSet],
        }).catch(() => {});
        stream.getTracks().forEach((t) => t.stop());
        if (torchStreamRef.current === stream) torchStreamRef.current = null;
        setTorchStatus('Flashlight test finished.');
      }, 1500);
    } catch {
      setTorchStatus('Camera permission denied or flashlight unavailable.');
    }
  };

  const patch = (partial: Partial<AlarmProSettings>) => {
    onSaveSettings({ ...merged, ...partial });
  };

  const uniqueSlots = timetable.filter((t) =>
    /^([01]\d|2[0-3]):([0-5]\d)$/.test((t.startTime || '').trim())
  );

  return (
    <div className="space-y-4">
      {/* Defaults */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Settings2 className="w-4 h-4 text-[#00D68F]" />
          <h2 className="text-sm font-semibold text-[#F5F7F7]">
            Default New Alarm Settings
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[#929B9B]">Default Category</span>
            <select
              value={merged.defaultCategory}
              onChange={(e) => patch({ defaultCategory: e.target.value as AlarmCategory })}
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 text-[#F5F7F7]"
            >
              {ALARM_CATEGORY_OPTIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[#929B9B]">Default Ringtone</span>
            <select
              value={merged.defaultSoundId}
              onChange={(e) => patch({ defaultSoundId: e.target.value as AlarmSoundId })}
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 text-[#F5F7F7]"
            >
              {ALARM_RINGTONE_CATALOG.map((tone) => (
                <option key={tone.id} value={tone.id}>
                  {tone.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[#929B9B]">Default Volume ({merged.defaultVolumePercent}%)</span>
            <input
              type="range"
              min={10}
              max={100}
              value={merged.defaultVolumePercent}
              onChange={(e) => patch({ defaultVolumePercent: Number(e.target.value) })}
              className="w-full accent-[#00D68F] mt-2"
            />
          </label>

          <label className="space-y-1">
            <span className="text-[#929B9B]">Vibration Intensity</span>
            <select
              value={merged.defaultVibrationMode}
              onChange={(e) =>
                patch({ defaultVibrationMode: e.target.value as AlarmVibrationMode })
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 text-[#F5F7F7]"
            >
              <option value="strong">Strong</option>
              <option value="continuous">Continuous</option>
              <option value="pulse">Pulse</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[#929B9B]">Default Snooze (minutes)</span>
            <input
              type="number"
              min={1}
              max={60}
              value={merged.defaultSnoozeMinutes}
              onChange={(e) =>
                patch({
                  defaultSnoozeMinutes: Math.max(1, Math.min(60, Number(e.target.value) || 5)),
                })
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 font-mono text-[#F5F7F7]"
            />
          </label>

          <label className="space-y-1">
            <span className="text-[#929B9B]">Max Snooze Count (0 = unlimited)</span>
            <input
              type="number"
              min={0}
              max={10}
              value={merged.defaultMaxSnoozeCount}
              onChange={(e) =>
                patch({
                  defaultMaxSnoozeCount: Math.max(0, Math.min(10, Number(e.target.value) || 0)),
                })
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 font-mono text-[#F5F7F7]"
            />
          </label>

          <label className="space-y-1">
            <span className="text-[#929B9B]">Default Mission Difficulty</span>
            <select
              value={merged.defaultDifficulty}
              onChange={(e) =>
                patch({ defaultDifficulty: e.target.value as ChallengeDifficulty })
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 text-[#F5F7F7]"
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[#929B9B]">Default Memory Mode</span>
            <select
              value={merged.defaultMemoryMode}
              onChange={(e) => patch({ defaultMemoryMode: e.target.value as AlarmMemoryMode })}
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 text-[#F5F7F7]"
            >
              <option value="numbers">Numbers (Digits)</option>
              <option value="symbols">Symbols (◆▲●★)</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[#929B9B]">Default Step Target</span>
            <input
              type="number"
              min={5}
              max={500}
              value={merged.defaultStepTargetCount}
              onChange={(e) =>
                patch({
                  defaultStepTargetCount: Math.max(5, Math.min(500, Number(e.target.value) || 20)),
                })
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 font-mono text-[#F5F7F7]"
            />
          </label>

          <label className="space-y-1">
            <span className="text-[#929B9B]">Default Shake Target</span>
            <input
              type="number"
              min={5}
              max={200}
              value={merged.defaultShakeTargetCount}
              onChange={(e) =>
                patch({
                  defaultShakeTargetCount: Math.max(5, Math.min(200, Number(e.target.value) || 20)),
                })
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 font-mono text-[#F5F7F7]"
            />
          </label>

          <label className="space-y-1">
            <span className="text-[#929B9B]">Shake Sensitivity</span>
            <select
              value={merged.defaultShakeSensitivity}
              onChange={(e) =>
                patch({ defaultShakeSensitivity: e.target.value as AlarmShakeSensitivity })
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 text-[#F5F7F7]"
            >
              <option value="low">Low (harder shake)</option>
              <option value="medium">Medium (balanced)</option>
              <option value="high">High (sensitive)</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
          <button
            type="button"
            onClick={() => patch({ defaultFlashlightEnabled: !merged.defaultFlashlightEnabled })}
            className={`min-h-[44px] rounded-xl border px-3.5 flex items-center justify-between font-medium ${
              merged.defaultFlashlightEnabled
                ? 'bg-[#00D68F]/15 border-[#00D68F]/45 text-[#00D68F]'
                : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
            }`}
          >
            <span>Default Flashlight Alert</span>
            <span>{merged.defaultFlashlightEnabled ? 'ON' : 'OFF'}</span>
          </button>
          <button
            type="button"
            onClick={() => patch({ defaultGradualAfterSnooze: !merged.defaultGradualAfterSnooze })}
            className={`min-h-[44px] rounded-xl border px-3.5 flex items-center justify-between font-medium ${
              merged.defaultGradualAfterSnooze
                ? 'bg-[#00D68F]/15 border-[#00D68F]/45 text-[#00D68F]'
                : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
            }`}
          >
            <span>Gradual Volume After Snooze</span>
            <span>{merged.defaultGradualAfterSnooze ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </div>

      {/* Hardware Tests */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#F5F7F7]">Sensor &amp; Hardware Tests</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSensorPeak(0);
              setSensorStatus('');
              setSensorTesting((v) => !v);
            }}
            className="min-h-[46px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3.5 text-xs font-semibold text-[#F5F7F7] inline-flex items-center justify-center gap-2"
          >
            <Smartphone className="w-4 h-4 text-[#00D68F]" />
            {sensorTesting ? `Stop Sensor Test (Peak: ${sensorPeak})` : 'Test Motion Sensor'}
          </button>

          <button
            type="button"
            onClick={handleTestFlashlight}
            className="min-h-[46px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3.5 text-xs font-semibold text-[#F5F7F7] inline-flex items-center justify-center gap-2"
          >
            <Flashlight className="w-4 h-4 text-amber-400" />
            Test Flashlight Alert
          </button>
        </div>
        {(sensorStatus || sensorTesting) && (
          <p className="text-xs text-[#929B9B]">
            {sensorTesting
              ? `Shake or move phone now. Peak magnitude: ${sensorPeak} m/s² (shake threshold ≈ 19).`
              : sensorStatus}
          </p>
        )}
        {torchStatus && <p className="text-xs text-[#929B9B]">{torchStatus}</p>}
      </div>

      {/* Timetable ↔ Alarm Sync */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-[#438BFF]" />
          <h3 className="text-sm font-semibold text-[#F5F7F7]">Timetable → Smart Alarm Sync</h3>
        </div>

        {uniqueSlots.length === 0 ? (
          <p className="text-xs text-[#929B9B]">
            No timetable slots found yet. Add study slots in Timetable to create linked alarms here.
          </p>
        ) : (
          <div className="space-y-2">
            {uniqueSlots.map((slot) => {
              const existing = alarms.find(
                (a) => a.sourceTimetableId === slot.id || (a.time === slot.startTime && a.label === slot.title)
              );
              const dayLabel =
                slot.dayOfWeek === 'Daily'
                  ? 'Daily'
                  : VALID_DAYS.includes(slot.dayOfWeek as DayOfWeek)
                  ? slot.dayOfWeek
                  : 'One-time';

              return (
                <div key={slot.id} className="space-y-2">
                  <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F5F7F7] truncate">
                        {slot.startTime} · {slot.title}
                      </div>
                      <div className="text-[11px] text-[#929B9B]">
                        {dayLabel}
                        {existing ? ' · Linked alarm exists' : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (existing) {
                          setConfirmOverwrite({ entry: slot, existing });
                        } else {
                          onSyncTimetableAlarm(slot);
                        }
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-[#121719] border border-white/[0.1] text-xs font-semibold text-[#00D68F] shrink-0"
                    >
                      {existing ? 'Update Alarm' : 'Create Alarm'}
                    </button>
                  </div>
                  {confirmOverwrite?.entry.id === slot.id && (
                    <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 p-3 space-y-2 text-xs">
                      <p className="text-amber-300 font-medium">
                        Update existing alarm &ldquo;{confirmOverwrite.existing.label}&rdquo; ({confirmOverwrite.existing.time}) to match &ldquo;{confirmOverwrite.entry.title}&rdquo; ({confirmOverwrite.entry.startTime})?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSyncTimetableAlarm(confirmOverwrite.entry, confirmOverwrite.existing);
                            setConfirmOverwrite(null);
                          }}
                          className="min-h-[38px] px-3.5 rounded-lg bg-[#00D68F] text-[#050607] font-semibold"
                        >
                          Confirm Update
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmOverwrite(null)}
                          className="min-h-[38px] px-3.5 rounded-lg bg-[#0D1012] border border-white/[0.1] text-[#929B9B]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
