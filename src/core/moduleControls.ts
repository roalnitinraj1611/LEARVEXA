import {
  AppDatabaseState,
  HealthSubSectionId,
  NavSection,
  VitalProSettings,
} from './types';

export const LOCKED_HEALTH_MODULE_IDS: HealthSubSectionId[] = [
  'dashboard',
  'settings',
];

export const ALL_HEALTH_MODULE_IDS: HealthSubSectionId[] = [
  'dashboard',
  'run_walk',
  'gps',
  'yoga',
  'activity',
  'breathing',
  'sleep',
  'hydration',
  'nutrition',
  'posture',
  'recovery',
  'analytics',
  'calendar',
  'achievements',
  'settings',
];

export interface HealthModulePreset {
  id: string;
  label: string;
  subtitle: string;
  modules: HealthSubSectionId[];
}

export const HEALTH_MODULE_PRESETS: HealthModulePreset[] = [
  {
    id: 'all',
    label: 'All 15 Modules',
    subtitle: 'Everything enabled',
    modules: [...ALL_HEALTH_MODULE_IDS],
  },
  {
    id: 'student',
    label: 'Student Essentials',
    subtitle: 'Sleep, Water, Breathing, Posture',
    modules: ['dashboard', 'breathing', 'sleep', 'hydration', 'posture', 'settings'],
  },
  {
    id: 'fitness',
    label: 'Fitness Focus',
    subtitle: 'Run/Walk, GPS, Activity, Water',
    modules: [
      'dashboard',
      'run_walk',
      'gps',
      'activity',
      'hydration',
      'analytics',
      'settings',
    ],
  },
  {
    id: 'calm',
    label: 'Calm & Mind',
    subtitle: 'Yoga, Breathing, Sleep, Recovery',
    modules: ['dashboard', 'yoga', 'breathing', 'sleep', 'recovery', 'settings'],
  },
];

export function getEnabledHealthModules(
  settings?: VitalProSettings
): Set<HealthSubSectionId> {
  const raw = settings?.enabledModules;
  if (!Array.isArray(raw) || raw.length === 0) {
    return new Set(ALL_HEALTH_MODULE_IDS);
  }
  const set = new Set<HealthSubSectionId>(
    raw.filter((id) => ALL_HEALTH_MODULE_IDS.includes(id))
  );
  for (const locked of LOCKED_HEALTH_MODULE_IDS) {
    set.add(locked);
  }
  return set;
}

export function normalizeHealthModuleSelection(
  ids: HealthSubSectionId[]
): HealthSubSectionId[] {
  const set = new Set<HealthSubSectionId>(ids);
  for (const locked of LOCKED_HEALTH_MODULE_IDS) {
    set.add(locked);
  }
  return ALL_HEALTH_MODULE_IDS.filter((id) => set.has(id));
}

export function toggleHealthModule(
  settings: VitalProSettings | undefined,
  moduleId: HealthSubSectionId
): HealthSubSectionId[] {
  const current = getEnabledHealthModules(settings);
  if (LOCKED_HEALTH_MODULE_IDS.includes(moduleId)) {
    return ALL_HEALTH_MODULE_IDS.filter((id) => current.has(id));
  }
  if (current.has(moduleId)) {
    current.delete(moduleId);
  } else {
    current.add(moduleId);
  }
  return normalizeHealthModuleSelection(Array.from(current));
}

export const LOCKED_MAIN_MODULE_IDS: NavSection[] = ['dashboard', 'settings'];

export interface MainModuleMeta {
  id: NavSection;
  label: string;
  desc: string;
  locked?: boolean;
}

export const ALL_MAIN_MODULE_META: MainModuleMeta[] = [
  { id: 'dashboard', label: 'Home', desc: 'Daily overview', locked: true },
  { id: 'focus', label: 'Focus Lock', desc: 'Distraction-free lock' },
  { id: 'study-plan', label: 'Study Plan Master', desc: 'Tasks & goals' },
  { id: 'attendance', label: 'Library Attendance', desc: 'Entry/exit & streaks' },
  { id: 'timetable', label: 'Timetable', desc: 'Daily schedule blocks' },
  { id: 'alarm', label: 'Smart Alarm', desc: 'Wake alarm & QR' },
  { id: 'calc-speed', label: 'Calc Speed Master', desc: 'Mental math drills & tricks' },
  { id: 'omr', label: 'OMR Sheet', desc: '50–300Q practice sheet' },
  { id: 'analytics', label: 'Study Analytics', desc: 'Stats & exam tracker' },
  { id: 'calculator', label: 'Calculator', desc: 'Scientific calc' },
  { id: 'pdf', label: 'PDF Library', desc: 'Offline books & notes' },
  { id: 'scanner', label: 'Document Scanner', desc: 'Scan, crop, OCR & PDF' },
  { id: 'job-utility', label: 'Job Utility Center', desc: 'Photo, resume & docs' },
  { id: 'health', label: 'Health', desc: 'Wellness & fitness hub' },
  { id: 'settings', label: 'Settings', desc: 'Controls & backup', locked: true },
];

export const ALL_MAIN_MODULE_IDS: NavSection[] = ALL_MAIN_MODULE_META.map(
  (m) => m.id
);

export interface MainModulePreset {
  id: string;
  label: string;
  subtitle: string;
  modules: NavSection[];
}

export const MAIN_MODULE_PRESETS: MainModulePreset[] = [
  {
    id: 'all',
    label: 'All Modules',
    subtitle: 'Full app visible',
    modules: [...ALL_MAIN_MODULE_IDS],
  },
  {
    id: 'pure_study',
    label: 'Pure Study',
    subtitle: 'Attendance, Focus, Plan, PDF',
    modules: [
      'dashboard',
      'attendance',
      'focus',
      'study-plan',
      'timetable',
      'pdf',
      'settings',
    ],
  },
  {
    id: 'exam_omr',
    label: 'Exam + OMR',
    subtitle: 'Focus, Speed Math, OMR, PDF, Stats',
    modules: [
      'dashboard',
      'focus',
      'attendance',
      'calc-speed',
      'omr',
      'analytics',
      'calculator',
      'pdf',
      'settings',
    ],
  },
];

export function getEnabledMainModules(
  prefs?: AppDatabaseState['preferences']
): Set<NavSection> {
  const raw = prefs?.enabledNavSections;
  if (!Array.isArray(raw) || raw.length === 0) {
    return new Set(ALL_MAIN_MODULE_IDS);
  }
  const set = new Set<NavSection>(
    raw.filter((id) => ALL_MAIN_MODULE_IDS.includes(id))
  );
  for (const locked of LOCKED_MAIN_MODULE_IDS) {
    set.add(locked);
  }
  return set;
}

export function normalizeMainModuleSelection(ids: NavSection[]): NavSection[] {
  const set = new Set<NavSection>(ids);
  for (const locked of LOCKED_MAIN_MODULE_IDS) {
    set.add(locked);
  }
  return ALL_MAIN_MODULE_IDS.filter((id) => set.has(id));
}

export function toggleMainModule(
  prefs: AppDatabaseState['preferences'] | undefined,
  sectionId: NavSection
): NavSection[] {
  const current = getEnabledMainModules(prefs);
  if (LOCKED_MAIN_MODULE_IDS.includes(sectionId)) {
    return ALL_MAIN_MODULE_IDS.filter((id) => current.has(id));
  }
  if (current.has(sectionId)) {
    current.delete(sectionId);
  } else {
    current.add(sectionId);
  }
  return normalizeMainModuleSelection(Array.from(current));
}
