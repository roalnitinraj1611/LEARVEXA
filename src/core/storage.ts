import {
  AlarmHistory,
  AppDatabaseState,
  AnalyticsRecord,
  DashboardCardId,
  DayOfWeek,
  DisciplineWeights,
  FocusSession,
  PDFDocumentRecord,
  PDFProgress,
  StudyPlan,
  VitalDashboardWidget,
  VitalPreferredMetricKey,
  VitalProState,
} from './types';
import { normalizeLegacyExamRecords } from './examTracker';

export const DEFAULT_DASHBOARD_CARD_ORDER: DashboardCardId[] = [
  'primary_kpis',
  'attendance_studyplan',
  'timetable_alarm_focus',
  'upcoming_exam',
  'health_and_tools',
  'analytics_and_shortcuts',
];

const STORAGE_KEY = 'focus_study_db_v1';
export const CURRENT_SCHEMA_VERSION = 10;
const IDB_NAME = 'focus_study_local_pdfs';
const IDB_STORE = 'pdf_blobs';
const JOB_DOC_STORE = 'job_doc_blobs';
const RINGTONE_STORE = 'alarm_ringtones';
const FOCUS_BG_STORE = 'focus_backgrounds';
const IDB_VERSION = 4;
export const ROLLING_HISTORY_RETENTION_DAYS = 30;
const ROLLING_HISTORY_RETENTION_MS = ROLLING_HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;

/** Keeps Focus Session History on a rolling 30-day window without affecting Analytics totals. */
export function pruneFocusSessions30Days(
  sessions: FocusSession[],
  nowMs = Date.now()
): FocusSession[] {
  const cutoffMs = nowMs - ROLLING_HISTORY_RETENTION_MS;
  return sessions.filter((s) => {
    if (s.isSampleData) return true;
    const ts = Date.parse(s.startTime || s.endTime || '');
    return Number.isNaN(ts) || ts >= cutoffMs;
  });
}

/** Keeps Smart Alarm History on a rolling 30-day window without affecting Analytics totals. */
export function pruneAlarmHistory30Days(
  history: AlarmHistory[],
  nowMs = Date.now()
): AlarmHistory[] {
  const cutoffMs = nowMs - ROLLING_HISTORY_RETENTION_MS;
  return history.filter((h) => {
    if (h.isSampleData) return true;
    const ts = Date.parse(h.triggeredAt || h.dismissedAt || '');
    return Number.isNaN(ts) || ts >= cutoffMs;
  });
}

export const DEFAULT_VITAL_WIDGETS: VitalDashboardWidget[] = [
  { id: 'daily_overview', label: 'Daily Wellness Overview', visible: true },
  { id: 'weekly_chart', label: '7-Day Movement & Activity Chart', visible: true },
  { id: 'quick_launch', label: 'Wellness Modules Quick Launch', visible: true },
  { id: 'sleep_hydration', label: 'Sleep, Hydration & Recovery', visible: true },
  { id: 'upcoming_reminders', label: 'Upcoming Wellness Reminders', visible: true },
  { id: 'monthly_calendar', label: 'Monthly Wellness Calendar', visible: true },
  { id: 'daily_timeline', label: 'Today Activity Timeline', visible: true },
];

export const DEFAULT_PREFERRED_METRICS: VitalPreferredMetricKey[] = [
  'active_minutes',
  'distance_km',
  'sleep_hours',
  'hydration_ml',
];

export function createInitialVitalProState(): VitalProState {
  return {
    themeMode: 'dark',
    dashboardWidgets: DEFAULT_VITAL_WIDGETS.map((w) => ({ ...w })),
    preferredMetrics: [...DEFAULT_PREFERRED_METRICS],
    runs: [],
    yogaLogs: [],
    breathingLogs: [],
    activityLogs: [],
    sleepLogs: [],
    hydrationLogs: [],
    wellnessJournal: [],
    nutritionLogs: [],
    morningRoutine: [
      { id: 'mr_water', title: 'Drink a glass of water after waking', durationMinutes: 2, completedDates: [] },
      { id: 'mr_sun', title: 'Natural daylight & gentle Tadasana stretch', durationMinutes: 5, completedDates: [] },
      { id: 'mr_breath', title: 'Calm pre-study breathing reset', durationMinutes: 3, completedDates: [] },
    ],
    settings: {
      dailyHydrationTargetMl: 2500,
      hydrationUnit: 'ml',
      sleepGoalHours: 8,
      windDownTimeHHMM: '22:30',
      dailyActivityTargetMinutes: 45,
      sittingReminderMinutes: 50,
      screenBreakMinutes: 20,
      hydrationReminderEnabled: true,
      nutritionReminderEnabled: false,
      libraryMovementReminderMinutes: 60,
      focusEyeRestPromptEnabled: true,
      alarmWellnessHookEnabled: true,
      notifications: {
        enabled: true,
        quietHoursEnabled: true,
        quietStartHHMM: '22:30',
        quietEndHHMM: '06:00',
        reminderFrequencyMinutes: 60,
        categories: {
          movement: true,
          study_break: true,
          bedtime: true,
          wakeup: true,
          yoga: true,
          hydration: true,
          weekly_report: false,
        },
      },
    },
  };
}

export function getTodayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getFutureDateStr(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentDayOfWeek(): DayOfWeek {
  const map: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return map[new Date().getDay()];
}

export function createInitialSampleState(): AppDatabaseState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile: {
      id: 'local_user_1',
      fullName: 'Student',
      examGoal: 'Set Your Exam Goal in Settings',
      examDate: getFutureDateStr(90),
      dailyStudyTargetMinutes: 360,
      preferredWakeTime: '06:00',
      amoledPureBlack: true,
      subtleGlowAccents: true,
      createdAt: new Date().toISOString(),
    },
    subjects: [],
    timetable: [],
    focusSessions: [],
    alarms: [],
    alarmHistory: [],
    pdfDocuments: [],
    pdfProgress: {},
    studyNotes: [],
    flashcards: [],
    mockTests: [],
    dailyTargets: [],
    analyticsRecords: [],
    libraryAttendance: [],
    attendanceSettings: {
      presentMinMinutes: 0,
      halfDayMinMinutes: 300,
      fullDayMinMinutes: 480,
      durationHalfDayMinMinutes: 300,
      durationFullDayMinMinutes: 480,
      timePassLabel: 'Time Pass',
      halfDayLabel: 'Half Day',
      fullDayLabel: 'Full Day',
      weeklyOffDays: [],
      holidayDates: [],
      streakBreakAlertsEnabled: true,
    },
    calculatorHistory: [],
    resumeProfiles: [],
    govtPresets: [
      {
        id: 'preset_passport_photo',
        name: 'Passport-Size Photograph',
        category: 'photo',
        widthPx: 413,
        heightPx: 531,
        maxKb: 100,
        format: 'JPG',
        backgroundRequirement: 'Plain white or light neutral background',
        note: 'Verify exact pixel dimensions & KB limit in official notification before uploading.',
      },
      {
        id: 'preset_govt_photo',
        name: 'Government Job Application Photograph',
        category: 'photo',
        widthPx: 200,
        heightPx: 230,
        maxKb: 50,
        format: 'JPEG',
        backgroundRequirement: 'Light / White background, front-facing, no cap/tinted glasses',
        note: 'Editable preset — adjust width, height, and KB limit per recruitment notice.',
      },
      {
        id: 'preset_signature',
        name: 'Signature (Black/Blue Ink)',
        category: 'signature',
        widthPx: 140,
        heightPx: 60,
        maxKb: 20,
        format: 'JPG',
        backgroundRequirement: 'Clean white paper background, black/blue ink only',
        note: 'Editable preset — customize dimensions and KB per portal guidelines.',
      },
      {
        id: 'preset_doc_scan',
        name: 'Document Scan (Certificate / ID)',
        category: 'document',
        widthPx: 1240,
        heightPx: 1754,
        maxKb: 200,
        format: 'JPG',
        backgroundRequirement: 'Readable, cropped borders, A4 aspect ratio',
        note: 'Editable preset — confirm PDF vs JPG requirement and max KB in notice.',
      },
    ],
    jobDocuments: [],
    applicationChecklist: [
      { id: 'chk_1', title: 'Resume ready', notes: 'Verify latest qualifications & dates', completed: false },
      { id: 'chk_2', title: 'Photograph ready', notes: 'Matches official pixel & KB limits', completed: false },
      { id: 'chk_3', title: 'Signature ready', notes: 'Clean white background, exact KB limit', completed: false },
      { id: 'chk_4', title: 'Educational certificates ready', notes: '10th, 12th, graduation marksheets & degree', completed: false },
      { id: 'chk_5', title: 'Required documents ready', notes: 'ID card, caste/residence/income certificates if applicable', completed: false },
      { id: 'chk_6', title: 'Application fee information checked', notes: 'Verified category fee & last payment date', completed: false },
      { id: 'chk_7', title: 'Final form details verified', notes: 'Name, DOB, father/mother name match 10th certificate', completed: false },
    ],
    disciplineWeights: {
      focusConsistency: 35,
      targetCompletion: 30,
      alarmDiscipline: 20,
      readingProgress: 15,
    },
    studyPlans: [] as StudyPlan[],
    activeStudyPlanId: null,
    exams: [],
    vitalPro: createInitialVitalProState(),
    focusSchedules: [],
    preferences: {
      showSampleBaseline: false,
      focusAllowPauseInNormal: true,
      focusFullscreenPreferred: true,
      focusAmbientSound: 'none',
      focusAmbientVolume: 45,
      focusAutoLockTimetable: true,
      focusDefaultMode: 'Strict',
      focusDefaultDurationMinutes: 60,
      focusMaxEmergencyBreaks: 2,
      focusAutoPauseOnSwitch: true,
      dailyStudyGoalHours: 8,
      distractionLessMode: true,
      alarmSnoozeDisabled: true,
      notificationsEnabled: true,
      showBrandTagline: true,
      focusOrientationMode: 'portrait',
      focusAutoPortraitForTools: true,
      focusAppBlockerEnabled: false,
      focusBlockedAppPackages: [],
      focusBlockedAppLabels: {},
      focusHardPinEnabled: false,
      focusHardPinHash: '',
      focusExitChallengeMode: 'phrase',
      focusExitQrPayload: '',
      focusAntiBypassGuard: false,
      dashboardCardOrder: [...DEFAULT_DASHBOARD_CARD_ORDER],
      enabledNavSections: [
        'dashboard',
        'attendance',
        'focus',
        'study-plan',
        'timetable',
        'pdf',
        'settings',
      ],
    },
  };
}

export function migrateDatabase(raw: Partial<AppDatabaseState>): AppDatabaseState {
  const baseline = createInitialSampleState();
  const dedupedAttendanceMap = new Map<string, AppDatabaseState['libraryAttendance'][number]>();
  for (const rec of raw.libraryAttendance || []) {
    if (rec && rec.attendanceDate && !dedupedAttendanceMap.has(rec.attendanceDate)) {
      dedupedAttendanceMap.set(rec.attendanceDate, rec);
    }
  }

  const cleanTimetable = (raw.timetable || []).filter((t) => !t.isSampleData);
  const cleanFocus = pruneFocusSessions30Days(
    (raw.focusSessions || []).filter((f) => !f.isSampleData)
  );
  const cleanAlarmHistory = pruneAlarmHistory30Days(
    (raw.alarmHistory || []).filter((h) => !h.isSampleData)
  );
  const cleanAnalytics = (raw.analyticsRecords || []).filter((r) => !r.isSampleData);

  const rawVital = (raw.vitalPro || {}) as Partial<VitalProState>;
  const baselineVital = baseline.vitalPro;

  const existingWidgets = Array.isArray(rawVital.dashboardWidgets)
    ? rawVital.dashboardWidgets.filter((w) =>
        DEFAULT_VITAL_WIDGETS.some((dw) => dw.id === w.id)
      )
    : [];
  const missingWidgets = DEFAULT_VITAL_WIDGETS.filter(
    (dw) => !existingWidgets.some((ew) => ew.id === dw.id)
  );

  const rawSubjects = Array.isArray(raw.subjects) ? raw.subjects : [];
  const legacyPlaceholderIds = new Set(['sub_math', 'sub_cs']);
  const isUntouchedLegacySeed =
    (raw.schemaVersion ?? 0) < 9 &&
    rawSubjects.length > 0 &&
    rawSubjects.every((s) => legacyPlaceholderIds.has(s.id));

  const referencedLegacyIds = new Set<string>();
  if (isUntouchedLegacySeed) {
    for (const s of cleanFocus) referencedLegacyIds.add(s.subjectId);
    for (const t of cleanTimetable) referencedLegacyIds.add(t.subjectId);
    for (const d of raw.pdfDocuments || []) referencedLegacyIds.add(d.subjectId);
    for (const n of raw.studyNotes || []) referencedLegacyIds.add(n.subjectId);
    for (const c of raw.flashcards || []) referencedLegacyIds.add(c.subjectId);
    for (const r of raw.focusSchedules || []) referencedLegacyIds.add(r.subjectId);
  }

  const migratedSubjects = isUntouchedLegacySeed
    ? rawSubjects.filter((s) => referencedLegacyIds.has(s.id))
    : rawSubjects;

  const merged: AppDatabaseState = {
    ...baseline,
    ...raw,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    subjects: migratedSubjects,
    profile: { ...baseline.profile, ...(raw.profile || {}) },
    alarms: (raw.alarms || []).map((a) => {
      const inferredDismissMethod =
        a.dismissMethod ??
        (a.challengesEnabled && a.enableQrChallenge ? 'qr' : 'normal');
      return {
        ...a,
        dismissMethod: inferredDismissMethod,
        vibrationMode:
          a.vibrationMode === 'continuous' || a.vibrationMode === 'pulse'
            ? a.vibrationMode
            : 'strong',
        alertMode: a.alertMode === 'vibration_only' ? 'vibration_only' : 'sound_vibration',
        qrSetupCompleted:
          typeof a.qrSetupCompleted === 'boolean'
            ? a.qrSetupCompleted
            : Boolean(a.registeredQrPayload && a.registeredQrPayload.trim().length > 0),
        volumePercent: typeof a.volumePercent === 'number' ? a.volumePercent : 90,
        highVolumeBoost: a.highVolumeBoost ?? true,
        gradualVolume: a.gradualVolume ?? false,
        snoozeEnabled: a.snoozeEnabled ?? true,
        snoozeMinutes:
          typeof a.snoozeMinutes === 'number' &&
          Number.isFinite(a.snoozeMinutes) &&
          a.snoozeMinutes >= 1 &&
          a.snoozeMinutes <= 60
            ? Math.round(a.snoozeMinutes)
            : 5,
        ringUntilAction: a.ringUntilAction ?? true,
        memoryMode: a.memoryMode === 'symbols' ? 'symbols' : 'numbers',
        shakeSensitivity:
          a.shakeSensitivity === 'low' || a.shakeSensitivity === 'high'
            ? a.shakeSensitivity
            : 'medium',
        stepTargetCount:
          typeof a.stepTargetCount === 'number' && a.stepTargetCount >= 5
            ? Math.min(500, Math.round(a.stepTargetCount))
            : 20,
      };
    }),
    timetable: cleanTimetable,
    focusSessions: cleanFocus,
    alarmHistory: cleanAlarmHistory,
    analyticsRecords: cleanAnalytics,
    libraryAttendance: Array.from(dedupedAttendanceMap.values()).map((rec) => {
      const durSecs = Math.max(0, rec.durationSeconds || 0);
      const isLegacySchema = (raw.schemaVersion ?? 0) < 10;
      const halfMins =
        isLegacySchema &&
        (raw.attendanceSettings?.durationHalfDayMinMinutes ?? 240) === 240
          ? 300
          : raw.attendanceSettings?.durationHalfDayMinMinutes ?? 300;
      const fullMins =
        isLegacySchema &&
        (raw.attendanceSettings?.durationFullDayMinMinutes ?? 360) === 360
          ? 480
          : raw.attendanceSettings?.durationFullDayMinMinutes ?? 480;
      const computedCat =
        durSecs >= fullMins * 60
          ? 'FULL_DAY'
          : durSecs >= halfMins * 60
          ? 'HALF_DAY'
          : 'TIME_PASS';
      return {
        ...rec,
        attendanceStatus: 'PRESENT',
        durationCategory:
          isLegacySchema || rec.durationCategory === 'EXTENDED_STUDY' || !rec.durationCategory
            ? computedCat
            : rec.durationCategory,
      };
    }),
    attendanceSettings: (() => {
      const isLegacySchema = (raw.schemaVersion ?? 0) < 10;
      const rawHalf = raw.attendanceSettings?.durationHalfDayMinMinutes;
      const rawFull = raw.attendanceSettings?.durationFullDayMinMinutes;
      const migratedHalf =
        isLegacySchema && (rawHalf === undefined || rawHalf === 240)
          ? 300
          : rawHalf ?? 300;
      const migratedFull =
        isLegacySchema && (rawFull === undefined || rawFull === 360)
          ? 480
          : Math.max(migratedHalf + 30, rawFull ?? 480);
      return {
        ...baseline.attendanceSettings,
        ...(raw.attendanceSettings || {}),
        presentMinMinutes: 0,
        halfDayMinMinutes: migratedHalf,
        fullDayMinMinutes: migratedFull,
        durationHalfDayMinMinutes: migratedHalf,
        durationFullDayMinMinutes: migratedFull,
        durationExtendedMinMinutes: undefined,
      };
    })(),
    calculatorHistory: raw.calculatorHistory || [],
    resumeProfiles: raw.resumeProfiles || [],
    govtPresets:
      raw.govtPresets && raw.govtPresets.length > 0
        ? raw.govtPresets
        : baseline.govtPresets,
    jobDocuments: raw.jobDocuments || [],
    applicationChecklist:
      raw.applicationChecklist && raw.applicationChecklist.length > 0
        ? raw.applicationChecklist
        : baseline.applicationChecklist,
    disciplineWeights: { ...baseline.disciplineWeights, ...(raw.disciplineWeights || {}) },
    ...(() => {
      const rawPlans = Array.isArray(raw.studyPlans) ? raw.studyPlans : [];
      const activeId =
        typeof raw.activeStudyPlanId === 'string' ? raw.activeStudyPlanId : null;
      const singlePlan =
        (activeId ? rawPlans.find((p) => p.id === activeId) : null) ||
        rawPlans[0] ||
        null;
      return {
        studyPlans: singlePlan ? [singlePlan] : [],
        activeStudyPlanId: singlePlan ? singlePlan.id : null,
      };
    })(),
    exams: normalizeLegacyExamRecords(raw as Record<string, unknown>),
    vitalPro: {
      themeMode:
        rawVital.themeMode === 'light' || rawVital.themeMode === 'system'
          ? rawVital.themeMode
          : 'dark',
      dashboardWidgets:
        existingWidgets.length > 0
          ? [...existingWidgets, ...missingWidgets]
          : baselineVital.dashboardWidgets,
      preferredMetrics:
        Array.isArray(rawVital.preferredMetrics) && rawVital.preferredMetrics.length > 0
          ? rawVital.preferredMetrics
          : baselineVital.preferredMetrics,
      runs: Array.isArray(rawVital.runs) ? rawVital.runs : [],
      yogaLogs: Array.isArray(rawVital.yogaLogs) ? rawVital.yogaLogs : [],
      breathingLogs: Array.isArray(rawVital.breathingLogs) ? rawVital.breathingLogs : [],
      activityLogs: Array.isArray(rawVital.activityLogs) ? rawVital.activityLogs : [],
      sleepLogs: Array.isArray(rawVital.sleepLogs) ? rawVital.sleepLogs : [],
      hydrationLogs: Array.isArray(rawVital.hydrationLogs) ? rawVital.hydrationLogs : [],
      wellnessJournal: Array.isArray(rawVital.wellnessJournal)
        ? rawVital.wellnessJournal
        : [],
      nutritionLogs: Array.isArray(rawVital.nutritionLogs) ? rawVital.nutritionLogs : [],
      morningRoutine:
        Array.isArray(rawVital.morningRoutine) && rawVital.morningRoutine.length > 0
          ? rawVital.morningRoutine
          : baselineVital.morningRoutine,
      settings: {
        ...baselineVital.settings,
        ...(rawVital.settings || {}),
        notifications: {
          ...baselineVital.settings.notifications,
          ...(rawVital.settings?.notifications || {}),
          categories: {
            ...baselineVital.settings.notifications.categories,
            ...(rawVital.settings?.notifications?.categories || {}),
          },
        },
      },
    },
    focusSchedules: Array.isArray(raw.focusSchedules) ? raw.focusSchedules : [],
    preferences: {
      ...baseline.preferences,
      ...(raw.preferences || {}),
      focusAllowPauseInNormal: raw.preferences?.focusAllowPauseInNormal ?? true,
      enabledNavSections:
        Array.isArray(raw.preferences?.enabledNavSections) &&
        raw.preferences.enabledNavSections.length > 0
          ? raw.preferences.enabledNavSections
          : undefined,
      focusFullscreenPreferred: raw.preferences?.focusFullscreenPreferred ?? true,
      focusAmbientSound: raw.preferences?.focusAmbientSound ?? 'none',
      focusAmbientVolume:
        typeof raw.preferences?.focusAmbientVolume === 'number'
          ? Math.max(0, Math.min(100, raw.preferences.focusAmbientVolume))
          : 45,
      focusAutoLockTimetable: raw.preferences?.focusAutoLockTimetable ?? true,
      distractionLessMode: raw.preferences?.distractionLessMode ?? true,
      showSampleBaseline: false,
      showBrandTagline: raw.preferences?.showBrandTagline ?? true,
      focusOrientationMode:
        raw.preferences?.focusOrientationMode === 'landscape' ||
        raw.preferences?.focusOrientationMode === 'auto' ||
        raw.preferences?.focusOrientationMode === 'portrait'
          ? raw.preferences.focusOrientationMode
          : 'portrait',
      focusAutoPortraitForTools: raw.preferences?.focusAutoPortraitForTools ?? true,
      focusAppBlockerEnabled: Boolean(raw.preferences?.focusAppBlockerEnabled),
      focusBlockedAppPackages: Array.isArray(raw.preferences?.focusBlockedAppPackages)
        ? Array.from(
            new Set(
              raw.preferences.focusBlockedAppPackages.filter(
                (p): p is string => typeof p === 'string' && p.trim().length > 0
              )
            )
          )
        : [],
      focusBlockedAppLabels:
        raw.preferences?.focusBlockedAppLabels &&
        typeof raw.preferences.focusBlockedAppLabels === 'object'
          ? { ...raw.preferences.focusBlockedAppLabels }
          : {},
      focusHardPinEnabled: Boolean(raw.preferences?.focusHardPinEnabled),
      focusHardPinHash:
        typeof raw.preferences?.focusHardPinHash === 'string'
          ? raw.preferences.focusHardPinHash
          : '',
      focusExitChallengeMode:
        raw.preferences?.focusExitChallengeMode === 'math' ||
        raw.preferences?.focusExitChallengeMode === 'qr' ||
        raw.preferences?.focusExitChallengeMode === 'phrase'
          ? raw.preferences.focusExitChallengeMode
          : 'phrase',
      focusExitQrPayload:
        typeof raw.preferences?.focusExitQrPayload === 'string'
          ? raw.preferences.focusExitQrPayload
          : '',
      focusAntiBypassGuard: Boolean(raw.preferences?.focusAntiBypassGuard),
      dashboardCardOrder: (() => {
        const saved = Array.isArray(raw.preferences?.dashboardCardOrder)
          ? raw.preferences.dashboardCardOrder.filter((id): id is DashboardCardId =>
              DEFAULT_DASHBOARD_CARD_ORDER.includes(id)
            )
          : [];
        if (saved.length === 0) return [...DEFAULT_DASHBOARD_CARD_ORDER];
        const next = [...saved];
        if (!next.includes('upcoming_exam')) {
          const anchorIdx = next.indexOf('timetable_alarm_focus');
          const insertAt = anchorIdx >= 0 ? anchorIdx + 1 : Math.min(3, next.length);
          next.splice(insertAt, 0, 'upcoming_exam');
        }
        for (const id of DEFAULT_DASHBOARD_CARD_ORDER) {
          if (!next.includes(id)) next.push(id);
        }
        return next;
      })(),
    },
    flashcards: Array.isArray(raw.flashcards) ? raw.flashcards : [],
    mockTests: Array.isArray(raw.mockTests) ? raw.mockTests : [],
    pdfProgress: raw.pdfProgress || {},
  };
  return merged;
}

export function loadDatabase(): AppDatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialSampleState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<AppDatabaseState>;
    return migrateDatabase(parsed);
  } catch {
    return createInitialSampleState();
  }
}

export function saveDatabase(state: AppDatabaseState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.error('Failed to persist local database:', err);
    return false;
  }
}

// IndexedDB for local binary PDF files, Job Utility documents & custom alarm ringtones
let cachedPdfIdbPromise: Promise<IDBDatabase> | null = null;

function openPdfIdb(): Promise<IDBDatabase> {
  if (cachedPdfIdbPromise) return cachedPdfIdbPromise;
  cachedPdfIdbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
      if (!db.objectStoreNames.contains(JOB_DOC_STORE)) {
        db.createObjectStore(JOB_DOC_STORE);
      }
      if (!db.objectStoreNames.contains(RINGTONE_STORE)) {
        db.createObjectStore(RINGTONE_STORE);
      }
      if (!db.objectStoreNames.contains(FOCUS_BG_STORE)) {
        db.createObjectStore(FOCUS_BG_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // ignore
        }
        cachedPdfIdbPromise = null;
      };
      db.onclose = () => {
        cachedPdfIdbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedPdfIdbPromise = null;
      reject(req.error);
    };
    req.onblocked = () => {
      cachedPdfIdbPromise = null;
      reject(new Error('IndexedDB upgrade blocked by another open tab.'));
    };
  });
  return cachedPdfIdbPromise;
}

export async function savePdfBlob(documentId: string, data: ArrayBuffer): Promise<void> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(data, documentId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getPdfBlob(documentId: string): Promise<ArrayBuffer | null> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(documentId);
    req.onsuccess = () => resolve((req.result as ArrayBuffer) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deletePdfBlob(documentId: string): Promise<void> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(documentId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllPdfBlobs(): Promise<void> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveJobDocBlob(documentId: string, data: ArrayBuffer): Promise<void> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(JOB_DOC_STORE, 'readwrite');
    tx.objectStore(JOB_DOC_STORE).put(data, documentId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getJobDocBlob(documentId: string): Promise<ArrayBuffer | null> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(JOB_DOC_STORE, 'readonly');
    const req = tx.objectStore(JOB_DOC_STORE).get(documentId);
    req.onsuccess = () => resolve((req.result as ArrayBuffer) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteJobDocBlob(documentId: string): Promise<void> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(JOB_DOC_STORE, 'readwrite');
    tx.objectStore(JOB_DOC_STORE).delete(documentId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllJobDocBlobs(): Promise<void> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(JOB_DOC_STORE, 'readwrite');
    tx.objectStore(JOB_DOC_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface StoredCustomRingtone {
  id: string;
  name: string;
  mimeType: string;
  data: ArrayBuffer;
  sizeBytes?: number;
  addedAt?: string;
}

export interface CustomRingtoneMeta {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  addedAt?: string;
}

export async function saveCustomRingtoneBlob(
  ringtone: StoredCustomRingtone
): Promise<void> {
  const db = await openPdfIdb();
  const payload: StoredCustomRingtone = {
    ...ringtone,
    sizeBytes: ringtone.sizeBytes ?? ringtone.data.byteLength,
    addedAt: ringtone.addedAt ?? new Date().toISOString(),
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RINGTONE_STORE, 'readwrite');
    tx.objectStore(RINGTONE_STORE).put(payload, payload.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listCustomRingtonesMeta(): Promise<CustomRingtoneMeta[]> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RINGTONE_STORE, 'readonly');
    const req = tx.objectStore(RINGTONE_STORE).getAll();
    req.onsuccess = () => {
      const items = (req.result as StoredCustomRingtone[]) || [];
      const meta = items.map((it) => ({
        id: it.id,
        name: it.name,
        mimeType: it.mimeType || 'audio/mpeg',
        sizeBytes: it.sizeBytes ?? (it.data ? it.data.byteLength : 0),
        addedAt: it.addedAt,
      }));
      meta.sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''));
      resolve(meta);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function renameCustomRingtoneBlob(
  ringtoneId: string,
  newName: string
): Promise<void> {
  const trimmed = newName.trim();
  if (!trimmed) return;
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RINGTONE_STORE, 'readwrite');
    const store = tx.objectStore(RINGTONE_STORE);
    const getReq = store.get(ringtoneId);
    getReq.onsuccess = () => {
      const existing = getReq.result as StoredCustomRingtone | undefined;
      if (existing) {
        store.put({ ...existing, name: trimmed }, ringtoneId);
      }
    };
    getReq.onerror = () => reject(getReq.error);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCustomRingtoneBlob(
  ringtoneId: string
): Promise<StoredCustomRingtone | null> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RINGTONE_STORE, 'readonly');
    const req = tx.objectStore(RINGTONE_STORE).get(ringtoneId);
    req.onsuccess = () => resolve((req.result as StoredCustomRingtone) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteCustomRingtoneBlob(ringtoneId: string): Promise<void> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RINGTONE_STORE, 'readwrite');
    tx.objectStore(RINGTONE_STORE).delete(ringtoneId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface StoredFocusBackground {
  name: string;
  mimeType: string;
  data: ArrayBuffer;
  updatedAt: string;
}

const FOCUS_BG_KEY = 'active_custom_bg';

export async function saveFocusBackgroundBlob(
  bg: StoredFocusBackground
): Promise<void> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FOCUS_BG_STORE, 'readwrite');
    tx.objectStore(FOCUS_BG_STORE).put(bg, FOCUS_BG_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getFocusBackgroundBlob(): Promise<StoredFocusBackground | null> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FOCUS_BG_STORE, 'readonly');
    const req = tx.objectStore(FOCUS_BG_STORE).get(FOCUS_BG_KEY);
    req.onsuccess = () => resolve((req.result as StoredFocusBackground) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteFocusBackgroundBlob(): Promise<void> {
  const db = await openPdfIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FOCUS_BG_STORE, 'readwrite');
    tx.objectStore(FOCUS_BG_STORE).delete(FOCUS_BG_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function calculateDisciplineScore(
  records: AnalyticsRecord[],
  focusSessions: FocusSession[],
  dailyTargetMinutes: number,
  weights: DisciplineWeights,
  includeSample: boolean
): {
  totalScore: number;
  focusConsistencyScore: number;
  targetCompletionScore: number;
  alarmDisciplineScore: number;
  readingScore: number;
  streakDays: number;
  hasRecordedData: boolean;
} {
  const filteredRecords = includeSample ? records : records.filter((r) => !r.isSampleData);
  const filteredSessions = includeSample ? focusSessions : focusSessions.filter((s) => !s.isSampleData);

  if (filteredRecords.length === 0 && filteredSessions.length === 0) {
    return {
      totalScore: 0,
      focusConsistencyScore: 0,
      targetCompletionScore: 0,
      alarmDisciplineScore: 0,
      readingScore: 0,
      streakDays: 0,
      hasRecordedData: false,
    };
  }

  const totalSessions = filteredSessions.length;
  const completedCount = filteredSessions.filter((s) => s.status === 'completed').length;
  const focusConsistencyScore =
    totalSessions > 0 ? Math.round((completedCount / totalSessions) * 100) : 75;

  const avgMinutes =
    filteredRecords.length > 0
      ? filteredRecords.reduce((acc, r) => acc + r.studyMinutes, 0) / filteredRecords.length
      : 0;
  const targetCompletionScore = Math.min(100, Math.round((avgMinutes / Math.max(60, dailyTargetMinutes)) * 100));

  const alarmsSum = filteredRecords.reduce((acc, r) => acc + r.alarmsCompleted, 0);
  const alarmDisciplineScore =
    filteredRecords.length > 0 ? Math.min(100, Math.round((alarmsSum / filteredRecords.length) * 100)) : 0;

  const avgPages =
    filteredRecords.length > 0
      ? filteredRecords.reduce((acc, r) => acc + r.pdfPagesRead, 0) / filteredRecords.length
      : 0;
  const readingScore = Math.min(100, Math.round((avgPages / 25) * 100));

  const weightSum =
    weights.focusConsistency +
    weights.targetCompletion +
    weights.alarmDiscipline +
    weights.readingProgress || 100;

  const totalScore = Math.round(
    (focusConsistencyScore * weights.focusConsistency +
      targetCompletionScore * weights.targetCompletion +
      alarmDisciplineScore * weights.alarmDiscipline +
      readingScore * weights.readingProgress) /
      weightSum
  );

  const sorted = [...filteredRecords].sort((a, b) => b.date.localeCompare(a.date));
  let streakDays = 0;
  for (const rec of sorted) {
    if (rec.studyMinutes >= 30) streakDays++;
    else break;
  }

  return {
    totalScore,
    focusConsistencyScore,
    targetCompletionScore,
    alarmDisciplineScore,
    readingScore,
    streakDays,
    hasRecordedData: true,
  };
}

export function formatMinutesAsHours(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function getPdfCompletionPercent(doc: PDFDocumentRecord, progress?: PDFProgress): number {
  if (!progress || doc.totalPages <= 0) return 0;
  return Math.min(100, Math.round((progress.lastReadPage / doc.totalPages) * 100));
}
