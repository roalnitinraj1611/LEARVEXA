import { PDFDocument, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import {
  StudyPlan,
  StudyPlanDay,
  StudyPlanDurationPreset,
  StudyPlanSubjectConfig,
  StudyPlanTask,
  StudyPlanTaskPriority,
  StudyPlanTaskType,
  StudyPlanWeeklyReview,
} from './types';

export const SUBJECT_COLOR_PALETTE = [
  '#00D68F',
  '#438BFF',
  '#06B6D4',
  '#F59E0B',
  '#A855F7',
  '#F43F5E',
  '#10B981',
  '#6366F1',
];

export function addDaysToDateStr(baseDateStr: string, offsetDays: number): string {
  const parts = baseDateStr.split('-').map(Number);
  const d =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDayHeaderDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function summarizeDayTarget(tasks: StudyPlanTask[]): string {
  if (tasks.length === 0) return 'No subjects set yet';
  const uniqueNames = Array.from(new Set(tasks.map((t) => t.subjectName)));
  if (uniqueNames.length === 1) return uniqueNames[0];
  if (uniqueNames.length === 2) return `${uniqueNames[0]} & ${uniqueNames[1]}`;
  return `${uniqueNames.slice(0, -1).join(', ')} & ${uniqueNames[uniqueNames.length - 1]}`;
}

export function createDefaultWeeklyReviews(totalDays: number): StudyPlanWeeklyReview[] {
  const weeks = Math.max(1, Math.ceil(totalDays / 7));
  const nowIso = new Date().toISOString();
  return Array.from({ length: weeks }, (_, idx) => ({
    weekNumber: idx + 1,
    confidenceRating: 3,
    keyWins: '',
    bottlenecks: '',
    nextWeekFocus: '',
    updatedAt: nowIso,
  }));
}

export interface CreatePlanInput {
  title: string;
  examGoal: string;
  durationPreset: StudyPlanDurationPreset;
  totalDays: number;
  startDate: string;
  dailyStudyHours: number;
  subjects: StudyPlanSubjectConfig[];
  syllabusTopics?: string;
}

function getPhaseForDay(dayNumber: number, totalDays: number): string {
  const progress = dayNumber / Math.max(1, totalDays);
  if (totalDays >= 14 && dayNumber % 7 === 0) return 'Weekly Consolidation & Test';
  if (progress <= 0.45) return 'Foundation & Core Concepts';
  if (progress <= 0.78) return 'Guided Practice & Problem Solving';
  if (progress <= 0.92) return 'High-Yield Revision';
  return 'Mock Tests & Final Polish';
}

export function generateStructuredStudyPlan(
  input: CreatePlanInput,
  source: 'manual' | 'template' = 'template'
): StudyPlan {
  const clampedDays = Math.max(1, Math.min(365, Math.round(input.totalDays)));
  const dailyHours = Math.max(1, Math.min(16, Number(input.dailyStudyHours) || 6));
  const totalDailyMinutes = Math.round(dailyHours * 60);

  const validSubjects: StudyPlanSubjectConfig[] =
    input.subjects.length > 0
      ? input.subjects
      : [{ name: 'General Study', color: '#00D68F', weightPercent: 100 }];

  const topicLines = (input.syllabusTopics || '')
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const days: StudyPlanDay[] = [];
  const nowIso = new Date().toISOString();

  for (let i = 0; i < clampedDays; i++) {
    const dayNumber = i + 1;
    const date = addDaysToDateStr(input.startDate, i);
    const phase = getPhaseForDay(dayNumber, clampedDays);
    const isWeeklyCheckpoint = clampedDays >= 7 && dayNumber % 7 === 0;

    const tasks: StudyPlanTask[] = [];
    if (source === 'template') {
      // Pick 2 or 3 subject blocks depending on daily hours and subject count
      const blocksPerDay =
        dailyHours >= 6 && validSubjects.length >= 2
          ? Math.min(3, validSubjects.length)
          : Math.min(2, validSubjects.length);

      const minutesPerBlock = Math.max(
        30,
        Math.round(totalDailyMinutes / Math.max(1, blocksPerDay))
      );

      for (let b = 0; b < blocksPerDay; b++) {
        const sub = validSubjects[(i + b) % validSubjects.length];
        const topicHint =
          topicLines.length > 0
            ? topicLines[(i * blocksPerDay + b) % topicLines.length]
            : null;

        let taskType: StudyPlanTaskType = 'Concept';
        if (isWeeklyCheckpoint && b === blocksPerDay - 1) {
          taskType = 'Mock Test';
        } else if (phase.includes('Revision')) {
          taskType = 'Revision';
        } else if (phase.includes('Practice') || b === 1) {
          taskType = 'Practice';
        }

        const taskTitle = topicHint
          ? `${topicHint} — ${taskType} Drill`
          : isWeeklyCheckpoint && b === blocksPerDay - 1
            ? `${sub.name}: Timed Weekly Assessment & Error Log`
            : `${sub.name}: Day ${dayNumber} ${taskType} Block`;

        tasks.push({
          id: `spt_${Date.now()}_${dayNumber}_${b}_${Math.random().toString(36).slice(2, 6)}`,
          subjectName: sub.name,
          subjectColor: sub.color,
          title: taskTitle,
          taskType,
          priority: b === 0 ? 'High' : b === 1 ? 'Medium' : 'Normal',
          estimatedMinutes:
            b === blocksPerDay - 1
              ? Math.max(30, totalDailyMinutes - minutesPerBlock * (blocksPerDay - 1))
              : minutesPerBlock,
          completedMinutes: 0,
          status: 'pending',
        });
      }
    }

    const dayTarget =
      source === 'manual'
        ? 'No subjects set yet'
        : isWeeklyCheckpoint
          ? `Week ${Math.ceil(dayNumber / 7)} Review, Mock Check & Backlog Clear`
          : `${phase}: Complete ${tasks.map((t) => t.subjectName).join(' + ')}`;

    days.push({
      dayNumber,
      date,
      phase,
      dayTarget,
      targetHours: dailyHours,
      tasks,
    });
  }

  return {
    id: `plan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: input.title.trim() || `${clampedDays}-Day ${input.examGoal.trim() || 'Study'} Master Plan`,
    examGoal: input.examGoal.trim() || 'Exam Mastery',
    durationPreset: input.durationPreset,
    totalDays: clampedDays,
    startDate: input.startDate,
    dailyStudyHours: dailyHours,
    subjects: validSubjects,
    generationSource: source,
    days,
    weeklyReviews: createDefaultWeeklyReviews(clampedDays),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export interface MissedTaskEntry {
  dayNumber: number;
  date: string;
  task: StudyPlanTask;
  reason: 'explicit_missed' | 'overdue';
}

export function getOverdueOrMissedTasks(
  plan: StudyPlan,
  todayDateStr: string
): MissedTaskEntry[] {
  const result: MissedTaskEntry[] = [];
  for (const day of plan.days) {
    for (const task of day.tasks) {
      if (task.status === 'missed') {
        result.push({
          dayNumber: day.dayNumber,
          date: day.date,
          task,
          reason: 'explicit_missed',
        });
      } else if (task.status === 'pending' && day.date < todayDateStr) {
        result.push({
          dayNumber: day.dayNumber,
          date: day.date,
          task,
          reason: 'overdue',
        });
      }
    }
  }
  return result;
}

export function rescheduleSingleTask(
  plan: StudyPlan,
  fromDayNumber: number,
  taskId: string,
  toDayNumber: number
): StudyPlan {
  if (fromDayNumber === toDayNumber) {
    return {
      ...plan,
      updatedAt: new Date().toISOString(),
      days: plan.days.map((d) =>
        d.dayNumber !== fromDayNumber
          ? d
          : {
              ...d,
              tasks: d.tasks.map((t) =>
                t.id === taskId ? { ...t, status: 'pending' } : t
              ),
            }
      ),
    };
  }

  let movedTask: StudyPlanTask | null = null;
  const strippedDays = plan.days.map((day) => {
    if (day.dayNumber !== fromDayNumber) return day;
    const found = day.tasks.find((t) => t.id === taskId);
    if (found) {
      movedTask = {
        ...found,
        status: 'pending',
        rescheduledFromDay: found.rescheduledFromDay ?? fromDayNumber,
      };
    }
    return {
      ...day,
      tasks: day.tasks.filter((t) => t.id !== taskId),
    };
  });

  if (!movedTask) return plan;

  const finalDays = strippedDays.map((day) =>
    day.dayNumber === toDayNumber
      ? { ...day, tasks: [...day.tasks, movedTask as StudyPlanTask] }
      : day
  );

  return {
    ...plan,
    days: finalDays,
    updatedAt: new Date().toISOString(),
  };
}

export function autoRescheduleAllMissedTasks(
  plan: StudyPlan,
  todayDateStr: string
): { updatedPlan: StudyPlan; movedCount: number } {
  const missedEntries = getOverdueOrMissedTasks(plan, todayDateStr);
  if (missedEntries.length === 0) {
    return { updatedPlan: plan, movedCount: 0 };
  }

  const upcomingDayNumbers = plan.days
    .filter((d) => d.date >= todayDateStr)
    .map((d) => d.dayNumber);

  const candidateDays =
    upcomingDayNumbers.length > 0
      ? upcomingDayNumbers
      : [plan.days[plan.days.length - 1]?.dayNumber || 1];

  const missedIds = new Set(missedEntries.map((m) => m.task.id));

  // Remove missed/overdue tasks from their original days
  const dayLoads = new Map<number, number>();
  const cleanedDays = plan.days.map((day) => {
    const keptTasks = day.tasks.filter((t) => !missedIds.has(t.id));
    const load = keptTasks.reduce((acc, t) => acc + t.estimatedMinutes, 0);
    dayLoads.set(day.dayNumber, load);
    return { ...day, tasks: keptTasks };
  });

  // Insert each missed task into the upcoming day with the lowest current load
  const additions = new Map<number, StudyPlanTask[]>();
  for (const entry of missedEntries) {
    let bestDayNum = candidateDays[0];
    let minLoad = dayLoads.get(bestDayNum) ?? 0;
    for (const cand of candidateDays) {
      const load = dayLoads.get(cand) ?? 0;
      if (load < minLoad) {
        minLoad = load;
        bestDayNum = cand;
      }
    }
    const updatedTask: StudyPlanTask = {
      ...entry.task,
      status: 'pending',
      rescheduledFromDay: entry.task.rescheduledFromDay ?? entry.dayNumber,
    };
    additions.set(bestDayNum, [...(additions.get(bestDayNum) || []), updatedTask]);
    dayLoads.set(bestDayNum, minLoad + updatedTask.estimatedMinutes);
  }

  const finalDays = cleanedDays.map((day) => {
    const extra = additions.get(day.dayNumber);
    return extra ? { ...day, tasks: [...day.tasks, ...extra] } : day;
  });

  return {
    updatedPlan: {
      ...plan,
      days: finalDays,
      updatedAt: new Date().toISOString(),
    },
    movedCount: missedEntries.length,
  };
}

export interface StudyPlanAnalytics {
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  missedOrOverdueTasks: number;
  completionRatePercent: number;
  totalPlannedMinutes: number;
  totalCompletedMinutes: number;
  daysWithCompletedWork: number;
  currentStreakDays: number;
  subjectBreakdown: Array<{
    subjectName: string;
    color: string;
    totalTasks: number;
    completedTasks: number;
    plannedMinutes: number;
    completedMinutes: number;
    percent: number;
  }>;
  weeklyBreakdown: Array<{
    weekNumber: number;
    startDay: number;
    endDay: number;
    totalTasks: number;
    completedTasks: number;
    missedTasks: number;
    plannedMinutes: number;
    completedMinutes: number;
    percent: number;
  }>;
}

export function computeStudyPlanAnalytics(
  plan: StudyPlan,
  todayDateStr: string
): StudyPlanAnalytics {
  let totalTasks = 0;
  let completedTasks = 0;
  let pendingTasks = 0;
  let missedOrOverdueTasks = 0;
  let totalPlannedMinutes = 0;
  let totalCompletedMinutes = 0;
  let daysWithCompletedWork = 0;

  const subjectMap = new Map<
    string,
    {
      subjectName: string;
      color: string;
      totalTasks: number;
      completedTasks: number;
      plannedMinutes: number;
      completedMinutes: number;
    }
  >();

  for (const s of plan.subjects) {
    subjectMap.set(s.name, {
      subjectName: s.name,
      color: s.color,
      totalTasks: 0,
      completedTasks: 0,
      plannedMinutes: 0,
      completedMinutes: 0,
    });
  }

  const weekCount = Math.max(1, Math.ceil(plan.days.length / 7));
  const weeklyMap = new Map<
    number,
    {
      weekNumber: number;
      startDay: number;
      endDay: number;
      totalTasks: number;
      completedTasks: number;
      missedTasks: number;
      plannedMinutes: number;
      completedMinutes: number;
    }
  >();

  for (let w = 1; w <= weekCount; w++) {
    weeklyMap.set(w, {
      weekNumber: w,
      startDay: (w - 1) * 7 + 1,
      endDay: Math.min(plan.days.length, w * 7),
      totalTasks: 0,
      completedTasks: 0,
      missedTasks: 0,
      plannedMinutes: 0,
      completedMinutes: 0,
    });
  }

  for (const day of plan.days) {
    const weekNum = Math.ceil(day.dayNumber / 7);
    const weekBucket = weeklyMap.get(weekNum);
    let dayHasDone = false;

    for (const task of day.tasks) {
      totalTasks++;
      totalPlannedMinutes += task.estimatedMinutes;
      const effectiveCompletedMin =
        task.completedMinutes > 0
          ? task.completedMinutes
          : task.status === 'completed'
            ? task.estimatedMinutes
            : 0;
      totalCompletedMinutes += effectiveCompletedMin;

      const isOverdue = task.status === 'pending' && day.date < todayDateStr;
      if (task.status === 'completed') {
        completedTasks++;
        dayHasDone = true;
      } else if (task.status === 'missed' || isOverdue) {
        missedOrOverdueTasks++;
      } else {
        pendingTasks++;
      }

      const subKey = task.subjectName;
      const existingSub = subjectMap.get(subKey) || {
        subjectName: subKey,
        color: task.subjectColor || '#00D68F',
        totalTasks: 0,
        completedTasks: 0,
        plannedMinutes: 0,
        completedMinutes: 0,
      };
      existingSub.totalTasks++;
      existingSub.plannedMinutes += task.estimatedMinutes;
      existingSub.completedMinutes += effectiveCompletedMin;
      if (task.status === 'completed') existingSub.completedTasks++;
      subjectMap.set(subKey, existingSub);

      if (weekBucket) {
        weekBucket.totalTasks++;
        weekBucket.plannedMinutes += task.estimatedMinutes;
        weekBucket.completedMinutes += effectiveCompletedMin;
        if (task.status === 'completed') weekBucket.completedTasks++;
        if (task.status === 'missed' || isOverdue) weekBucket.missedTasks++;
      }
    }

    if (dayHasDone) daysWithCompletedWork++;
  }

  // Consecutive days up to today with at least 1 completed task
  const pastAndTodayDays = plan.days
    .filter((d) => d.date <= todayDateStr)
    .sort((a, b) => b.dayNumber - a.dayNumber);
  let currentStreakDays = 0;
  for (const d of pastAndTodayDays) {
    const anyDone = d.tasks.some((t) => t.status === 'completed');
    if (anyDone) {
      currentStreakDays++;
    } else if (d.date < todayDateStr) {
      break;
    }
  }

  const subjectBreakdown = Array.from(subjectMap.values()).map((s) => ({
    ...s,
    percent: s.totalTasks > 0 ? Math.round((s.completedTasks / s.totalTasks) * 100) : 0,
  }));

  const weeklyBreakdown = Array.from(weeklyMap.values()).map((w) => ({
    ...w,
    percent: w.totalTasks > 0 ? Math.round((w.completedTasks / w.totalTasks) * 100) : 0,
  }));

  return {
    totalTasks,
    completedTasks,
    pendingTasks,
    missedOrOverdueTasks,
    completionRatePercent:
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
    totalPlannedMinutes,
    totalCompletedMinutes,
    daysWithCompletedWork,
    currentStreakDays,
    subjectBreakdown,
    weeklyBreakdown,
  };
}

function sanitizePdfText(input: string): string {
  return input
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function wrapLines(text: string, maxChars: number): string[] {
  const clean = sanitizePdfText(text).trim();
  if (!clean) return [''];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function exportStudyPlanToPdf(
  plan: StudyPlan,
  todayDateStr: string
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginX = 42;
  const marginBottom = 48;
  const contentWidth = pageWidth - marginX * 2;

  const analytics = computeStudyPlanAnalytics(plan, todayDateStr);
  const pages: PDFPage[] = [];

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  pages.push(page);
  let y = pageHeight - 48;

  const ensureSpace = (needed: number) => {
    if (y - needed < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      pages.push(page);
      y = pageHeight - 48;
    }
  };

  // Header Banner
  page.drawRectangle({
    x: marginX,
    y: y - 58,
    width: contentWidth,
    height: 64,
    color: rgb(0.05, 0.08, 0.14),
  });
  page.drawText(sanitizePdfText('LEARVEXA - STUDY PLAN MASTER'), {
    x: marginX + 14,
    y: y - 16,
    size: 9,
    font: fontBold,
    color: rgb(0, 0.84, 0.56),
  });
  page.drawText(sanitizePdfText(plan.title).slice(0, 62), {
    x: marginX + 14,
    y: y - 34,
    size: 14,
    font: fontBold,
    color: rgb(0.96, 0.97, 0.98),
  });
  page.drawText(
    sanitizePdfText(
      `Goal: ${plan.examGoal}  |  ${plan.totalDays} Days (${plan.startDate} to ${addDaysToDateStr(plan.startDate, plan.totalDays - 1)})  |  ${plan.dailyStudyHours}h/day`
    ).slice(0, 95),
    {
      x: marginX + 14,
      y: y - 50,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.7, 0.76, 0.84),
    }
  );
  y -= 78;

  // Overview Stats Row
  const plannedHrs = (analytics.totalPlannedMinutes / 60).toFixed(1);
  const completedHrs = (analytics.totalCompletedMinutes / 60).toFixed(1);
  page.drawText(
    sanitizePdfText(
      `Overall Progress: ${analytics.completionRatePercent}% (${analytics.completedTasks}/${analytics.totalTasks} tasks)   |   Hours: ${completedHrs}h / ${plannedHrs}h   |   Missed/Overdue: ${analytics.missedOrOverdueTasks}`
    ),
    {
      x: marginX,
      y,
      size: 9.5,
      font: fontBold,
      color: rgb(0.08, 0.12, 0.2),
    }
  );
  y -= 18;

  // Subject Summary
  if (analytics.subjectBreakdown.length > 0) {
    ensureSpace(28);
    page.drawText('Subject Breakdown:', {
      x: marginX,
      y,
      size: 10,
      font: fontBold,
      color: rgb(0.1, 0.15, 0.25),
    });
    y -= 14;
    for (const sub of analytics.subjectBreakdown) {
      ensureSpace(14);
      const subHrs = (sub.plannedMinutes / 60).toFixed(1);
      page.drawText(
        sanitizePdfText(
          `- ${sub.subjectName}: ${sub.completedTasks}/${sub.totalTasks} tasks (${sub.percent}%) | ${subHrs}h planned`
        ),
        {
          x: marginX + 8,
          y,
          size: 8.5,
          font: fontRegular,
          color: rgb(0.22, 0.27, 0.35),
        }
      );
      y -= 12;
    }
    y -= 6;
  }

  // Weekly Reviews (only those with notes or summary)
  ensureSpace(24);
  page.drawText('Weekly Schedule & Progress:', {
    x: marginX,
    y,
    size: 10,
    font: fontBold,
    color: rgb(0.1, 0.15, 0.25),
  });
  y -= 14;
  for (const wk of analytics.weeklyBreakdown) {
    ensureSpace(16);
    const rev = plan.weeklyReviews.find((r) => r.weekNumber === wk.weekNumber);
    const wkLine = `Week ${wk.weekNumber} (Days ${wk.startDay}-${wk.endDay}): ${wk.completedTasks}/${wk.totalTasks} tasks (${wk.percent}%) | ${(wk.completedMinutes / 60).toFixed(1)}h / ${(wk.plannedMinutes / 60).toFixed(1)}h`;
    page.drawText(sanitizePdfText(wkLine), {
      x: marginX + 8,
      y,
      size: 8.5,
      font: fontBold,
      color: rgb(0.2, 0.25, 0.33),
    });
    y -= 12;
    if (rev && (rev.keyWins.trim() || rev.nextWeekFocus.trim())) {
      const notes = [
        rev.keyWins.trim() ? `Wins: ${rev.keyWins.trim()}` : '',
        rev.nextWeekFocus.trim() ? `Next Focus: ${rev.nextWeekFocus.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      for (const wrapped of wrapLines(notes, 92)) {
        ensureSpace(12);
        page.drawText(wrapped, {
          x: marginX + 16,
          y,
          size: 8,
          font: fontRegular,
          color: rgb(0.35, 0.4, 0.48),
        });
        y -= 11;
      }
    }
  }
  y -= 8;

  // Day-by-Day Roadmap
  ensureSpace(26);
  page.drawText('Day-by-Day Study Roadmap & Checklists:', {
    x: marginX,
    y,
    size: 11,
    font: fontBold,
    color: rgb(0.06, 0.1, 0.18),
  });
  y -= 16;

  for (const day of plan.days) {
    ensureSpace(34);
    page.drawLine({
      start: { x: marginX, y: y + 4 },
      end: { x: marginX + contentWidth, y: y + 4 },
      thickness: 0.5,
      color: rgb(0.84, 0.87, 0.92),
    });
    page.drawText(
      sanitizePdfText(
        `Day ${day.dayNumber} (${day.date})  -  ${day.phase}  [${day.targetHours}h target]`
      ),
      {
        x: marginX,
        y: y - 9,
        size: 9.2,
        font: fontBold,
        color: rgb(0.08, 0.12, 0.2),
      }
    );
    y -= 21;

    for (const targetLine of wrapLines(`Target: ${day.dayTarget}`, 95)) {
      ensureSpace(12);
      page.drawText(targetLine, {
        x: marginX + 8,
        y,
        size: 8.2,
        font: fontRegular,
        color: rgb(0.3, 0.35, 0.42),
      });
      y -= 11;
    }

    if (day.tasks.length === 0) {
      ensureSpace(12);
      page.drawText('No tasks added for this day yet.', {
        x: marginX + 12,
        y,
        size: 8,
        font: fontRegular,
        color: rgb(0.5, 0.55, 0.62),
      });
      y -= 12;
    } else {
      for (const t of day.tasks) {
        const marker =
          t.status === 'completed' ? '[DONE]' : t.status === 'missed' ? '[MISSED]' : '[ ]';
        const resched = t.rescheduledFromDay ? ` (Moved from Day ${t.rescheduledFromDay})` : '';
        const text = `${marker} [${t.subjectName}] ${t.title} - ${t.estimatedMinutes}m (${t.taskType}, ${t.priority})${resched}`;
        const wrapped = wrapLines(text, 92);
        for (const line of wrapped) {
          ensureSpace(12);
          page.drawText(line, {
            x: marginX + 12,
            y,
            size: 8.2,
            font: t.status === 'completed' ? fontBold : fontRegular,
            color:
              t.status === 'completed'
                ? rgb(0.02, 0.52, 0.35)
                : t.status === 'missed'
                  ? rgb(0.75, 0.18, 0.18)
                  : rgb(0.15, 0.2, 0.28),
          });
          y -= 11;
        }
      }
    }
    y -= 6;
  }

  // Page numbers
  pages.forEach((p, idx) => {
    p.drawText(`Page ${idx + 1} of ${pages.length}  -  Generated by LEARVEXA`, {
      x: marginX,
      y: 22,
      size: 8,
      font: fontRegular,
      color: rgb(0.45, 0.5, 0.58),
    });
  });

  return pdfDoc.save();
}
