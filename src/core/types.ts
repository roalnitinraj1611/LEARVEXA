export type NavSection =
  | 'dashboard'
  | 'focus'
  | 'alarm'
  | 'pdf'
  | 'timetable'
  | 'attendance'
  | 'study-plan'
  | 'calculator'
  | 'calc-speed'
  | 'analytics'
  | 'omr'
  | 'scanner'
  | 'job-utility'
  | 'health'
  | 'vital-command'
  | 'vital-run'
  | 'vital-studio'
  | 'vital-breathing'
  | 'vital-study-care'
  | 'vital-health'
  | 'vital-analytics'
  | 'vital-notifications'
  | 'settings';

export type HealthSubSectionId =
  | 'dashboard'
  | 'run_walk'
  | 'gps'
  | 'yoga'
  | 'activity'
  | 'breathing'
  | 'sleep'
  | 'hydration'
  | 'nutrition'
  | 'posture'
  | 'recovery'
  | 'analytics'
  | 'calendar'
  | 'achievements'
  | 'settings';

export type FocusModeType = 'Normal' | 'Strict' | 'DedicatedKiosk';

export type ChallengeDifficulty = 'Easy' | 'Medium' | 'Hard';

export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

// 1. UserProfile
export interface UserProfile {
  id: string;
  fullName: string;
  examGoal: string;
  examDate: string; // YYYY-MM-DD
  dailyStudyTargetMinutes: number;
  preferredWakeTime: string; // HH:mm
  amoledPureBlack: boolean;
  subtleGlowAccents: boolean;
  createdAt: string;
}

// 2. Subject
export interface Subject {
  id: string;
  name: string;
  code: string;
  accentColor: string; // hex
  weeklyTargetHours: number;
}

// 3. TimetableEntry
export interface TimetableEntry {
  id: string;
  subjectId: string;
  title: string;
  dayOfWeek: DayOfWeek | 'Daily';
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  breakMinutes: number;
  studyTarget: string;
  revisionReminder: boolean;
  sessionNotification: boolean;
  autoFocusLock?: boolean;
  status: 'pending' | 'completed' | 'missed';
  orderIndex: number;
  isSampleData?: boolean;
}

// 4. FocusSession
export interface FocusSession {
  id: string;
  subjectId: string;
  studyTarget: string;
  mode: FocusModeType;
  plannedMinutes: number;
  actualMinutes: number;
  startTime: string; // ISO
  endTime?: string; // ISO
  status: 'completed' | 'interrupted' | 'emergency_exit';
  interruptions: number;
  notes?: string;
  isSampleData?: boolean;
}

export interface ScheduledFocusRule {
  id: string;
  title: string;
  subjectId: string;
  studyTarget: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  days: DayOfWeek[]; // empty = Daily
  mode: FocusModeType; // 'Strict' or 'DedicatedKiosk' recommended
  enabled: boolean;
  autoFullscreen: boolean;
  allowPdfInsideLock: boolean;
  oneTimeDate?: string; // YYYY-MM-DD for single-day auto-lock rules
  createdAt: string;
}

export interface EmergencyBreakState {
  active: boolean;
  durationSeconds: number;
  remainingSeconds: number;
  endsAtMs: number;
  reason: string;
  startedAtIso: string;
}

export interface ActiveFocusState {
  sessionId: string;
  subjectId: string;
  studyTarget: string;
  mode: FocusModeType;
  plannedMinutes: number;
  remainingSeconds: number;
  initialRemainingSeconds?: number; // Exact starting countdown (for late-join scheduled blocks)
  endsAtMs: number | null; // Wall-clock timestamp for strict drift-free countdown
  isRunning: boolean;
  isPaused: boolean;
  startedAtIso: string;
  interruptions: number;
  tabSwitches: number;
  scheduledRuleId?: string;
  allowPdfInsideLock: boolean;
  emergencyBreakUsedCount: number;
  maxEmergencyBreaks: number;
  emergencyBreak: EmergencyBreakState | null;
  autoPausedAway?: boolean;
  awayPausedAtMs?: number | null;
  totalAwaySeconds?: number;
}

export type AlarmRingtoneCategory =
  | 'hard'
  | 'medium'
  | 'soft'
  | 'custom';

export type AlarmSoundId =
  | 'learvexa_bass_wake'
  | 'vip_golden_horizon'
  | 'vip_royal_carillon'
  | 'vip_apex_pulse'
  | 'vip_zen_crystal'
  | 'vip_velvet_sunrise'
  | 'classic_twin_bell'
  | 'mechanical_ring'
  | 'emerald_pulse'
  | 'urgent_beacon'
  | 'sharp_quartz_beep'
  | 'temple_bronze_bell'
  | 'deep_chime'
  | 'hyper_synth_alarm'
  | 'cyber_siren_pro'
  | 'dawn_birdsong_chime'
  | 'mountain_stream_rise'
  | 'custom_audio';

export type SnoozeMinutesOption = number;
export type AlarmDismissMethod = 'normal' | 'qr';
export type AlarmVibrationMode = 'strong' | 'continuous' | 'pulse';
export type AlarmAlertMode = 'sound_vibration' | 'vibration_only';
export type AlarmShakeSensitivity = 'low' | 'medium' | 'high';
export type AlarmMemoryMode = 'numbers' | 'symbols';
export type AlarmChallengeKey = 'math' | 'memory' | 'typing' | 'shake' | 'step' | 'qr';
export type AlarmCategory =
  | 'wake_up'
  | 'study_start'
  | 'library'
  | 'revision'
  | 'mock_test'
  | 'break'
  | 'water'
  | 'exercise'
  | 'sleep'
  | 'exam';

export interface MorningMissionTask {
  id: string;
  title: string;
  timeHHMM: string;
  note?: string;
}

export interface MorningMissionDayLog {
  date: string; // YYYY-MM-DD
  completedTaskIds: string[];
}

export interface AlarmProSettings {
  defaultCategory: AlarmCategory;
  defaultSoundId: AlarmSoundId;
  defaultVolumePercent: number;
  defaultVibrationMode: AlarmVibrationMode;
  defaultSnoozeMinutes: number;
  defaultMaxSnoozeCount: number;
  defaultDifficulty: ChallengeDifficulty;
  defaultMemoryMode: AlarmMemoryMode;
  defaultStepTargetCount: number;
  defaultShakeTargetCount: number;
  defaultShakeSensitivity: AlarmShakeSensitivity;
  defaultFlashlightEnabled: boolean;
  defaultGradualAfterSnooze: boolean;
}

// 5. AlarmConfiguration
export interface AlarmConfiguration {
  id: string;
  label: string;
  time: string; // HH:mm
  enabled: boolean;
  repeatDays: DayOfWeek[];
  customDate?: string; // YYYY-MM-DD optional exact date one-time alarm
  category?: AlarmCategory;
  notes?: string;
  dismissMethod?: AlarmDismissMethod;
  challengesEnabled: boolean;
  enableMathChallenge: boolean;
  enableMemoryChallenge: boolean;
  memoryMode?: AlarmMemoryMode;
  enableTypingChallenge?: boolean;
  enableShakeChallenge?: boolean;
  shakeTargetCount?: number; // e.g. 5, 10, 20, 30 or custom
  shakeSensitivity?: AlarmShakeSensitivity;
  enableStepChallenge?: boolean;
  stepTargetCount?: number; // e.g. 10, 20, 30, 50, 100 or custom
  enableQrChallenge: boolean;
  challengeOrder?: AlarmChallengeKey[];
  difficulty: ChallengeDifficulty;
  soundId: AlarmSoundId;
  vibration: boolean;
  vibrationMode?: AlarmVibrationMode;
  alertMode?: AlarmAlertMode;
  volumePercent?: number; // 10 - 100
  highVolumeBoost?: boolean;
  gradualVolume?: boolean;
  gradualAfterSnooze?: boolean;
  flashlightEnabled?: boolean;
  snoozeEnabled?: boolean;
  snoozeMinutes?: SnoozeMinutesOption;
  maxSnoozeCount?: number; // 0 = no limit, 1..10 = strict cap
  wakeUpCheckMinutes?: 0 | 2 | 5; // 0 = off, else confirm awake or alarm re-rings
  focusOnDismissMinutes?: 0 | 25 | 45 | 60; // Regain-style instant focus launch after dismiss
  ringUntilAction?: boolean;
  customRingtoneId?: string;
  customRingtoneName?: string;
  customRingtoneNativePath?: string;
  backupAlarmEnabled: boolean;
  backupDelayMinutes: number;
  registeredQrPayload: string;
  qrSetupCompleted?: boolean;
  sourceTimetableId?: string;
  isSampleData?: boolean;
}

// 6. AlarmHistory
export interface AlarmHistory {
  id: string;
  alarmId: string;
  alarmLabel: string;
  triggeredAt: string;
  dismissedAt: string;
  triggeredDate?: string; // YYYY-MM-DD
  snoozedMinutes?: number;
  mathScore: string;
  memoryLevelReached: number;
  qrVerified: boolean;
  outcome: 'completed' | 'snoozed' | 'missed' | 'emergency_dismissed';
  isSampleData?: boolean;
}

// 7. PDFDocument
export interface PDFDocumentRecord {
  id: string;
  title: string;
  fileName: string;
  fileSizeBytes: number;
  subjectId: string;
  totalPages: number;
  addedAt: string;
  lastOpenedAt: string;
  hasLocalBlob: boolean;
  docFormat?: 'pdf' | 'pptx' | 'epub';
}

export type PdfAnnotationTool =
  | 'hand'
  | 'pen'
  | 'highlighter'
  | 'underline'
  | 'rect'
  | 'text'
  | 'eraser';

export interface PdfPageAnnotation {
  id: string;
  kind: 'pen' | 'highlighter' | 'underline' | 'rect' | 'text';
  color: string; // hex e.g. #FACC15
  strokeWidth: number; // normalized base thickness (e.g. 2..18 in 1000px reference width)
  points?: Array<{ x: number; y: number }>; // normalized 0..1
  x?: number; // normalized 0..1
  y?: number; // normalized 0..1
  width?: number; // normalized 0..1
  height?: number; // normalized 0..1
  text?: string;
  fontSize?: number; // relative px in 1000px ref width
  createdAt: string;
}

// 8. PDFProgress
export interface PDFProgress {
  documentId: string;
  lastReadPage: number;
  bookmarks: number[];
  highlights: Array<{
    id: string;
    page: number;
    text: string;
    createdAt: string;
  }>;
  annotations?: Record<number, PdfPageAnnotation[]>;
  pagesReadCount: number;
  updatedAt: string;
}

// 9. StudyNote & Smart Note Studio Types
export type NotePageTemplate = 'blank' | 'ruled' | 'grid' | 'dotted';
export type NoteBlockType =
  | 'paragraph'
  | 'heading'
  | 'bullet'
  | 'checkbox'
  | 'formula'
  | 'important'
  | 'tip';
export type NoteHighlightColor = 'yellow' | 'green' | 'cyan' | 'pink';

export interface NoteRichBlock {
  id: string;
  type: NoteBlockType;
  text: string;
  checked?: boolean;
  highlight?: NoteHighlightColor;
  underline?: boolean;
  bold?: boolean;
  italic?: boolean;
}

export type NoteDiagramTool =
  | 'pen'
  | 'highlighter'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'circle'
  | 'text'
  | 'eraser';

export interface NoteDiagramShape {
  id: string;
  kind: 'pen' | 'highlighter' | 'line' | 'arrow' | 'rect' | 'circle' | 'text';
  color: string;
  width: number;
  points?: Array<{ x: number; y: number }>;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  text?: string;
}

export interface StudyNote {
  id: string;
  subjectId: string;
  documentId?: string;
  pageNumber?: number;
  title: string;
  content: string;
  pageTemplate?: NotePageTemplate;
  richBlocks?: NoteRichBlock[];
  diagramShapes?: NoteDiagramShape[];
  diagramDataUrl?: string;
  createdAt: string;
  updatedAt: string;
}

// 10. DailyTarget
export interface DailyTarget {
  date: string; // YYYY-MM-DD
  targetMinutes: number;
  completedMinutes: number;
  pagesTarget: number;
  pagesCompleted: number;
  isSampleData?: boolean;
}

// 11. AnalyticsRecord
export interface AnalyticsRecord {
  date: string; // YYYY-MM-DD
  studyMinutes: number;
  completedSessions: number;
  interruptedSessions: number;
  pdfPagesRead: number;
  alarmsCompleted: number;
  isSampleData?: boolean;
}

export interface DisciplineWeights {
  focusConsistency: number; // %
  targetCompletion: number; // %
  alarmDiscipline: number; // %
  readingProgress: number; // %
}

// 12. LibraryAttendance
export type AttendanceStatus =
  | 'PRESENT'
  | 'CHECKED_IN'
  | 'FULL_DAY'
  | 'HALF_DAY'
  | 'ABSENT_INCOMPLETE';

export type DurationCategory =
  | 'TIME_PASS'
  | 'HALF_DAY'
  | 'FULL_DAY'
  | 'EXTENDED_STUDY';

export interface LibraryAttendanceRecord {
  attendanceId: string;
  attendanceDate: string; // YYYY-MM-DD (UNIQUE per calendar day)
  attendanceDay?: DayOfWeek;
  checkInTimestamp: number; // Epoch ms
  checkOutTimestamp: number | null; // Epoch ms (never auto-fabricated)
  durationSeconds: number;
  attendanceStatus: AttendanceStatus;
  durationCategory?: DurationCategory;
  missingCheckOut: boolean;
  correctionNote?: string;
  sessionNote?: string;
  isPaused?: boolean;
  pausedAtTimestamp?: number | null;
  totalPausedSeconds?: number;
  breakCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceSettings {
  presentMinMinutes: number;
  halfDayMinMinutes: number;
  fullDayMinMinutes: number;
  durationHalfDayMinMinutes?: number; // Default 300 (5h): 0-<5h = Time Pass
  durationFullDayMinMinutes?: number; // Default 480 (8h): 5-<8h = Half Day, >=8h = Full Day
  durationExtendedMinMinutes?: number; // Deprecated (kept optional for legacy saved data)
  timePassLabel?: string; // Default: "Time Pass"
  halfDayLabel?: string; // Default: "Half Day"
  fullDayLabel?: string; // Default: "Full Day"
  weeklyOffDays: DayOfWeek[];
  holidayDates: string[];
  streakBreakAlertsEnabled: boolean;
  monthlyTargetDays?: number; // Default 24
  monthlyTargetHours?: number; // Default 150
  libraryName?: string;
  seatNumber?: string;
  monthlyFeeAmount?: number;
  feeDueDate?: string; // YYYY-MM-DD
}

export interface CalculationHistoryItem {
  id: string;
  expression: string;
  result: string;
  angleMode: 'DEG' | 'RAD';
  createdAt: string;
}

// 13. Government Job Utility Center Models
export type JobUtilityToolId =
  | 'hub'
  | 'resume'
  | 'photo-resize'
  | 'photo-compress'
  | 'photo-enhance'
  | 'signature-resize'
  | 'image-a4'
  | 'doc-to-pdf'
  | 'pdf-reader'
  | 'image-to-pdf'
  | 'pdf-tools'
  | 'job-docs'
  | 'checklist';

export type ResumeTemplateId =
  | 'professional_simple'
  | 'modern_professional'
  | 'government_job'
  | 'fresher'
  | 'experienced';

export interface ResumeEducationEntry {
  id: string;
  level: string;
  boardOrUniversity: string;
  passingYear: string;
  percentageOrCgpa: string;
  gradeOrDivision: string;
}

export interface ResumeWorkEntry {
  id: string;
  role: string;
  organization: string;
  duration: string;
  summary: string;
}

export interface ResumeProfile {
  id: string;
  profileTitle: string;
  templateId: ResumeTemplateId;
  fullName: string;
  mobile: string;
  email: string;
  address: string;
  careerObjective: string;
  education: ResumeEducationEntry[];
  computerSkills: string[];
  certifications: string[];
  workExperience: ResumeWorkEntry[];
  languages: string[];
  achievements: string[];
  declarationText: string;
  signatureName: string;
  place: string;
  date: string;
  updatedAt: string;
}

export interface GovtPhotoPreset {
  id: string;
  name: string;
  category: 'photo' | 'signature' | 'document';
  widthPx: number;
  heightPx: number;
  maxKb: number;
  format: 'JPG' | 'JPEG' | 'PNG';
  backgroundRequirement: string;
  note: string;
}

export type JobDocumentCategory =
  | 'Resume'
  | 'Photograph'
  | 'Signature'
  | 'Educational Certificates'
  | 'Identity Documents'
  | 'Caste Certificate'
  | 'Residence Certificate'
  | 'Income Certificate'
  | 'Other Documents';

export interface JobDocumentRecord {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  category: JobDocumentCategory;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationChecklistItem {
  id: string;
  title: string;
  notes: string;
  completed: boolean;
}

// 14. VYRONIQ VITAL PRO Wellness & Performance Models
export type ThemeMode = 'dark' | 'light' | 'system';

export type VitalWidgetId =
  | 'daily_overview'
  | 'weekly_chart'
  | 'quick_launch'
  | 'sleep_hydration'
  | 'upcoming_reminders'
  | 'monthly_calendar'
  | 'daily_timeline';

export type VitalPreferredMetricKey =
  | 'active_minutes'
  | 'distance_km'
  | 'sleep_hours'
  | 'hydration_ml'
  | 'yoga_minutes'
  | 'rest_days';

export interface VitalDashboardWidget {
  id: VitalWidgetId;
  label: string;
  visible: boolean;
}

export interface RouteCoordinate {
  lat: number;
  lng: number;
  timestamp: number;
  accuracyMeters?: number;
}

export interface RunSession {
  id: string;
  date: string; // YYYY-MM-DD
  startedAt: string; // ISO
  endedAt: string; // ISO
  durationSeconds: number;
  distanceKm: number;
  avgPaceSecPerKm: number | null;
  avgSpeedKmh: number;
  activityMode?: 'running' | 'walking';
  source: 'gps' | 'manual';
  routePoints: RouteCoordinate[];
  notes?: string;
}

export type YogaCategory =
  | 'Beginner Yoga'
  | 'Morning Yoga'
  | 'Evening Relaxation'
  | 'Posture & Mobility'
  | 'Gentle Stretching'
  | 'Desk Yoga'
  | 'Recovery Sessions';

export interface YogaLog {
  id: string;
  poseId: string;
  poseName: string;
  category: YogaCategory;
  date: string; // YYYY-MM-DD
  durationMinutes: number;
  completedAt: string; // ISO
  notes?: string;
}

export type BreathingSessionType =
  | 'pre_study'
  | 'post_study'
  | 'morning_relaxation'
  | 'evening_relaxation'
  | 'mindfulness'
  | 'calm_paced';

export interface BreathingLog {
  id: string;
  sessionType: BreathingSessionType;
  title: string;
  date: string; // YYYY-MM-DD
  durationSeconds: number;
  cyclesCompleted: number;
  completedAt: string; // ISO
}

export type PhysicalActivityType =
  | 'walking'
  | 'light_jogging'
  | 'warmup'
  | 'cooldown'
  | 'mobility'
  | 'balance'
  | 'bodyweight'
  | 'stretching'
  | 'eye_rest'
  | 'posture_break'
  | 'relaxation_break';

export interface PhysicalActivityLog {
  id: string;
  activityType: PhysicalActivityType;
  title: string;
  date: string; // YYYY-MM-DD
  durationMinutes: number;
  distanceKm?: number;
  completedAt: string; // ISO
  notes?: string;
}

export interface SleepLog {
  id: string;
  date: string; // Wake-up calendar date YYYY-MM-DD
  bedtimeHHMM: string;
  wakeTimeHHMM: string;
  durationMinutes: number;
  qualityRating: number; // 1 to 5 subjective rating
  notes?: string;
  createdAt: string;
}

export interface HydrationLog {
  id: string;
  date: string; // YYYY-MM-DD
  amountMl: number;
  timeHHMM: string;
  beverage: string;
  createdAt: string;
}

export interface WellnessJournalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  moodScore: number; // 1 to 5
  energyScore: number; // 1 to 5
  fatigueLevel?: number; // 1 to 5 optional subjective fatigue
  isRestDay: boolean;
  relaxationMinutes: number;
  notes: string;
  createdAt: string;
}

export type NutritionMealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface NutritionEntry {
  id: string;
  date: string; // YYYY-MM-DD
  mealType: NutritionMealType;
  timeHHMM: string;
  foodSummary: string;
  notes?: string;
  createdAt: string;
}

export interface MorningRoutineItem {
  id: string;
  title: string;
  durationMinutes: number;
  completedDates: string[]; // YYYY-MM-DD dates marked complete
}

export type VitalNotificationCategory =
  | 'movement'
  | 'study_break'
  | 'bedtime'
  | 'wakeup'
  | 'yoga'
  | 'hydration'
  | 'weekly_report';

export interface VitalNotificationSettings {
  enabled: boolean;
  quietHoursEnabled: boolean;
  quietStartHHMM: string;
  quietEndHHMM: string;
  reminderFrequencyMinutes: number;
  categories: Record<VitalNotificationCategory, boolean>;
}

export interface VitalProSettings {
  dailyHydrationTargetMl: number;
  hydrationUnit: 'ml' | 'glasses';
  sleepGoalHours: number;
  windDownTimeHHMM: string;
  dailyActivityTargetMinutes: number;
  sittingReminderMinutes: number;
  screenBreakMinutes: number;
  hydrationReminderEnabled: boolean;
  nutritionReminderEnabled: boolean;
  libraryMovementReminderMinutes: number;
  focusEyeRestPromptEnabled: boolean;
  alarmWellnessHookEnabled: boolean;
  enabledModules?: HealthSubSectionId[]; // Undefined = all 15 enabled; dashboard & settings always kept
  notifications: VitalNotificationSettings;
}

export interface VitalProState {
  themeMode: ThemeMode;
  dashboardWidgets: VitalDashboardWidget[];
  preferredMetrics: VitalPreferredMetricKey[];
  runs: RunSession[];
  yogaLogs: YogaLog[];
  breathingLogs: BreathingLog[];
  activityLogs: PhysicalActivityLog[];
  sleepLogs: SleepLog[];
  hydrationLogs: HydrationLog[];
  wellnessJournal: WellnessJournalEntry[];
  nutritionLogs: NutritionEntry[];
  morningRoutine: MorningRoutineItem[];
  settings: VitalProSettings;
}

// 15. STUDY PLAN MASTER Models (Independent from Health)
export type StudyPlanDurationPreset = 7 | 15 | 30 | 45 | 50 | 60 | 90 | 'custom';
export type StudyPlanTaskStatus = 'pending' | 'completed' | 'missed';
export type StudyPlanTaskType = 'Concept' | 'Practice' | 'Revision' | 'Mock Test';
export type StudyPlanTaskPriority = 'High' | 'Medium' | 'Normal';

export interface StudyPlanSubjectConfig {
  name: string;
  color: string;
  weightPercent: number;
}

export interface StudyPlanTask {
  id: string;
  subjectName: string;
  subjectColor: string;
  title: string;
  taskType: StudyPlanTaskType;
  priority: StudyPlanTaskPriority;
  estimatedMinutes: number;
  completedMinutes: number;
  status: StudyPlanTaskStatus;
  completedAt?: string;
  rescheduledFromDay?: number;
}

export interface StudyPlanDay {
  dayNumber: number;
  date: string; // YYYY-MM-DD
  phase: string;
  dayTarget: string;
  targetHours: number;
  tasks: StudyPlanTask[];
}

export interface StudyPlanWeeklyReview {
  weekNumber: number;
  confidenceRating: number; // 1 to 5
  keyWins: string;
  bottlenecks: string;
  nextWeekFocus: string;
  updatedAt: string;
}

export interface StudyPlan {
  id: string;
  title: string;
  examGoal: string;
  durationPreset: StudyPlanDurationPreset;
  totalDays: number;
  startDate: string; // YYYY-MM-DD
  dailyStudyHours: number;
  subjects: StudyPlanSubjectConfig[];
  generationSource: 'manual' | 'template' | 'ai';
  days: StudyPlanDay[];
  weeklyReviews: StudyPlanWeeklyReview[];
  createdAt: string;
  updatedAt: string;
}

export type ExamStatus =
  | 'Preparation'
  | 'Applied'
  | 'Admit Card Out'
  | 'Scheduled'
  | 'Completed'
  | 'Missed'
  | 'Cancelled';

export interface ExamRecord {
  id: string;
  examName: string;
  organization: string;
  postName: string;
  examDate: string; // YYYY-MM-DD
  examTime?: string; // HH:mm optional
  status: ExamStatus;
  applicationNumber?: string;
  examCenter?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type AmbientSoundId =
  | 'none'
  | 'rain'
  | 'white_noise'
  | 'library_hum'
  | 'deep_focus'
  | 'vip_binaural_alpha'
  | 'vip_binaural_theta'
  | 'vip_night_forest'
  | 'vip_brown_shield';

export type FocusCompletionToneId =
  | 'classic_chime'
  | 'vip_royal_bell'
  | 'vip_crystal_bowl'
  | 'vip_zen_gong';

export type FocusBackgroundPresetId =
  | 'mossy_forest_rain'
  | 'crystal_wave'
  | 'cobalt_gold'
  | 'sakura_zen'
  | 'emerald_calm'
  | 'sunlit_forest'
  | 'lake_sunrise'
  | 'rain_leaves'
  | 'minimal_dark'
  | 'custom';

export type FlashcardConfidence = 'new' | 'learning' | 'mastered';

export interface FlashcardItem {
  id: string;
  subjectId: string;
  sourceNoteId?: string;
  front: string;
  back: string;
  confidence: FlashcardConfidence;
  reviewCount: number;
  nextReviewDate: string; // YYYY-MM-DD
  lastReviewedAt?: string;
  createdAt: string;
}

export type OmrChoice = 'A' | 'B' | 'C' | 'D';

export interface OmrSectionConfig {
  id: string;
  name: string;
  questionCount: number;
}

export interface OmrSectionRange extends OmrSectionConfig {
  startQuestion: number;
  endQuestion: number;
}

export interface OmrSectionSummary {
  id: string;
  name: string;
  startQuestion: number;
  endQuestion: number;
  questionCount: number;
  attemptedCount: number;
  correctCount: number | null;
  wrongCount: number | null;
  netScore: number | null;
}

export interface MockTestAttempt {
  id: string;
  title: string;
  examName: string;
  totalQuestions: number;
  durationMinutes: number;
  timeUsedSeconds: number;
  marksPerCorrect: number;
  negativeMarksPerWrong: number;
  answers: Record<number, OmrChoice>;
  flagged: number[];
  sections?: OmrSectionConfig[];
  sectionSummaries?: OmrSectionSummary[];
  strictBubbleLock?: boolean;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  netScore: number;
  maxScore: number;
  accuracyPercent: number;
  createdAt: string;
}

export type DashboardCardId =
  | 'primary_kpis'
  | 'attendance_studyplan'
  | 'timetable_alarm_focus'
  | 'upcoming_exam'
  | 'health_and_tools'
  | 'analytics_and_shortcuts';

export interface AppDatabaseState {
  schemaVersion: number;
  profile: UserProfile;
  subjects: Subject[];
  timetable: TimetableEntry[];
  focusSessions: FocusSession[];
  alarms: AlarmConfiguration[];
  alarmHistory: AlarmHistory[];
  pdfDocuments: PDFDocumentRecord[];
  pdfProgress: Record<string, PDFProgress>;
  studyNotes: StudyNote[];
  flashcards: FlashcardItem[];
  mockTests: MockTestAttempt[];
  dailyTargets: DailyTarget[];
  analyticsRecords: AnalyticsRecord[];
  libraryAttendance: LibraryAttendanceRecord[];
  attendanceSettings: AttendanceSettings;
  calculatorHistory: CalculationHistoryItem[];
  resumeProfiles: ResumeProfile[];
  govtPresets: GovtPhotoPreset[];
  jobDocuments: JobDocumentRecord[];
  applicationChecklist: ApplicationChecklistItem[];
  disciplineWeights: DisciplineWeights;
  studyPlans: StudyPlan[];
  activeStudyPlanId: string | null;
  exams: ExamRecord[];
  vitalPro: VitalProState;
  focusSchedules: ScheduledFocusRule[];
  morningMissionTasks?: MorningMissionTask[];
  morningMissionLogs?: MorningMissionDayLog[];
  alarmProSettings?: AlarmProSettings;
  preferences: {
    showSampleBaseline: boolean;
    focusAllowPauseInNormal: boolean;
    focusFullscreenPreferred: boolean;
    focusAmbientSound?: AmbientSoundId;
    focusAmbientVolume?: number;
    focusAutoLockTimetable?: boolean;
    focusDefaultMode?: FocusModeType;
    focusDefaultDurationMinutes?: number;
    focusMaxEmergencyBreaks?: number;
    focusAutoPauseOnSwitch?: boolean;
    dailyStudyGoalHours?: number;
    enabledNavSections?: NavSection[]; // Undefined = all enabled; dashboard & settings always kept
    distractionLessMode?: boolean;
    alarmSnoozeDisabled: boolean;
    notificationsEnabled: boolean;
    showBrandTagline?: boolean;
    defaultSubjectId?: string;
    focusCompletionSound?: boolean;
    focusCompletionToneId?: FocusCompletionToneId;
    focusCompletionNotification?: boolean;
    focusCompletionVibration?: boolean;
    focusBgPreset?: FocusBackgroundPresetId;
    focusBgCustomName?: string;
    focusBgCustomMime?: string;
    focusBgDimPercent?: number;
    focusRainEffectEnabled?: boolean;
    focusShowCurrentClock?: boolean;
    focusOrientationMode?: FocusOrientationMode;
    focusAutoPortraitForTools?: boolean;
    focusAppBlockerEnabled?: boolean;
    focusBlockedAppPackages?: string[];
    focusBlockedAppLabels?: Record<string, string>;
    focusHardPinEnabled?: boolean;
    focusHardPinHash?: string;
    focusExitChallengeMode?: 'phrase' | 'math' | 'qr';
    focusExitQrPayload?: string;
    focusAntiBypassGuard?: boolean;
    keepScreenOnDuringFocus?: boolean;
    biometricLockEnabled?: boolean;
    dashboardCardOrder?: DashboardCardId[];
  };
}

export type FocusOrientationMode = 'portrait' | 'landscape' | 'auto';
