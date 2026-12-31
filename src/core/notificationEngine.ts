import {
  AppDatabaseState,
  DayOfWeek,
  NavSection,
} from './types';
import { getCurrentDayOfWeek, getTodayDateStr } from './storage';
import { isWithinQuietHours } from './vitalEngine';
import {
  isNativeCapacitor,
  NativeChannelId,
  sendImmediateNativeNotification,
} from './nativeNotifications';

export type SmartNotificationCategory =
  | 'timetable'
  | 'exam'
  | 'hydration'
  | 'health'
  | 'attendance'
  | 'alarm'
  | 'update';

export interface SmartNotificationItem {
  id: string;
  dedupeKey: string;
  category: SmartNotificationCategory;
  title: string;
  body: string;
  targetSection: NavSection;
  createdAtIso: string;
  read: boolean;
}

const HISTORY_STORAGE_KEY = 'vyroniq_notification_history_v1';
const FIRED_KEYS_STORAGE_KEY = 'vyroniq_fired_notif_keys_v1';
const LAST_HYDRATION_PING_KEY = 'vyroniq_last_hydration_ping_ms';
const LAST_MOVEMENT_PING_KEY = 'vyroniq_last_movement_ping_ms';

function parseHHMMToMinutes(hhmm: string): number | null {
  const parts = hhmm.split(':').map(Number);
  if (parts.length !== 2 || parts.some((n) => Number.isNaN(n))) return null;
  return parts[0] * 60 + parts[1];
}

function getDaysBetweenDates(fromYyyyMmDd: string, toYyyyMmDd: string): number | null {
  const a = new Date(`${fromYyyyMmDd}T00:00:00`);
  const b = new Date(`${toYyyyMmDd}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function loadNotificationHistory(): SmartNotificationItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SmartNotificationItem[]) : [];
  } catch {
    return [];
  }
}

export function saveNotificationHistory(items: SmartNotificationItem[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items.slice(0, 40)));
  } catch {
    // Ignore quota errors
  }
}

function loadFiredKeysMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(FIRED_KEYS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function markKeyFiredToday(key: string, today: string): boolean {
  const map = loadFiredKeysMap();
  if (map[key] === today) return false;
  // Prune entries not from today so localStorage stays tiny
  const cleaned: Record<string, string> = {};
  for (const [k, d] of Object.entries(map)) {
    if (d === today) cleaned[k] = d;
  }
  cleaned[key] = today;
  try {
    localStorage.setItem(FIRED_KEYS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Ignore storage error
  }
  return true;
}

export async function dispatchBrowserNotification(
  title: string,
  body: string,
  tag?: string,
  options?: {
    requireInteraction?: boolean;
    vibrate?: number[];
    channelId?: NativeChannelId;
  }
): Promise<boolean> {
  if (isNativeCapacitor()) {
    return sendImmediateNativeNotification(
      title,
      body,
      options?.channelId || 'learvexa_general_v1',
      tag
    );
  }
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return false;
  }
  if (Notification.permission !== 'granted') return false;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        const swOptions: NotificationOptions & { vibrate?: number[] } = {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: tag || 'learvexa-reminder',
          requireInteraction: options?.requireInteraction ?? false,
        };
        if (options?.vibrate && options.vibrate.length > 0) {
          swOptions.vibrate = options.vibrate;
        }
        await reg.showNotification(title, swOptions);
        return true;
      }
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: tag || 'learvexa-reminder',
      requireInteraction: options?.requireInteraction ?? false,
    });
    return true;
  } catch {
    return false;
  }
}

export function evaluateDueReminders(
  db: AppDatabaseState,
  now = new Date()
): SmartNotificationItem[] {
  if (!db.preferences.notificationsEnabled) return [];

  const today = getTodayDateStr();
  const todayDay: DayOfWeek = getCurrentDayOfWeek();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const due: SmartNotificationItem[] = [];

  // 1. Timetable upcoming class & revision reminders
  const todaySchedule = db.timetable.filter(
    (t) =>
      t.status === 'pending' &&
      (t.dayOfWeek === todayDay || t.dayOfWeek === 'Daily')
  );

  for (const entry of todaySchedule) {
    const startMins = parseHHMMToMinutes(entry.startTime);
    const endMins = parseHHMMToMinutes(entry.endTime);

    if (entry.sessionNotification && startMins !== null) {
      const diff = startMins - nowMinutes;
      if (diff >= 0 && diff <= 5) {
        const dedupeKey = `tt_start_${entry.id}_${entry.startTime}`;
        if (markKeyFiredToday(dedupeKey, today)) {
          const subjectName =
            db.subjects.find((s) => s.id === entry.subjectId)?.name || 'Study';
          due.push({
            id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            dedupeKey,
            category: 'timetable',
            title:
              diff === 0
                ? `Class Starting Now · ${entry.title}`
                : `Upcoming Class in ${diff}m · ${entry.title}`,
            body: `${subjectName} (${entry.startTime} – ${entry.endTime}). Target: ${entry.studyTarget || 'Stay consistent'}`,
            targetSection: 'timetable',
            createdAtIso: nowIso,
            read: false,
          });
        }
      }
    }

    if (entry.revisionReminder && endMins !== null) {
      const afterEnd = nowMinutes - endMins;
      if (afterEnd >= 0 && afterEnd <= 5) {
        const dedupeKey = `tt_rev_${entry.id}_${entry.endTime}`;
        if (markKeyFiredToday(dedupeKey, today)) {
          due.push({
            id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            dedupeKey,
            category: 'timetable',
            title: `Quick Revision Cue · ${entry.title}`,
            body: `Session wrap-up (${entry.endTime}). Spend 5 minutes recalling key points before your next break.`,
            targetSection: 'timetable',
            createdAtIso: nowIso,
            read: false,
          });
        }
      }
    }
  }

  // 2. Exam countdown alerts (0, 1, 3, 7 days remaining)
  const milestones = new Set([0, 1, 3, 7]);
  for (const exam of db.exams) {
    if (
      exam.status === 'Completed' ||
      exam.status === 'Cancelled' ||
      exam.status === 'Missed'
    ) {
      continue;
    }
    const daysLeft = getDaysBetweenDates(today, exam.examDate);
    if (daysLeft !== null && milestones.has(daysLeft)) {
      const dedupeKey = `exam_${exam.id}_d${daysLeft}`;
      if (markKeyFiredToday(dedupeKey, today)) {
        const dayText =
          daysLeft === 0
            ? 'Today is Exam Day!'
            : daysLeft === 1
              ? '1 day remaining (Tomorrow)'
              : `${daysLeft} days remaining`;
        due.push({
          id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          dedupeKey,
          category: 'exam',
          title: `Exam Alert · ${exam.examName}`,
          body: `${dayText}${exam.examTime ? ` at ${exam.examTime}` : ''}${exam.examCenter ? ` · ${exam.examCenter}` : ''}. Stay calm and focused!`,
          targetSection: 'analytics',
          createdAtIso: nowIso,
          read: false,
        });
      }
    }
  }

  // 3. Library Attendance streak guard (after 19:00 if not marked today and not off/holiday)
  if (db.attendanceSettings.streakBreakAlertsEnabled && nowMinutes >= 19 * 60) {
    const isOffOrHoliday =
      db.attendanceSettings.weeklyOffDays.includes(todayDay) ||
      db.attendanceSettings.holidayDates.includes(today);
    const hasTodayAttendance = db.libraryAttendance.some(
      (r) => r.attendanceDate === today
    );
    if (!isOffOrHoliday && !hasTodayAttendance) {
      const dedupeKey = `att_streak_guard`;
      if (markKeyFiredToday(dedupeKey, today)) {
        due.push({
          id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          dedupeKey,
          category: 'attendance',
          title: 'Library Attendance Pending Today',
          body: 'You have not marked today’s attendance yet. Open Library Attendance to keep your streak active.',
          targetSection: 'attendance',
          createdAtIso: nowIso,
          read: false,
        });
      }
    }
  }

  // 4. Health & Wellness reminders (Hydration, Movement, Bedtime Wind-Down)
  const vitalNotif = db.vitalPro.settings.notifications;
  const quietActive = isWithinQuietHours(
    vitalNotif.quietHoursEnabled,
    vitalNotif.quietStartHHMM,
    vitalNotif.quietEndHHMM,
    now
  );

  if (vitalNotif.enabled && !quietActive) {
    const freqMs = Math.max(20, vitalNotif.reminderFrequencyMinutes || 60) * 60_000;

    // 4a. Hydration interval alert
    if (
      db.vitalPro.settings.hydrationReminderEnabled &&
      vitalNotif.categories.hydration &&
      nowMinutes >= 8 * 60 &&
      nowMinutes <= 22 * 60
    ) {
      const todayHydrationMl = db.vitalPro.hydrationLogs
        .filter((h) => h.date === today)
        .reduce((acc, h) => acc + h.amountMl, 0);
      const targetMl = db.vitalPro.settings.dailyHydrationTargetMl || 2500;

      if (todayHydrationMl < targetMl) {
        let lastPing = 0;
        try {
          lastPing = Number(localStorage.getItem(LAST_HYDRATION_PING_KEY) || '0') || 0;
          if (!lastPing) {
            // Initialize baseline without firing immediately on very first app load
            localStorage.setItem(LAST_HYDRATION_PING_KEY, String(nowMs));
          } else if (nowMs - lastPing >= freqMs) {
            localStorage.setItem(LAST_HYDRATION_PING_KEY, String(nowMs));
            due.push({
              id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              dedupeKey: `hydration_${Math.floor(nowMs / freqMs)}`,
              category: 'hydration',
              title: 'Hydration Reminder',
              body: `Today: ${todayHydrationMl} / ${targetMl} ml logged. Drink a glass of water and stay sharp!`,
              targetSection: 'health',
              createdAtIso: nowIso,
              read: false,
            });
          }
        } catch {
          // Ignore storage quota / access errors
        }
      }
    }

    // 4b. Movement / Posture break interval alert
    if (vitalNotif.categories.movement && nowMinutes >= 8 * 60 && nowMinutes <= 22 * 60) {
      const moveIntervalMs =
        Math.max(30, db.vitalPro.settings.sittingReminderMinutes || 60) * 60_000;
      try {
        const lastMovePing = Number(localStorage.getItem(LAST_MOVEMENT_PING_KEY) || '0') || 0;
        if (!lastMovePing) {
          localStorage.setItem(LAST_MOVEMENT_PING_KEY, String(nowMs));
        } else if (nowMs - lastMovePing >= moveIntervalMs) {
          localStorage.setItem(LAST_MOVEMENT_PING_KEY, String(nowMs));
          due.push({
            id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            dedupeKey: `movement_${Math.floor(nowMs / moveIntervalMs)}`,
            category: 'health',
            title: 'Posture & 20-20-20 Eye Rest',
            body: 'Stand up for 2 minutes, stretch your shoulders, and look 20 feet away for 20 seconds.',
            targetSection: 'health',
            createdAtIso: nowIso,
            read: false,
          });
        }
      } catch {
        // Ignore storage quota / access errors
      }
    }

    // 4c. Bedtime wind-down reminder
    if (vitalNotif.categories.bedtime) {
      const windDownMins = parseHHMMToMinutes(db.vitalPro.settings.windDownTimeHHMM);
      if (windDownMins !== null) {
        const diff = nowMinutes - windDownMins;
        if (diff >= 0 && diff <= 5) {
          const dedupeKey = `bedtime_winddown_${db.vitalPro.settings.windDownTimeHHMM}`;
          if (markKeyFiredToday(dedupeKey, today)) {
            due.push({
              id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              dedupeKey,
              category: 'health',
              title: 'Bedtime Wind-Down Cue',
              body: `Scheduled wind-down (${db.vitalPro.settings.windDownTimeHHMM}). Wrap up study notes and prepare for quality sleep.`,
              targetSection: 'health',
              createdAtIso: nowIso,
              read: false,
            });
          }
        }
      }
    }
  }

  return due;
}
