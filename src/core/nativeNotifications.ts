import { ActiveFocusState, AlarmConfiguration, DayOfWeek } from './types';
import { getRingtoneInfo } from './alarmAudioEngine';
import { parseCustomDateTriggerMs } from './alarmUtils';

export type NativeChannelId =
  | 'learvexa_alarms_v1'
  | 'learvexa_focus_v1'
  | 'learvexa_focus_v2'
  | 'learvexa_focus_v3'
  | 'learvexa_ongoing_v1'
  | 'learvexa_general_v1';

interface LocalNotificationSchedule {
  at?: Date;
  on?: {
    year?: number;
    month?: number;
    day?: number;
    weekday?: number;
    hour?: number;
    minute?: number;
    second?: number;
  };
  repeats?: boolean;
  allowWhileIdle?: boolean;
}

interface LocalNotificationDescriptor {
  id: number;
  title: string;
  body: string;
  largeBody?: string;
  channelId?: string;
  sound?: string;
  autoCancel?: boolean;
  ongoing?: boolean;
  extra?: Record<string, string | number | boolean>;
  schedule?: LocalNotificationSchedule;
}

interface LocalNotificationsPlugin {
  createChannel: (options: {
    id: string;
    name: string;
    description?: string;
    importance: 1 | 2 | 3 | 4 | 5;
    visibility?: -1 | 0 | 1;
    sound?: string;
    vibration?: boolean;
    lights?: boolean;
    lightColor?: string;
  }) => Promise<void>;
  checkPermissions: () => Promise<{ display: 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied' }>;
  requestPermissions: () => Promise<{ display: 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied' }>;
  checkExactNotificationSetting?: () => Promise<{ exact_alarm: 'granted' | 'denied' | 'prompt' }>;
  changeExactNotificationSetting?: () => Promise<{ exact_alarm: 'granted' | 'denied' | 'prompt' }>;
  schedule: (options: { notifications: LocalNotificationDescriptor[] }) => Promise<unknown>;
  cancel: (options: { notifications: { id: number }[] }) => Promise<void>;
  addListener?: (
    eventName: 'localNotificationActionPerformed' | 'localNotificationReceived',
    listener: (event: {
      notification?: {
        id?: number;
        title?: string;
        body?: string;
        extra?: Record<string, unknown>;
      };
    }) => void
  ) => Promise<{ remove: () => Promise<void> }>;
}

interface NativeAlarmPayload {
  id: string;
  label: string;
  notes?: string;
  time: string;
  repeatDays: DayOfWeek[];
  challengesEnabled: boolean;
  snoozeEnabled?: boolean;
  snoozeMinutes: number;
  maxSnoozeCount?: number;
  snoozeCount?: number;
  soundId?: string;
  soundName?: string;
  customRingtoneId?: string;
  customRingtonePath?: string;
  customRingtoneName?: string;
  alertMode?: string;
  vibration?: boolean;
  vibrationMode?: string;
  volumePercent?: number;
  highVolumeBoost?: boolean;
  gradualVolume?: boolean;
  gradualAfterSnooze?: boolean;
  triggerAtMs?: number;
  isSnooze?: boolean;
}

export interface NativeAlarmEvent {
  type: 'dismissed' | 'snoozed' | 'snooze_cancelled';
  alarmId: string;
  label: string;
  time?: string;
  snoozeMinutes?: number;
  wakeAtMs?: number;
  timestampMs: number;
}

export interface AndroidAlarmReliabilityStatus {
  notificationsEnabled: boolean;
  fullScreenIntentAllowed: boolean;
  ignoringBatteryOptimizations: boolean;
  canDrawOverlays: boolean;
  canScheduleExactAlarms: boolean;
  alarmStreamVolume?: number;
  alarmStreamMaxVolume?: number;
  hasPendingMission?: boolean;
}

export interface NativePendingMission {
  alarmId: string;
  label: string;
  time?: string;
  dismissedAtMs: number;
}

export interface NativeAlarmDiagnosticEntry {
  ts: number;
  tag: string;
  detail: string;
}

interface LearvexaAlarmPlugin {
  syncAlarms: (options: { alarms: NativeAlarmPayload[] }) => Promise<{ scheduled: number }>;
  scheduleTestAlarm: (options?: { seconds?: number; label?: string }) => Promise<{ scheduled: boolean; triggerAtMs?: number }>;
  stopActiveAlarm: () => Promise<{ stopped: boolean }>;
  drainPendingEvents?: () => Promise<{ events?: NativeAlarmEvent[] }>;
  cancelSnooze?: (options: { alarmId: string }) => Promise<{ cancelled: boolean }>;
  getPendingMission?: () => Promise<{ mission?: NativePendingMission | null }>;
  clearPendingMission?: () => Promise<{ cleared: boolean }>;
  getDiagnostics?: () => Promise<{ logs?: NativeAlarmDiagnosticEntry[] }>;
  clearDiagnostics?: () => Promise<{ cleared: boolean }>;
  canUseFullScreenIntent?: () => Promise<{ allowed: boolean }>;
  openFullScreenIntentSettings?: () => Promise<{ opened: boolean }>;
  requestBatteryOptimizationExemption?: () => Promise<{ opened: boolean; alreadyIgnoring?: boolean }>;
  openOverlaySettings?: () => Promise<{ opened: boolean; granted?: boolean }>;
  getReliabilityStatus?: () => Promise<Partial<AndroidAlarmReliabilityStatus>>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    LocalNotifications?: LocalNotificationsPlugin;
    LearvexaAlarm?: LearvexaAlarmPlugin;
  };
}

const ALARM_IDS_STORAGE_KEY = 'learvexa_native_alarm_ids_v1';
const FOCUS_COMPLETE_NOTIF_ID = 900101;
const FOCUS_BREAK_END_NOTIF_ID = 900102;
const FOCUS_ONGOING_NOTIF_ID = 900103;

// Capacitor Weekday enum: Sunday = 1 ... Saturday = 7
const DAY_TO_CAPACITOR_WEEKDAY: Record<DayOfWeek, number> = {
  Sun: 1,
  Mon: 2,
  Tue: 3,
  Wed: 4,
  Thu: 5,
  Fri: 6,
  Sat: 7,
};

let initialized = false;
let channelsReady = false;
let actionListenerAttached = false;

export function isNativeCapacitor(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as { Capacitor?: CapacitorGlobal }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

function getLocalNotifications(): LocalNotificationsPlugin | null {
  if (!isNativeCapacitor()) return null;
  const cap = (window as { Capacitor?: CapacitorGlobal }).Capacitor;
  return cap?.Plugins?.LocalNotifications ?? null;
}

function getNativeAlarmPlugin(): LearvexaAlarmPlugin | null {
  if (!isNativeCapacitor()) return null;
  const cap = (window as { Capacitor?: CapacitorGlobal }).Capacitor;
  return cap?.Plugins?.LearvexaAlarm ?? null;
}

export function hasNativeLockScreenAlarmEngine(): boolean {
  return Boolean(getNativeAlarmPlugin());
}

/** Prefer native-created DND-bypassing USAGE_ALARM channel on Android so Strict/Kiosk DND never silences Focus completion alerts */
export function getFocusAlertChannelId(): NativeChannelId {
  return hasNativeLockScreenAlarmEngine() ? 'learvexa_focus_v3' : 'learvexa_focus_v2';
}

/** Deterministic positive 32-bit signed integer ID (safe for Android AlarmManager) */
function hashToNotifId(key: string, min = 1000, max = 800000000): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  return min + (unsigned % (max - min));
}

function readStoredIds(): number[] {
  try {
    const raw = localStorage.getItem(ALARM_IDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
      : [];
  } catch {
    return [];
  }
}

function writeStoredIds(ids: number[]): void {
  try {
    localStorage.setItem(ALARM_IDS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

async function ensureChannels(plugin: LocalNotificationsPlugin): Promise<void> {
  if (channelsReady) return;
  try {
    await plugin.createChannel({
      id: 'learvexa_alarms_v1',
      name: 'Smart Alarms',
      description: 'Exact wake-up alarms that alert even when the screen is off',
      importance: 5,
      visibility: 1,
      sound: 'default',
      vibration: true,
      lights: true,
      lightColor: '#00D68F',
    });
    await plugin.createChannel({
      id: 'learvexa_focus_v1',
      name: 'Focus Lock Timer',
      description: 'Exact alerts when a Focus Lock session or break finishes',
      importance: 5,
      visibility: 1,
      sound: 'default',
      vibration: true,
      lights: true,
      lightColor: '#00D68F',
    });
    if (!hasNativeLockScreenAlarmEngine()) {
      await plugin.createChannel({
        id: 'learvexa_focus_v2',
        name: 'Focus Lock Completion Alerts',
        description: 'Audible exact alerts when a Focus Lock session or break completes, even under DND or screen-off',
        importance: 5,
        visibility: 1,
        sound: 'default',
        vibration: true,
        lights: true,
        lightColor: '#00D68F',
      });
    }
    await plugin.createChannel({
      id: 'learvexa_ongoing_v1',
      name: 'Live Focus Timer',
      description: 'Silent ongoing countdown notification while Focus Lock is running',
      importance: 2,
      visibility: 1,
      vibration: false,
    });
    await plugin.createChannel({
      id: 'learvexa_general_v1',
      name: 'Study Reminders',
      description: 'Timetable, exam, hydration, and study notifications',
      importance: 4,
      visibility: 1,
      sound: 'default',
      vibration: true,
    });
    channelsReady = true;
  } catch {
    // Ignore channel errors on older runtimes
  }
}

export async function checkNativeNotificationPermission(): Promise<
  'granted' | 'denied' | 'default' | 'unsupported'
> {
  const plugin = getLocalNotifications();
  if (!plugin) return 'unsupported';
  try {
    const res = await plugin.checkPermissions();
    if (res.display === 'granted') return 'granted';
    if (res.display === 'denied') return 'denied';
    return 'default';
  } catch {
    return 'unsupported';
  }
}

export async function requestNativeNotificationPermission(): Promise<
  'granted' | 'denied' | 'default' | 'unsupported'
> {
  const plugin = getLocalNotifications();
  if (!plugin) return 'unsupported';
  try {
    await ensureChannels(plugin);
    const res = await plugin.requestPermissions();
    if (res.display === 'granted') {
      // Prompt Android 12+ exact alarm setting only if currently denied
      try {
        const exact = await plugin.checkExactNotificationSetting?.();
        if (exact && exact.exact_alarm !== 'granted') {
          await plugin.changeExactNotificationSetting?.();
        }
      } catch {
        // Not fatal — USE_EXACT_ALARM / default permission may already cover it
      }
      return 'granted';
    }
    if (res.display === 'denied') return 'denied';
    return 'default';
  } catch {
    return 'denied';
  }
}

export async function initNativeNotifications(
  onNotificationTap?: (payload: { kind: string; alarmId?: string }) => void
): Promise<boolean> {
  const plugin = getLocalNotifications();
  if (!plugin) return false;

  await ensureChannels(plugin);

  if (!initialized) {
    initialized = true;
    try {
      const current = await plugin.checkPermissions();
      if (current.display === 'prompt' || current.display === 'prompt-with-rationale') {
        await plugin.requestPermissions();
      }
    } catch {
      // Ignore permission prompt failures
    }
  }

  if (!actionListenerAttached && plugin.addListener && onNotificationTap) {
    actionListenerAttached = true;
    try {
      await plugin.addListener('localNotificationActionPerformed', (event) => {
        const extra = event?.notification?.extra;
        if (extra && typeof extra.kind === 'string') {
          onNotificationTap({
            kind: extra.kind,
            alarmId: typeof extra.alarmId === 'string' ? extra.alarmId : undefined,
          });
        }
      });
    } catch {
      actionListenerAttached = false;
    }
  }

  return true;
}

export async function sendImmediateNativeNotification(
  title: string,
  body: string,
  channelId: NativeChannelId = 'learvexa_general_v1',
  tagKey?: string,
  extra?: Record<string, string | number | boolean>
): Promise<boolean> {
  const plugin = getLocalNotifications();
  if (!plugin) return false;

  try {
    await ensureChannels(plugin);
    const perm = await plugin.checkPermissions();
    if (perm.display !== 'granted') return false;

    const id = hashToNotifId(
      tagKey || `imm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      800001000,
      899999999
    );

    await plugin.schedule({
      notifications: [
        {
          id,
          title,
          body,
          largeBody: body,
          channelId,
          sound: 'default',
          autoCancel: true,
          extra,
          schedule: {
            at: new Date(Date.now() + 250),
            allowWhileIdle: true,
          },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

export async function syncNativeAlarmSchedules(
  alarms: AlarmConfiguration[],
  snoozedAlarms: Array<{ alarmId: string; alarmLabel?: string; wakeAtMs: number; snoozeMinutes?: number }>,
  notificationsEnabled: boolean,
  activeNapEndsAtMs: number | null = null,
  snoozeUsedByAlarmId: Record<string, number> = {},
  wakeUpCheckPending: { alarm: AlarmConfiguration; expiresAtMs: number } | null = null
): Promise<void> {
  const nativeAlarm = getNativeAlarmPlugin();
  const plugin = getLocalNotifications();

  // Preferred path: True Android AlarmManager.setAlarmClock + Full-Screen Lock-Screen Activity
  if (nativeAlarm) {
    try {
      // Clear any legacy LocalNotifications alarm IDs so the phone never rings twice
      if (plugin) {
        const oldIds = readStoredIds();
        if (oldIds.length > 0) {
          await plugin.cancel({ notifications: oldIds.map((id) => ({ id })) });
          writeStoredIds([]);
        }
      }

      const payload: NativeAlarmPayload[] = [];
      if (notificationsEnabled) {
        const nowScheduleMs = Date.now();
        for (const alarm of alarms) {
          if (!alarm.enabled) continue;
          if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test((alarm.time || '').trim())) continue;
          let customTriggerAtMs: number | undefined;
          if (alarm.customDate) {
            const parsedMs = parseCustomDateTriggerMs(alarm.customDate, alarm.time);
            if (parsedMs === null || parsedMs <= nowScheduleMs + 500) continue;
            customTriggerAtMs = parsedMs;
          }
          const toneInfo = getRingtoneInfo(alarm.soundId, alarm.customRingtoneName);
          payload.push({
            id: alarm.id,
            label: alarm.label || 'Smart Alarm',
            notes: (alarm.notes || '').trim(),
            time: alarm.time,
            repeatDays: alarm.customDate
              ? []
              : Array.isArray(alarm.repeatDays)
              ? alarm.repeatDays
              : [],
            challengesEnabled: Boolean(alarm.challengesEnabled),
            snoozeEnabled: alarm.snoozeEnabled !== false,
            snoozeMinutes: Math.max(1, Number(alarm.snoozeMinutes) || 5),
            maxSnoozeCount: Math.max(0, Number(alarm.maxSnoozeCount) || 0),
            snoozeCount: Math.max(0, Number(snoozeUsedByAlarmId[alarm.id]) || 0),
            soundId: alarm.soundId,
            soundName: toneInfo.name,
            customRingtoneId:
              alarm.soundId === 'custom_audio' ? alarm.customRingtoneId || '' : '',
            customRingtonePath:
              alarm.soundId === 'custom_audio' ? alarm.customRingtoneNativePath || '' : '',
            customRingtoneName:
              alarm.soundId === 'custom_audio' ? alarm.customRingtoneName || '' : '',
            alertMode: alarm.alertMode || 'sound_vibration',
            vibration: alarm.vibration !== false,
            vibrationMode: alarm.vibrationMode || 'strong',
            volumePercent: alarm.volumePercent ?? 90,
            highVolumeBoost: alarm.highVolumeBoost ?? true,
            gradualVolume: alarm.gradualVolume ?? false,
            gradualAfterSnooze: alarm.gradualAfterSnooze !== false,
            ...(customTriggerAtMs ? { triggerAtMs: customTriggerAtMs } : {}),
          });
        }
        const nowMs = Date.now();
        for (const snooze of snoozedAlarms) {
          if (snooze.wakeAtMs <= nowMs + 500) continue;
          const matched = alarms.find((a) => a.id === snooze.alarmId);
          if (matched && !matched.enabled) continue;
          const wakeDate = new Date(snooze.wakeAtMs);
          const wakeHHMM = `${String(wakeDate.getHours()).padStart(2, '0')}:${String(
            wakeDate.getMinutes()
          ).padStart(2, '0')}`;
          const toneId = matched?.soundId || 'learvexa_bass_wake';
          const toneInfo = getRingtoneInfo(toneId, matched?.customRingtoneName);
          const usedCount = Math.max(0, Number(snoozeUsedByAlarmId[snooze.alarmId]) || 0);
          payload.push({
            id: `snooze_${snooze.alarmId}`,
            label: matched?.label || snooze.alarmLabel || 'Snoozed Alarm',
            notes: (matched?.notes || '').trim(),
            time: wakeHHMM,
            repeatDays: [],
            challengesEnabled: Boolean(matched?.challengesEnabled),
            snoozeEnabled: matched ? matched.snoozeEnabled !== false : true,
            snoozeMinutes: Math.max(1, Number(snooze.snoozeMinutes ?? matched?.snoozeMinutes) || 5),
            maxSnoozeCount: Math.max(0, Number(matched?.maxSnoozeCount) || 0),
            snoozeCount: usedCount,
            soundId: toneId,
            soundName: toneInfo.name,
            customRingtoneId:
              toneId === 'custom_audio' ? matched?.customRingtoneId || '' : '',
            customRingtonePath:
              toneId === 'custom_audio' ? matched?.customRingtoneNativePath || '' : '',
            customRingtoneName:
              toneId === 'custom_audio' ? matched?.customRingtoneName || '' : '',
            alertMode: matched?.alertMode || 'sound_vibration',
            vibration: matched ? matched.vibration !== false : true,
            vibrationMode: matched?.vibrationMode || 'strong',
            volumePercent: matched?.volumePercent ?? 90,
            highVolumeBoost: matched?.highVolumeBoost ?? true,
            gradualVolume: matched?.gradualVolume ?? false,
            gradualAfterSnooze: matched ? matched.gradualAfterSnooze !== false : true,
            triggerAtMs: snooze.wakeAtMs,
            isSnooze: true,
          });
        }
        if (activeNapEndsAtMs && activeNapEndsAtMs > nowMs + 500) {
          const napDate = new Date(activeNapEndsAtMs);
          const napHHMM = `${String(napDate.getHours()).padStart(2, '0')}:${String(
            napDate.getMinutes()
          ).padStart(2, '0')}`;
          payload.push({
            id: 'nap_timer',
            label: 'Power Nap Done',
            time: napHHMM,
            repeatDays: [],
            challengesEnabled: false,
            snoozeEnabled: false,
            snoozeMinutes: 5,
            maxSnoozeCount: 0,
            snoozeCount: 0,
            soundId: 'dawn_birdsong_chime',
            soundName: getRingtoneInfo('dawn_birdsong_chime').name,
            alertMode: 'sound_vibration',
            vibration: true,
            vibrationMode: 'pulse',
            volumePercent: 90,
            highVolumeBoost: true,
            gradualVolume: true,
            gradualAfterSnooze: false,
            triggerAtMs: activeNapEndsAtMs,
            isSnooze: false,
          });
        }
        if (wakeUpCheckPending && wakeUpCheckPending.expiresAtMs > nowMs + 500) {
          const checkAlarm = wakeUpCheckPending.alarm;
          const checkDate = new Date(wakeUpCheckPending.expiresAtMs);
          const checkHHMM = `${String(checkDate.getHours()).padStart(2, '0')}:${String(
            checkDate.getMinutes()
          ).padStart(2, '0')}`;
          const toneId = checkAlarm.soundId || 'learvexa_bass_wake';
          const toneInfo = getRingtoneInfo(toneId, checkAlarm.customRingtoneName);
          payload.push({
            id: `wakeup_check_${checkAlarm.id}`,
            label: `Wake-Up Check · ${checkAlarm.label || 'Alarm'}`,
            notes: 'Confirm you are still awake to stop this check.',
            time: checkHHMM,
            repeatDays: [],
            challengesEnabled: Boolean(checkAlarm.challengesEnabled),
            snoozeEnabled: false,
            snoozeMinutes: 5,
            maxSnoozeCount: 0,
            snoozeCount: 0,
            soundId: toneId,
            soundName: toneInfo.name,
            customRingtoneId:
              toneId === 'custom_audio' ? checkAlarm.customRingtoneId || '' : '',
            customRingtonePath:
              toneId === 'custom_audio' ? checkAlarm.customRingtoneNativePath || '' : '',
            customRingtoneName:
              toneId === 'custom_audio' ? checkAlarm.customRingtoneName || '' : '',
            alertMode: checkAlarm.alertMode || 'sound_vibration',
            vibration: checkAlarm.vibration !== false,
            vibrationMode: checkAlarm.vibrationMode || 'strong',
            volumePercent: checkAlarm.volumePercent ?? 90,
            highVolumeBoost: checkAlarm.highVolumeBoost ?? true,
            gradualVolume: false,
            gradualAfterSnooze: false,
            triggerAtMs: wakeUpCheckPending.expiresAtMs,
            isSnooze: false,
          });
        }
      }
      await Promise.resolve(nativeAlarm.syncAlarms({ alarms: payload }));
      return;
    } catch {
      // Fall back to LocalNotifications if native plugin fails
    }
  }

  if (!plugin) return;

  try {
    await ensureChannels(plugin);

    // Cancel all previously tracked native alarm & snooze schedules first
    const oldIds = readStoredIds();
    if (oldIds.length > 0) {
      await plugin.cancel({ notifications: oldIds.map((id) => ({ id })) });
    }

    if (!notificationsEnabled) {
      writeStoredIds([]);
      return;
    }

    const perm = await plugin.checkPermissions();
    if (perm.display !== 'granted') {
      writeStoredIds([]);
      return;
    }

    const now = new Date();
    const nowMs = now.getTime();
    const toSchedule: LocalNotificationDescriptor[] = [];
    const nextIds: number[] = [];

    for (const alarm of alarms) {
      if (!alarm.enabled) continue;
      const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((alarm.time || '').trim());
      if (!timeMatch) continue;
      const hour = Number(timeMatch[1]);
      const minute = Number(timeMatch[2]);

      const body = alarm.challengesEnabled
        ? `Scheduled for ${alarm.time}. Open LEARVEXA to solve the wake challenge & stop.`
        : `Scheduled for ${alarm.time}. Tap to open LEARVEXA alarm.`;

      if (alarm.customDate) {
        const customMs = parseCustomDateTriggerMs(alarm.customDate, alarm.time);
        if (customMs === null || customMs <= nowMs + 1000) continue;
        const id = hashToNotifId(`alarm_${alarm.id}_date`, 1000, 700000000);
        nextIds.push(id);
        toSchedule.push({
          id,
          title: `LEARVEXA Alarm · ${alarm.label}`,
          body,
          largeBody: body,
          channelId: 'learvexa_alarms_v1',
          sound: 'default',
          autoCancel: true,
          extra: { kind: 'alarm', alarmId: alarm.id },
          schedule: {
            at: new Date(customMs),
            allowWhileIdle: true,
          },
        });
      } else if (alarm.repeatDays.length > 0) {
        for (const day of alarm.repeatDays) {
          const weekday = DAY_TO_CAPACITOR_WEEKDAY[day];
          if (!weekday) continue;
          const id = hashToNotifId(`alarm_${alarm.id}_${day}`, 1000, 700000000);
          nextIds.push(id);
          toSchedule.push({
            id,
            title: `LEARVEXA Alarm · ${alarm.label}`,
            body,
            largeBody: body,
            channelId: 'learvexa_alarms_v1',
            sound: 'default',
            autoCancel: true,
            extra: { kind: 'alarm', alarmId: alarm.id },
            schedule: {
              on: { weekday, hour, minute, second: 0 },
              repeats: true,
              allowWhileIdle: true,
            },
          });
        }
      } else {
        const target = new Date(now);
        target.setHours(hour, minute, 0, 0);
        if (target.getTime() <= nowMs + 1000) {
          target.setDate(target.getDate() + 1);
        }
        const id = hashToNotifId(`alarm_${alarm.id}_once`, 1000, 700000000);
        nextIds.push(id);
        toSchedule.push({
          id,
          title: `LEARVEXA Alarm · ${alarm.label}`,
          body,
          largeBody: body,
          channelId: 'learvexa_alarms_v1',
          sound: 'default',
          autoCancel: true,
          extra: { kind: 'alarm', alarmId: alarm.id },
          schedule: {
            at: target,
            allowWhileIdle: true,
          },
        });
      }
    }

    for (const snooze of snoozedAlarms) {
      if (snooze.wakeAtMs <= nowMs + 1000) continue;
      const matched = alarms.find((a) => a.id === snooze.alarmId);
      const id = hashToNotifId(`snooze_${snooze.alarmId}`, 700000001, 799999999);
      nextIds.push(id);
      toSchedule.push({
        id,
        title: `LEARVEXA Snooze Over · ${matched?.label || 'Alarm'}`,
        body: 'Snooze finished. Tap to open LEARVEXA.',
        largeBody: 'Snooze finished. Tap to open LEARVEXA.',
        channelId: 'learvexa_alarms_v1',
        sound: 'default',
        autoCancel: true,
        extra: { kind: 'alarm', alarmId: snooze.alarmId },
        schedule: {
          at: new Date(snooze.wakeAtMs),
          allowWhileIdle: true,
        },
      });
    }

    if (typeof activeNapEndsAtMs === 'number' && activeNapEndsAtMs > nowMs + 1000) {
      const napId = hashToNotifId('nap_timer', 800000000, 899999999);
      nextIds.push(napId);
      toSchedule.push({
        id: napId,
        title: 'LEARVEXA Power Nap Done',
        body: 'Your power nap is complete. Tap to open LEARVEXA.',
        largeBody: 'Your power nap is complete. Tap to open LEARVEXA.',
        channelId: 'learvexa_alarms_v1',
        sound: 'default',
        autoCancel: true,
        extra: { kind: 'alarm', alarmId: 'nap_timer' },
        schedule: {
          at: new Date(activeNapEndsAtMs),
          allowWhileIdle: true,
        },
      });
    }
    if (
      wakeUpCheckPending &&
      wakeUpCheckPending.expiresAtMs > nowMs + 1000
    ) {
      const checkId = hashToNotifId('wakeup_check', 800000000, 899999999);
      nextIds.push(checkId);
      toSchedule.push({
        id: checkId,
        title: `LEARVEXA Wake-Up Check · ${wakeUpCheckPending.alarm.label}`,
        body: 'Confirm you are awake so the alarm does not re-ring.',
        largeBody: 'Confirm you are awake so the alarm does not re-ring.',
        channelId: 'learvexa_alarms_v1',
        sound: 'default',
        autoCancel: true,
        extra: { kind: 'alarm', alarmId: `wakeup_check_${wakeUpCheckPending.alarm.id}` },
        schedule: {
          at: new Date(wakeUpCheckPending.expiresAtMs),
          allowWhileIdle: true,
        },
      });
    }

    if (toSchedule.length > 0) {
      await plugin.schedule({ notifications: toSchedule });
    }
    writeStoredIds(nextIds);
  } catch {
    // Never crash UI on native scheduling errors
  }
}

export async function syncNativeFocusSchedule(
  activeFocus: ActiveFocusState | null,
  subjectName: string,
  enabled: boolean
): Promise<void> {
  const plugin = getLocalNotifications();
  if (!plugin) return;

  try {
    await ensureChannels(plugin);
    await plugin.cancel({
      notifications: [
        { id: FOCUS_COMPLETE_NOTIF_ID },
        { id: FOCUS_BREAK_END_NOTIF_ID },
      ],
    });

    if (!activeFocus || !enabled) return;

    const perm = await plugin.checkPermissions();
    if (perm.display !== 'granted') return;

    const nowMs = Date.now();

    if (activeFocus.emergencyBreak?.active) {
      const breakEndMs = activeFocus.emergencyBreak.endsAtMs;
      if (breakEndMs > nowMs + 1500) {
        await plugin.schedule({
          notifications: [
            {
              id: FOCUS_BREAK_END_NOTIF_ID,
              title: 'Emergency Break Over',
              body: `Return to LEARVEXA to resume ${subjectName} Focus Lock.`,
              channelId: getFocusAlertChannelId(),
              sound: 'default',
              autoCancel: true,
              extra: { kind: 'focus' },
              schedule: {
                at: new Date(breakEndMs),
                allowWhileIdle: true,
              },
            },
          ],
        });
      }
      return;
    }

    if (
      activeFocus.isRunning &&
      !activeFocus.isPaused &&
      !activeFocus.autoPausedAway &&
      activeFocus.endsAtMs &&
      activeFocus.endsAtMs > nowMs + 1500
    ) {
      const body = `${activeFocus.plannedMinutes}m session finished: ${activeFocus.studyTarget}`;
      await plugin.schedule({
        notifications: [
          {
            id: FOCUS_COMPLETE_NOTIF_ID,
            title: `Focus Lock Complete · ${subjectName}`,
            body,
            largeBody: body,
            channelId: getFocusAlertChannelId(),
            sound: 'default',
            autoCancel: true,
            extra: { kind: 'focus' },
            schedule: {
              at: new Date(activeFocus.endsAtMs),
              allowWhileIdle: true,
            },
          },
        ],
      });
    }
  } catch {
    // Ignore native scheduling errors
  }
}

/** Cancel all scheduled/shown native Focus completion, break-end, and ongoing notifications */
export async function cancelAllNativeFocusNotifications(): Promise<void> {
  const plugin = getLocalNotifications();
  if (!plugin) return;
  try {
    await plugin.cancel({
      notifications: [
        { id: FOCUS_COMPLETE_NOTIF_ID },
        { id: FOCUS_BREAK_END_NOTIF_ID },
        { id: FOCUS_ONGOING_NOTIF_ID },
      ],
    });
  } catch {
    // Ignore cancel failures
  }
}

/** Shows or clears a silent ongoing Android notification with live remaining Focus Lock time */
export async function updateOngoingFocusCountdownNotification(
  activeFocus: ActiveFocusState | null,
  subjectName: string,
  enabled: boolean
): Promise<void> {
  const plugin = getLocalNotifications();
  if (!plugin) return;

  try {
    await ensureChannels(plugin);
    if (
      !activeFocus ||
      !enabled ||
      activeFocus.isPaused ||
      activeFocus.autoPausedAway ||
      !activeFocus.isRunning
    ) {
      await plugin.cancel({ notifications: [{ id: FOCUS_ONGOING_NOTIF_ID }] });
      return;
    }

    const perm = await plugin.checkPermissions();
    if (perm.display !== 'granted') return;

    const remSecs = activeFocus.emergencyBreak?.active
      ? activeFocus.emergencyBreak.remainingSeconds
      : activeFocus.remainingSeconds;
    const mins = Math.floor(Math.max(0, remSecs) / 60);
    const secs = Math.max(0, remSecs) % 60;
    const formatted =
      mins >= 60
        ? `${Math.floor(mins / 60)}h ${mins % 60}m left`
        : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} left`;

    const title = activeFocus.emergencyBreak?.active
      ? `Break Active · ${formatted}`
      : `Focusing: ${subjectName} · ${formatted}`;
    const body = activeFocus.emergencyBreak?.active
      ? 'Tap to return to LEARVEXA Focus Lock.'
      : activeFocus.studyTarget || 'Stay focused — session running';

    await plugin.schedule({
      notifications: [
        {
          id: FOCUS_ONGOING_NOTIF_ID,
          title,
          body,
          channelId: 'learvexa_ongoing_v1',
          ongoing: true,
          autoCancel: false,
          extra: { kind: 'focus' },
        },
      ],
    });
  } catch {
    // Ignore ongoing notification errors
  }
}

/** Open Android's Exact Alarms & Reminders setting screen if permission is not granted */
export async function openExactAlarmSettings(): Promise<'granted' | 'denied' | 'unsupported'> {
  const plugin = getLocalNotifications();
  if (!plugin?.changeExactNotificationSetting) return 'unsupported';
  try {
    const res = await plugin.changeExactNotificationSetting();
    return res?.exact_alarm === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Schedule a real high-priority test alarm (default 5s) that wakes the phone & shows full-screen tools on lock screen */
export async function scheduleTestAlarmNotification(delaySeconds = 5): Promise<boolean> {
  const nativeAlarm = getNativeAlarmPlugin();
  const plugin = getLocalNotifications();

  // Ensure notification permission is granted first for Android 13+
  if (plugin) {
    try {
      await ensureChannels(plugin);
      await plugin.requestPermissions();
    } catch {
      // Continue even if notification plugin throws — native alarm activity can still launch
    }
  }

  if (nativeAlarm) {
    try {
      const res = await Promise.resolve(
        nativeAlarm.scheduleTestAlarm({
          seconds: Math.max(3, delaySeconds),
          label: 'LEARVEXA Lock-Screen Test',
        })
      );
      if (res?.scheduled) return true;
    } catch {
      // Fall through to LocalNotifications fallback
    }
  }

  if (!plugin) return false;
  try {
    await ensureChannels(plugin);
    const perm = await plugin.requestPermissions();
    if (perm.display !== 'granted') return false;
    await plugin.schedule({
      notifications: [
        {
          id: 900199,
          title: 'LEARVEXA Test Alarm',
          body: 'Background & screen-off alerts are working properly!',
          largeBody: 'Background & screen-off alerts are working properly!',
          channelId: 'learvexa_alarms_v1',
          sound: 'default',
          autoCancel: true,
          extra: { kind: 'alarm' },
          schedule: {
            at: new Date(Date.now() + Math.max(2, delaySeconds) * 1000),
            allowWhileIdle: true,
          },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

/** Stop any currently ringing native Android lock-screen alarm overlay & notification */
export async function stopNativeActiveAlarm(): Promise<void> {
  const nativeAlarm = getNativeAlarmPlugin();
  if (!nativeAlarm) return;
  try {
    await Promise.resolve(nativeAlarm.stopActiveAlarm());
  } catch {
    // Ignore
  }
}

/** Drain dismiss/snooze events captured outside the WebView (lock-screen Activity or notification actions) */
export async function drainPendingNativeAlarmEvents(): Promise<NativeAlarmEvent[]> {
  const nativeAlarm = getNativeAlarmPlugin();
  if (!nativeAlarm?.drainPendingEvents) return [];
  try {
    const res = await Promise.resolve(nativeAlarm.drainPendingEvents());
    if (!Array.isArray(res?.events)) return [];
    return res.events.filter(
      (ev): ev is NativeAlarmEvent =>
        Boolean(ev) &&
        (ev.type === 'dismissed' || ev.type === 'snoozed' || ev.type === 'snooze_cancelled') &&
        typeof ev.alarmId === 'string' &&
        ev.alarmId.length > 0 &&
        typeof ev.timestampMs === 'number'
    );
  } catch {
    return [];
  }
}

/** Cancel a native snooze scheduled outside or inside the app */
export async function cancelNativeSnooze(alarmId: string): Promise<void> {
  const nativeAlarm = getNativeAlarmPlugin();
  if (!nativeAlarm?.cancelSnooze || !alarmId) return;
  try {
    await Promise.resolve(nativeAlarm.cancelSnooze({ alarmId }));
  } catch {
    // Ignore
  }
}

/** Check whether Android 14+ Full-Screen Intent permission is allowed for lock-screen alarm popups */
export async function checkFullScreenIntentAllowed(): Promise<boolean> {
  const nativeAlarm = getNativeAlarmPlugin();
  if (!nativeAlarm?.canUseFullScreenIntent) return true;
  try {
    const res = await Promise.resolve(nativeAlarm.canUseFullScreenIntent());
    return Boolean(res?.allowed);
  } catch {
    return true;
  }
}

/** Open Android Full-Screen Intent settings (required on Android 14+ for screen-off alarm UI) */
export async function openFullScreenIntentSettings(): Promise<boolean> {
  const nativeAlarm = getNativeAlarmPlugin();
  if (!nativeAlarm?.openFullScreenIntentSettings) return false;
  try {
    const res = await Promise.resolve(nativeAlarm.openFullScreenIntentSettings());
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

/** Ask Android to ignore battery optimization so alarms never get killed in Doze mode */
export async function requestIgnoreBatteryOptimizations(): Promise<'already' | 'opened' | 'unsupported'> {
  const nativeAlarm = getNativeAlarmPlugin();
  if (!nativeAlarm?.requestBatteryOptimizationExemption) return 'unsupported';
  try {
    const res = await Promise.resolve(nativeAlarm.requestBatteryOptimizationExemption());
    if (res?.alreadyIgnoring) return 'already';
    return res?.opened ? 'opened' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

/** Open Android "Display over other apps" setting (helps MIUI/Oppo/Vivo/Realme show alarm over lock screen) */
export async function openOverlayPermissionSettings(): Promise<'granted' | 'opened' | 'unsupported'> {
  const nativeAlarm = getNativeAlarmPlugin();
  if (!nativeAlarm?.openOverlaySettings) return 'unsupported';
  try {
    const res = await Promise.resolve(nativeAlarm.openOverlaySettings());
    if (res?.granted) return 'granted';
    return res?.opened ? 'opened' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

/** Read real Android lock-screen alarm reliability permissions from the native plugin */
export async function getAndroidAlarmReliabilityStatus(): Promise<AndroidAlarmReliabilityStatus | null> {
  const nativeAlarm = getNativeAlarmPlugin();
  if (!nativeAlarm?.getReliabilityStatus) return null;
  try {
    const res = await Promise.resolve(nativeAlarm.getReliabilityStatus());
    return {
      notificationsEnabled: res?.notificationsEnabled !== false,
      fullScreenIntentAllowed: res?.fullScreenIntentAllowed !== false,
      ignoringBatteryOptimizations: Boolean(res?.ignoringBatteryOptimizations),
      canDrawOverlays: Boolean(res?.canDrawOverlays),
      canScheduleExactAlarms: res?.canScheduleExactAlarms !== false,
      alarmStreamVolume: typeof res?.alarmStreamVolume === 'number' ? res.alarmStreamVolume : undefined,
      alarmStreamMaxVolume: typeof res?.alarmStreamMaxVolume === 'number' ? res.alarmStreamMaxVolume : undefined,
      hasPendingMission: Boolean(res?.hasPendingMission),
    };
  } catch {
    return null;
  }
}

/** Read a durable pending post-dismiss Morning Mission saved natively if OS blocked immediate launch */
export async function getNativePendingMission(): Promise<NativePendingMission | null> {
  const nativeAlarm = getNativeAlarmPlugin();
  if (!nativeAlarm?.getPendingMission) return null;
  try {
    const res = await Promise.resolve(nativeAlarm.getPendingMission());
    const m = res?.mission;
    if (m && typeof m.alarmId === 'string' && typeof m.dismissedAtMs === 'number') {
      return m;
    }
    return null;
  } catch {
    return null;
  }
}

/** Clear durable native pending mission flag and dismiss its fallback notification */
export async function clearNativePendingMission(): Promise<void> {
  const nativeAlarm = getNativeAlarmPlugin();
  if (!nativeAlarm?.clearPendingMission) return;
  try {
    await Promise.resolve(nativeAlarm.clearPendingMission());
  } catch {
    // Ignore
  }
}

/** Read offline native alarm diagnostic ring buffer (last 30 events) for QA debugging */
export async function getNativeAlarmDiagnostics(): Promise<NativeAlarmDiagnosticEntry[]> {
  const nativeAlarm = getNativeAlarmPlugin();
  if (!nativeAlarm?.getDiagnostics) return [];
  try {
    const res = await Promise.resolve(nativeAlarm.getDiagnostics());
    return Array.isArray(res?.logs) ? res.logs : [];
  } catch {
    return [];
  }
}

/** Clear offline native alarm diagnostic ring buffer */
export async function clearNativeAlarmDiagnostics(): Promise<void> {
  const nativeAlarm = getNativeAlarmPlugin();
  if (!nativeAlarm?.clearDiagnostics) return;
  try {
    await Promise.resolve(nativeAlarm.clearDiagnostics());
  } catch {
    // Ignore
  }
}
