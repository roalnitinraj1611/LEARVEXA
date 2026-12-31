import {
  ActiveFocusState,
  AppDatabaseState,
  DayOfWeek,
  FocusCompletionToneId,
  FocusModeType,
  ScheduledFocusRule,
} from './types';

const ACTIVE_FOCUS_STORAGE_KEY = 'vyroniq_active_focus_lock_v2';
const TRIGGERED_SCHEDULE_KEY = 'vyroniq_triggered_autolock_v1';

const DAY_MAP: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface DueAutoLockTrigger {
  triggerKey: string; // YYYY-MM-DD_ruleId
  ruleId: string;
  title: string;
  subjectId: string;
  studyTarget: string;
  mode: FocusModeType;
  plannedMinutes: number;
  remainingSeconds: number;
  endTimeHHMM: string;
  allowPdfInsideLock: boolean;
  autoFullscreen: boolean;
}

export function getTodayDateKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function computeWindowDurationMinutes(startHHMM: string, endHHMM: string): number {
  const s = parseTimeToMinutes(startHHMM);
  const e = parseTimeToMinutes(endHHMM);
  let diff = e - s;
  if (diff <= 0) diff += 24 * 60;
  return Math.max(5, Math.min(1440, diff));
}

export function loadActiveFocusState(nowMs = Date.now()): ActiveFocusState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_FOCUS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveFocusState;
    if (!parsed || !parsed.sessionId) return null;
    const { nextState, event } = reconcileFocusState(parsed, nowMs);
    // If session finished while closed, still return it with remainingSeconds = 0 so App finalizes & logs it
    if (event === 'session_completed') {
      return { ...nextState, remainingSeconds: 0, isRunning: false };
    }
    return nextState;
  } catch {
    return null;
  }
}

export function saveActiveFocusState(state: ActiveFocusState | null): void {
  try {
    if (!state) {
      localStorage.removeItem(ACTIVE_FOCUS_STORAGE_KEY);
    } else {
      localStorage.setItem(ACTIVE_FOCUS_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors
  }
}

interface StoredAutoLockMap {
  date?: string;
  keys?: string[];
  byDate?: Record<string, string[]>;
}

function readAutoLockMap(referenceTodayKey: string): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(TRIGGERED_SCHEDULE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredAutoLockMap;
    const map: Record<string, string[]> = {};
    if (parsed.byDate && typeof parsed.byDate === 'object') {
      for (const [k, v] of Object.entries(parsed.byDate)) {
        if (Array.isArray(v)) map[k] = v.filter((x) => typeof x === 'string');
      }
    } else if (parsed.date && Array.isArray(parsed.keys)) {
      map[parsed.date] = parsed.keys.filter((x) => typeof x === 'string');
    }
    // Prune entries older than ~3 days to keep localStorage tiny
    const cutoffKey = getTodayDateKey(
      new Date(`${referenceTodayKey}T12:00:00`).getTime() - 3 * 86_400_000
    );
    for (const k of Object.keys(map)) {
      if (k < cutoffKey) delete map[k];
    }
    return map;
  } catch {
    return {};
  }
}

export function loadTriggeredAutoLockKeys(dateKey = getTodayDateKey()): Set<string> {
  const map = readAutoLockMap(getTodayDateKey());
  return new Set(map[dateKey] || []);
}

export function markAutoLockKeyHandled(triggerKey: string, dateKey?: string): void {
  try {
    const todayKey = getTodayDateKey();
    const prefixMatch = triggerKey.match(/^(\d{4}-\d{2}-\d{2})_/);
    const resolvedDateKey = dateKey || (prefixMatch ? prefixMatch[1] : todayKey);
    const map = readAutoLockMap(todayKey);
    const existing = new Set(map[resolvedDateKey] || []);
    existing.add(triggerKey);
    map[resolvedDateKey] = Array.from(existing);
    localStorage.setItem(TRIGGERED_SCHEDULE_KEY, JSON.stringify({ byDate: map }));
  } catch {
    // Ignore storage errors
  }
}

export function createFocusSessionState(config: {
  subjectId: string;
  studyTarget: string;
  mode: FocusModeType;
  plannedMinutes: number;
  remainingSecondsOverride?: number;
  scheduledRuleId?: string;
  allowPdfInsideLock?: boolean;
  maxEmergencyBreaks?: number;
  nowMs?: number;
}): ActiveFocusState {
  const nowMs = config.nowMs ?? Date.now();
  const remSecs =
    typeof config.remainingSecondsOverride === 'number'
      ? Math.max(10, Math.round(config.remainingSecondsOverride))
      : Math.max(60, Math.round(config.plannedMinutes * 60));

  const maxBreaks =
    typeof config.maxEmergencyBreaks === 'number'
      ? Math.max(0, Math.min(10, Math.round(config.maxEmergencyBreaks)))
      : 2;

  return {
    sessionId: `afs_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    subjectId: config.subjectId,
    studyTarget: config.studyTarget,
    mode: config.mode,
    plannedMinutes: Math.max(1, Math.round(config.plannedMinutes)),
    remainingSeconds: remSecs,
    initialRemainingSeconds: remSecs,
    endsAtMs: nowMs + remSecs * 1000,
    isRunning: true,
    isPaused: false,
    startedAtIso: new Date(nowMs).toISOString(),
    interruptions: 0,
    tabSwitches: 0,
    scheduledRuleId: config.scheduledRuleId,
    allowPdfInsideLock: config.allowPdfInsideLock ?? true,
    emergencyBreakUsedCount: 0,
    maxEmergencyBreaks: maxBreaks,
    emergencyBreak: null,
    autoPausedAway: false,
    awayPausedAtMs: null,
    totalAwaySeconds: 0,
  };
}

export function startEmergencyBreakState(
  state: ActiveFocusState,
  durationMinutes: number,
  reason: string,
  nowMs = Date.now()
): ActiveFocusState {
  if (state.emergencyBreak?.active || state.emergencyBreakUsedCount >= state.maxEmergencyBreaks) {
    return state;
  }

  // Snapshot exact remaining study seconds before freezing study timer
  const currentStudyRemaining =
    state.isRunning && !state.isPaused && state.endsAtMs
      ? Math.max(1, Math.ceil((state.endsAtMs - nowMs) / 1000))
      : state.remainingSeconds;

  const breakSecs = Math.max(60, Math.min(15 * 60, Math.round(durationMinutes * 60)));

  return {
    ...state,
    remainingSeconds: currentStudyRemaining,
    endsAtMs: null, // Freeze study timer wall-clock deadline while on emergency break
    isPaused: true,
    interruptions: state.interruptions + 1,
    emergencyBreakUsedCount: state.emergencyBreakUsedCount + 1,
    autoPausedAway: false,
    awayPausedAtMs: null,
    emergencyBreak: {
      active: true,
      durationSeconds: breakSecs,
      remainingSeconds: breakSecs,
      endsAtMs: nowMs + breakSecs * 1000,
      reason: reason.trim() || 'Emergency Break',
      startedAtIso: new Date(nowMs).toISOString(),
    },
  };
}

export function resumeFromEmergencyBreakState(
  state: ActiveFocusState,
  nowMs = Date.now()
): ActiveFocusState {
  const studyRem = Math.max(1, state.remainingSeconds);
  return {
    ...state,
    isRunning: true,
    isPaused: false,
    endsAtMs: nowMs + studyRem * 1000,
    emergencyBreak: null,
    autoPausedAway: false,
    awayPausedAtMs: null,
  };
}

export function formatAwayDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

export function pauseForAppSwitchState(
  state: ActiveFocusState,
  nowMs = Date.now()
): ActiveFocusState {
  const isStrict = state.mode === 'Strict' || state.mode === 'DedicatedKiosk';
  if (
    !isStrict ||
    state.emergencyBreak?.active ||
    !state.isRunning ||
    state.isPaused ||
    state.autoPausedAway
  ) {
    return state;
  }

  const currentRemaining = state.endsAtMs
    ? Math.max(1, Math.ceil((state.endsAtMs - nowMs) / 1000))
    : Math.max(1, state.remainingSeconds);

  return {
    ...state,
    remainingSeconds: currentRemaining,
    endsAtMs: null,
    isPaused: true,
    autoPausedAway: true,
    awayPausedAtMs: nowMs,
    tabSwitches: state.tabSwitches + 1,
  };
}

export function resumeFromAppSwitchState(
  state: ActiveFocusState,
  nowMs = Date.now()
): { nextState: ActiveFocusState; awaySeconds: number } {
  if (!state.autoPausedAway || state.emergencyBreak?.active) {
    return { nextState: state, awaySeconds: 0 };
  }

  const awaySeconds =
    typeof state.awayPausedAtMs === 'number' && state.awayPausedAtMs > 0
      ? Math.max(0, Math.round((nowMs - state.awayPausedAtMs) / 1000))
      : 0;
  const studyRem = Math.max(1, state.remainingSeconds);
  const isTransientSystemFlash = awaySeconds < 2 && state.tabSwitches > 0;

  return {
    nextState: {
      ...state,
      isRunning: true,
      isPaused: false,
      autoPausedAway: false,
      awayPausedAtMs: null,
      endsAtMs: nowMs + studyRem * 1000,
      tabSwitches: isTransientSystemFlash ? state.tabSwitches - 1 : state.tabSwitches,
      totalAwaySeconds: (state.totalAwaySeconds || 0) + awaySeconds,
    },
    awaySeconds,
  };
}

export function togglePauseFocusState(
  state: ActiveFocusState,
  nowMs = Date.now()
): ActiveFocusState {
  if (state.emergencyBreak?.active || state.autoPausedAway) return state;
  if (!state.isPaused) {
    const rem = state.endsAtMs
      ? Math.max(1, Math.ceil((state.endsAtMs - nowMs) / 1000))
      : state.remainingSeconds;
    return {
      ...state,
      isPaused: true,
      remainingSeconds: rem,
      endsAtMs: null,
    };
  }
  return {
    ...state,
    isPaused: false,
    endsAtMs: nowMs + Math.max(1, state.remainingSeconds) * 1000,
  };
}

export function reconcileFocusState(
  state: ActiveFocusState,
  nowMs = Date.now()
): {
  nextState: ActiveFocusState;
  event: 'none' | 'break_ended_resumed' | 'session_completed';
} {
  // 1. If Emergency Break is active, tick it against wall clock & auto-resume when 0
  if (state.emergencyBreak && state.emergencyBreak.active) {
    const breakRem = Math.ceil((state.emergencyBreak.endsAtMs - nowMs) / 1000);
    if (breakRem <= 0) {
      return {
        nextState: resumeFromEmergencyBreakState(state, nowMs),
        event: 'break_ended_resumed',
      };
    }
    return {
      nextState: {
        ...state,
        emergencyBreak: {
          ...state.emergencyBreak,
          remainingSeconds: breakRem,
        },
      },
      event: 'none',
    };
  }

  // 2. If paused in Normal mode, keep frozen
  if (!state.isRunning || state.isPaused || state.endsAtMs === null) {
    return { nextState: state, event: 'none' };
  }

  // 3. Recompute remaining study seconds from wall-clock deadline
  const studyRem = Math.ceil((state.endsAtMs - nowMs) / 1000);
  if (studyRem <= 0) {
    return {
      nextState: {
        ...state,
        remainingSeconds: 0,
        isRunning: false,
      },
      event: 'session_completed',
    };
  }

  return {
    nextState: {
      ...state,
      remainingSeconds: studyRem,
    },
    event: 'none',
  };
}

export function evaluateDueScheduledAutoLock(
  db: AppDatabaseState,
  nowMs = Date.now()
): DueAutoLockTrigger | null {
  const now = new Date(nowMs);
  const todayKey = getTodayDateKey(nowMs);
  const todayDay = DAY_MAP[now.getDay()];
  const handled = loadTriggeredAutoLockKeys(todayKey);

  const currentSecOfDay =
    now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  const candidates: ScheduledFocusRule[] = [
    ...(db.focusSchedules || []),
    ...(db.preferences.focusAutoLockTimetable !== false
      ? db.timetable
          .filter((t) => t.autoFocusLock && t.status === 'pending')
          .map((t): ScheduledFocusRule => ({
            id: `tt_${t.id}`,
            title: t.title || 'Timetable Focus Lock',
            subjectId: t.subjectId,
            studyTarget: t.studyTarget || t.title || 'Scheduled Timetable Study',
            startTime: t.startTime,
            endTime: t.endTime,
            days: t.dayOfWeek === 'Daily' ? [] : [t.dayOfWeek],
            mode: 'Strict',
            enabled: true,
            autoFullscreen: true,
            allowPdfInsideLock: true,
            createdAt: new Date(nowMs).toISOString(),
          }))
      : []),
  ];

  const yesterdayDate = new Date(nowMs - 86_400_000);
  const yesterdayKey = getTodayDateKey(nowMs - 86_400_000);
  const yesterdayDay = DAY_MAP[yesterdayDate.getDay()];

  for (const rule of candidates) {
    if (!rule.enabled) continue;

    const startMin = parseTimeToMinutes(rule.startTime);
    const endMin = parseTimeToMinutes(rule.endTime);
    if (startMin === endMin) continue;
    const startSec = startMin * 60;
    const endSec = endMin * 60;

    const isOvernight = endSec <= startSec;
    let triggerDateKey = todayKey;
    let inWindow = false;

    if (isOvernight) {
      if (currentSecOfDay >= startSec) {
        // Late-night half belongs to today's schedule date/day
        const matchesToday = rule.oneTimeDate
          ? rule.oneTimeDate === todayKey
          : rule.days.length === 0 || rule.days.includes(todayDay);
        inWindow = matchesToday;
        triggerDateKey = todayKey;
      } else if (currentSecOfDay < endSec) {
        // Post-midnight half belongs to yesterday's schedule date/day
        const matchesYesterday = rule.oneTimeDate
          ? rule.oneTimeDate === yesterdayKey
          : rule.days.length === 0 || rule.days.includes(yesterdayDay);
        inWindow = matchesYesterday;
        triggerDateKey = yesterdayKey;
      }
    } else {
      const matchesToday = rule.oneTimeDate
        ? rule.oneTimeDate === todayKey
        : rule.days.length === 0 || rule.days.includes(todayDay);
      inWindow = matchesToday && currentSecOfDay >= startSec && currentSecOfDay < endSec;
      triggerDateKey = todayKey;
    }

    if (!inWindow) continue;

    const triggerKey = `${triggerDateKey}_${rule.id}`;
    const handledForTriggerDate =
      triggerDateKey === todayKey ? handled : loadTriggeredAutoLockKeys(triggerDateKey);
    if (handledForTriggerDate.has(triggerKey)) continue;

    let remainingSecs = isOvernight
      ? currentSecOfDay >= startSec
        ? 86400 - currentSecOfDay + endSec
        : endSec - currentSecOfDay
      : endSec - currentSecOfDay;

    remainingSecs = Math.max(15, remainingSecs);
    const totalPlanned = computeWindowDurationMinutes(rule.startTime, rule.endTime);

    return {
      triggerKey,
      ruleId: rule.id,
      title: rule.title,
      subjectId: rule.subjectId,
      studyTarget: rule.studyTarget || rule.title,
      mode: rule.mode === 'Normal' ? 'Strict' : rule.mode,
      plannedMinutes: totalPlanned,
      remainingSeconds: remainingSecs,
      endTimeHHMM: rule.endTime,
      allowPdfInsideLock: rule.allowPdfInsideLock,
      autoFullscreen: rule.autoFullscreen,
    };
  }

  return null;
}

export function getNextArmedAutoLock(
  db: AppDatabaseState,
  nowMs = Date.now()
): { rule: ScheduledFocusRule; startsInMinutes: number } | null {
  const now = new Date(nowMs);
  const todayDay = DAY_MAP[now.getDay()];
  const todayKey = getTodayDateKey(nowMs);
  const handled = loadTriggeredAutoLockKeys(todayKey);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const rules: ScheduledFocusRule[] = [
    ...(db.focusSchedules || []),
    ...(db.preferences.focusAutoLockTimetable !== false
      ? db.timetable
          .filter((t) => t.autoFocusLock && t.status === 'pending')
          .map((t): ScheduledFocusRule => ({
            id: `tt_${t.id}`,
            title: t.title || 'Timetable Focus Lock',
            subjectId: t.subjectId,
            studyTarget: t.studyTarget || t.title,
            startTime: t.startTime,
            endTime: t.endTime,
            days: t.dayOfWeek === 'Daily' ? [] : [t.dayOfWeek],
            mode: 'Strict',
            enabled: true,
            autoFullscreen: true,
            allowPdfInsideLock: true,
            createdAt: new Date(nowMs).toISOString(),
          }))
      : []),
  ];

  let best: { rule: ScheduledFocusRule; startsInMinutes: number } | null = null;
  for (const r of rules) {
    if (!r.enabled) continue;
    if (r.oneTimeDate && r.oneTimeDate !== todayKey) continue;
    if (!r.oneTimeDate && r.days.length > 0 && !r.days.includes(todayDay)) continue;
    if (handled.has(`${todayKey}_${r.id}`)) continue;
    const startMin = parseTimeToMinutes(r.startTime);
    const endMin = parseTimeToMinutes(r.endTime);
    if (startMin === endMin) continue;
    if (startMin > nowMins) {
      const diff = startMin - nowMins;
      if (!best || diff < best.startsInMinutes) {
        best = { rule: r, startsInMinutes: diff };
      }
    }
  }
  return best;
}

export function playFocusTransitionChime(type: 'lock' | 'resume' | 'complete'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const freqs =
      type === 'lock'
        ? [392, 523.25]
        : type === 'resume'
        ? [440, 587.33, 880]
        : [523.25, 659.25, 783.99];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.45);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // Ignore autoplay blocks
  }
}

export function formatEndClockFromRemaining(remainingSeconds: number, nowMs = Date.now()): string {
  const end = new Date(nowMs + Math.max(0, remainingSeconds) * 1000);
  return end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

class FocusCompletionRingEngine {
  private ctx: AudioContext | null = null;
  private loopTimer: number | null = null;
  private stopTimer: number | null = null;
  private activeNodes: AudioNode[] = [];
  private playing = false;

  private ensureContext(): AudioContext | null {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Call inside a user click (e.g. Start Focus Lock) so audio can ring later without blocking. */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore autoplay errors
    }
  }

  private playBellCycle(
    toneId: FocusCompletionToneId = 'classic_chime',
    allowWhenStopped = false
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      const gen = this.generation;
      ctx
        .resume()
        .then(() => {
          if (!allowWhenStopped && (!this.playing || this.generation !== gen)) return;
          if (allowWhenStopped && this.generation !== gen) return;
          this.scheduleBellStrikes(ctx, toneId);
        })
        .catch(() => {});
      return;
    }
    this.scheduleBellStrikes(ctx, toneId);
  }

  private generation = 0;

  private scheduleBellStrikes(
    ctx: AudioContext,
    toneId: FocusCompletionToneId = 'classic_chime'
  ): void {
    try {
      const now = ctx.currentTime;

      const strike = (
        freq: number,
        startOffset: number,
        duration: number,
        type: OscillatorType,
        level: number,
        overtoneRatio?: number,
        overtoneLevel = 0.06
      ) => {
        const startAt = now + startOffset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, startAt);

        gain.gain.setValueAtTime(0.001, startAt);
        gain.gain.exponentialRampToValueAtTime(level, startAt + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + duration + 0.05);
        this.activeNodes.push(osc, gain);

        if (overtoneRatio) {
          const overtone = ctx.createOscillator();
          const overtoneGain = ctx.createGain();
          overtone.type = 'sine';
          overtone.frequency.setValueAtTime(freq * overtoneRatio, startAt);
          overtoneGain.gain.setValueAtTime(0.001, startAt);
          overtoneGain.gain.exponentialRampToValueAtTime(overtoneLevel, startAt + 0.02);
          overtoneGain.gain.exponentialRampToValueAtTime(0.001, startAt + duration * 0.72);
          overtone.connect(overtoneGain);
          overtoneGain.connect(ctx.destination);
          overtone.start(startAt);
          overtone.stop(startAt + duration * 0.76);
          this.activeNodes.push(overtone, overtoneGain);
        }
        if (this.activeNodes.length > 64) {
          const stale = this.activeNodes.splice(0, this.activeNodes.length - 32);
          stale.forEach((n) => {
            try {
              n.disconnect();
            } catch {
              // Ignore
            }
          });
        }
      };

      if (toneId === 'vip_royal_bell') {
        strike(587.33, 0, 1.45, 'triangle', 0.28, 2.0, 0.11);
        strike(880, 0.26, 1.35, 'sine', 0.22, 1.5, 0.08);
        strike(1174.66, 0.52, 1.3, 'sine', 0.18, 2.0, 0.06);
      } else if (toneId === 'vip_crystal_bowl') {
        strike(432, 0, 2.0, 'sine', 0.26, 2.0, 0.09);
        strike(648, 0.18, 1.75, 'sine', 0.14, 3.0, 0.04);
        strike(864, 0.42, 1.55, 'triangle', 0.1, undefined, 0);
      } else if (toneId === 'vip_zen_gong') {
        strike(196, 0, 2.1, 'sine', 0.34, 1.41, 0.14);
        strike(294, 0.04, 1.85, 'triangle', 0.2, 2.0, 0.08);
        strike(392, 0.12, 1.6, 'sine', 0.12, undefined, 0);
      } else {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          strike(freq, idx * 0.16, 0.85, 'triangle', 0.24, 2.0, 0.06);
        });
      }
    } catch {
      // Ignore playback errors
    }
  }

  private triggerVibration(): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([300, 140, 300, 140, 450]);
      }
    } catch {
      // Ignore unsupported vibration API
    }
  }

  public preview(
    withVibration = false,
    toneId: FocusCompletionToneId = 'classic_chime'
  ): void {
    this.playBellCycle(toneId, true);
    if (withVibration) this.triggerVibration();
  }

  public start(options?: {
    withSound?: boolean;
    withVibration?: boolean;
    toneId?: FocusCompletionToneId;
    maxDurationMs?: number;
    onAutoStop?: () => void;
  }): void {
    this.stop();
    const withSound = options?.withSound !== false;
    const withVibration = options?.withVibration !== false;
    if (!withSound && !withVibration) return;

    const toneId: FocusCompletionToneId = options?.toneId ?? 'classic_chime';
    this.playing = true;
    const runPulse = () => {
      if (!this.playing) return;
      if (withSound) this.playBellCycle(toneId);
      if (withVibration) this.triggerVibration();
    };

    runPulse();
    this.loopTimer = window.setInterval(runPulse, 2600);

    const maxDurationMs = options?.maxDurationMs ?? 45000;
    this.stopTimer = window.setTimeout(() => {
      this.stop();
      options?.onAutoStop?.();
    }, maxDurationMs);
  }

  public stop(): void {
    this.playing = false;
    this.generation += 1;
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    this.activeNodes.forEach((n) => {
      try {
        if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
          (n as OscillatorNode).stop();
        }
      } catch {
        // Ignore already-stopped nodes
      }
      try {
        n.disconnect();
      } catch {
        // Ignore
      }
    });
    this.activeNodes = [];
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(0);
      }
    } catch {
      // Ignore unsupported vibration API
    }
  }

  public isPlaying(): boolean {
    return this.playing;
  }
}

export const focusCompletionRingEngine = new FocusCompletionRingEngine();

