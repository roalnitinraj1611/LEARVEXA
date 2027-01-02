import {
  AlarmCategory,
  AlarmChallengeKey,
  AlarmConfiguration,
  ChallengeDifficulty,
  DayOfWeek,
} from './types';

export const ALARM_LABEL_PRESETS = [
  'Wake Up',
  'Study',
  'Library',
  'Revision',
  'Morning Mock',
  'Night Recall',
];

export const ALARM_CATEGORY_OPTIONS: Array<{
  id: AlarmCategory;
  label: string;
  defaultTime: string;
}> = [
  { id: 'wake_up', label: 'Wake Up', defaultTime: '06:00' },
  { id: 'study_start', label: 'Study Start', defaultTime: '07:00' },
  { id: 'library', label: 'Library', defaultTime: '09:00' },
  { id: 'revision', label: 'Revision', defaultTime: '18:00' },
  { id: 'mock_test', label: 'Mock Test', defaultTime: '10:00' },
  { id: 'break', label: 'Break', defaultTime: '13:00' },
  { id: 'water', label: 'Water', defaultTime: '11:00' },
  { id: 'exercise', label: 'Exercise', defaultTime: '06:30' },
  { id: 'sleep', label: 'Sleep', defaultTime: '22:30' },
  { id: 'exam', label: 'Exam', defaultTime: '08:00' },
];

export function getAlarmCategoryLabel(cat?: AlarmCategory): string {
  return ALARM_CATEGORY_OPTIONS.find((c) => c.id === cat)?.label || 'Wake Up';
}

export const MEMORY_SYMBOL_CHARS = ['◆', '▲', '●', '★', '■', '♥', '♦', '♣'] as const;

export function generateSymbolSequence(length: number): string {
  let out = '';
  for (let i = 0; i < Math.max(3, length); i++) {
    out += MEMORY_SYMBOL_CHARS[Math.floor(Math.random() * MEMORY_SYMBOL_CHARS.length)];
  }
  return out;
}

export function getEnabledChallengeOrder(alarm: AlarmConfiguration): AlarmChallengeKey[] {
  const isQrAlarm = resolveAlarmDismissMethod(alarm) === 'qr';
  const enabled: AlarmChallengeKey[] = [];
  if (alarm.challengesEnabled) {
    if (alarm.enableMathChallenge) enabled.push('math');
    if (alarm.enableMemoryChallenge) enabled.push('memory');
    if (alarm.enableTypingChallenge) enabled.push('typing');
    if (alarm.enableShakeChallenge) enabled.push('shake');
    if (alarm.enableStepChallenge) enabled.push('step');
  }
  if (isQrAlarm) enabled.push('qr');
  if (!alarm.challengeOrder || alarm.challengeOrder.length === 0) return enabled;
  const ordered: AlarmChallengeKey[] = [];
  for (const key of alarm.challengeOrder) {
    if (enabled.includes(key) && !ordered.includes(key)) {
      ordered.push(key);
    }
  }
  for (const key of enabled) {
    if (!ordered.includes(key)) ordered.push(key);
  }
  return ordered;
}

export function parseCustomDateTriggerMs(customDate?: string, timeHHMM?: string): number | null {
  if (!customDate || !timeHHMM) return null;
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(customDate.trim());
  const tm = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeHHMM.trim());
  if (!dm || !tm) return null;
  const dt = new Date(
    Number(dm[1]),
    Number(dm[2]) - 1,
    Number(dm[3]),
    Number(tm[1]),
    Number(tm[2]),
    0,
    0
  );
  const ms = dt.getTime();
  return Number.isFinite(ms) ? ms : null;
}

export const DEFAULT_ALARM_PRO_SETTINGS = {
  defaultCategory: 'wake_up' as AlarmCategory,
  defaultSoundId: 'learvexa_bass_wake' as const,
  defaultVolumePercent: 100,
  defaultVibrationMode: 'strong' as const,
  defaultSnoozeMinutes: 5,
  defaultMaxSnoozeCount: 0,
  defaultDifficulty: 'Medium' as ChallengeDifficulty,
  defaultMemoryMode: 'numbers' as const,
  defaultStepTargetCount: 20,
  defaultShakeTargetCount: 20,
  defaultShakeSensitivity: 'medium' as const,
  defaultFlashlightEnabled: false,
  defaultGradualAfterSnooze: true,
};

const JS_DAY_TO_DOW: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface NextAlarmOccurrence {
  alarm: AlarmConfiguration;
  triggerDate: Date;
  isToday: boolean;
  countdownLabel: string;
}

export function getNextAlarmOccurrence(
  alarms: AlarmConfiguration[],
  now: Date = new Date()
): NextAlarmOccurrence | null {
  const enabled = alarms.filter((a) => a.enabled);
  if (enabled.length === 0) return null;

  let best: { alarm: AlarmConfiguration; triggerDate: Date } | null = null;

  for (const alarm of enabled) {
    const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((alarm.time || '').trim());
    if (!timeMatch) continue;
    const hh = Number(timeMatch[1]);
    const mm = Number(timeMatch[2]);

    if (alarm.customDate) {
      const customMs = parseCustomDateTriggerMs(alarm.customDate, alarm.time);
      if (customMs !== null && customMs > now.getTime()) {
        if (!best || customMs < best.triggerDate.getTime()) {
          best = { alarm, triggerDate: new Date(customMs) };
        }
      }
      continue;
    }

    for (let offsetDays = 0; offsetDays <= 7; offsetDays++) {
      const candidate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offsetDays,
        hh,
        mm,
        0,
        0
      );

      if (candidate.getTime() <= now.getTime()) {
        continue;
      }

      const candidateDow = JS_DAY_TO_DOW[candidate.getDay()];
      if (alarm.repeatDays.length === 0 || alarm.repeatDays.includes(candidateDow)) {
        if (!best || candidate.getTime() < best.triggerDate.getTime()) {
          best = { alarm, triggerDate: candidate };
        }
        break;
      }
    }
  }

  if (!best) return null;

  const diffMs = Math.max(0, best.triggerDate.getTime() - now.getTime());
  const totalMins = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hrs = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;

  let countdownLabel = 'in <1m';
  if (days > 0) {
    countdownLabel = `in ${days}d ${hrs}h`;
  } else if (hrs > 0) {
    countdownLabel = `in ${hrs}h ${mins}m`;
  } else if (mins > 0) {
    countdownLabel = `in ${mins}m`;
  }

  const isToday =
    best.triggerDate.getFullYear() === now.getFullYear() &&
    best.triggerDate.getMonth() === now.getMonth() &&
    best.triggerDate.getDate() === now.getDate();

  return {
    alarm: best.alarm,
    triggerDate: best.triggerDate,
    isToday,
    countdownLabel,
  };
}

export function formatRepeatSchedule(repeatDays: DayOfWeek[]): string {
  if (repeatDays.length === 0) return 'One-time';
  if (repeatDays.length === 7) return 'Daily';
  const weekdays: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  if (
    repeatDays.length === 5 &&
    weekdays.every((d) => repeatDays.includes(d))
  ) {
    return 'Mon–Fri';
  }
  const weekend: DayOfWeek[] = ['Sat', 'Sun'];
  if (
    repeatDays.length === 2 &&
    weekend.every((d) => repeatDays.includes(d))
  ) {
    return 'Weekends';
  }
  return repeatDays.join(', ');
}

export function generateSecureQrToken(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join('');
  return `LEARVEXA-QR-${hex}`;
}

export function maskQrTokenForDisplay(payload: string): string {
  const trimmed = payload.trim();
  if (!trimmed) return 'Not Linked';
  if (trimmed.length <= 8) return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}

export function verifyScannedQrPayload(
  scanned: string | null | undefined,
  expected: string | null | undefined
): boolean {
  const a = (scanned ?? '').trim();
  const b = (expected ?? '').trim();
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function resolveAlarmDismissMethod(alarm: AlarmConfiguration): 'normal' | 'qr' {
  if (!alarm.challengesEnabled) return 'normal';
  if (alarm.dismissMethod === 'qr') return 'qr';
  if (alarm.dismissMethod === 'normal') return 'normal';
  return alarm.enableQrChallenge ? 'qr' : 'normal';
}

export function hasAnyAlarmMission(alarm: AlarmConfiguration): boolean {
  const hasToggleMission =
    Boolean(alarm.challengesEnabled) &&
    Boolean(
      alarm.enableMathChallenge ||
        alarm.enableMemoryChallenge ||
        alarm.enableTypingChallenge ||
        alarm.enableShakeChallenge ||
        alarm.enableStepChallenge
    );
  return hasToggleMission || resolveAlarmDismissMethod(alarm) === 'qr';
}

export const TYPING_MISSION_PHRASES: Record<ChallengeDifficulty, string[]> = {
  Easy: [
    'I am awake now',
    'Rise and focus',
    'New day fresh start',
    'Ready to study',
  ],
  Medium: [
    'I am awake and ready to win today',
    'Discipline today builds freedom tomorrow',
    'One focused hour changes everything',
    'My goals matter more than extra sleep',
  ],
  Hard: [
    'I choose discipline over comfort and I am starting my day right now',
    'Success is built in the quiet morning hours before the world wakes up',
    'Every morning I show up focused calm and ready to conquer my exam',
  ],
};

export interface SleepCycleOption {
  cycles: number;
  hoursLabel: string;
  timeHHMM: string; // HH:mm
  displayTime: string;
  tag: string;
}

function toHHMM(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function toDisplayTime(d: Date): string {
  const h24 = d.getHours();
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const ampm = h24 < 12 ? 'AM' : 'PM';
  return `${h12}:${String(d.getMinutes()).padStart(2, '0')} ${ampm}`;
}

/**
 * Computes optimal 90-minute sleep cycle wake-up or bedtime suggestions (+15m fall-asleep buffer).
 */
export function computeSleepCycleOptions(
  mode: 'sleep_now' | 'wake_at',
  targetHHMM: string
): SleepCycleOption[] {
  const fallAsleepMs = 15 * 60_000;
  const cycleMs = 90 * 60_000;
  const cycleSpecs = [
    { cycles: 6, hoursLabel: '9h', tag: 'Full Rest' },
    { cycles: 5, hoursLabel: '7.5h', tag: 'Recommended' },
    { cycles: 4, hoursLabel: '6h', tag: 'Balanced' },
    { cycles: 3, hoursLabel: '4.5h', tag: 'Short' },
  ];

  if (mode === 'sleep_now') {
    const baseMs = Date.now() + fallAsleepMs;
    return cycleSpecs.map((spec) => {
      const dt = new Date(baseMs + spec.cycles * cycleMs);
      return {
        cycles: spec.cycles,
        hoursLabel: spec.hoursLabel,
        timeHHMM: toHHMM(dt),
        displayTime: toDisplayTime(dt),
        tag: spec.tag,
      };
    });
  }

  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((targetHHMM || '').trim());
  const hhRaw = timeMatch ? Number(timeMatch[1]) : 6;
  const mmRaw = timeMatch ? Number(timeMatch[2]) : 0;
  const wake = new Date();
  wake.setHours(hhRaw, mmRaw, 0, 0);
  if (wake.getTime() <= Date.now()) {
    wake.setDate(wake.getDate() + 1);
  }
  return cycleSpecs.map((spec) => {
    const dt = new Date(wake.getTime() - spec.cycles * cycleMs - fallAsleepMs);
    return {
      cycles: spec.cycles,
      hoursLabel: spec.hoursLabel,
      timeHHMM: toHHMM(dt),
      displayTime: toDisplayTime(dt),
      tag: spec.tag,
    };
  });
}
