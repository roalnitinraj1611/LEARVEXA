import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  AppDatabaseState,
  DisciplineWeights,
  ExamRecord,
  MockTestAttempt,
} from '../../core/types';
import {
  calculateDisciplineScore,
  formatMinutesAsHours,
} from '../../core/storage';
import {
  computeAttendanceMetrics,
  formatDurationShort,
  getDurationCategoryLabel,
  getDurationThresholdsSeconds,
} from '../../core/attendanceEngine';
import { ExamTrackerPanel } from '../exam/ExamTrackerPanel';
import { ExamFormModal } from '../exam/ExamFormModal';
import { ExamDetailsModal } from '../exam/ExamDetailsModal';
import { MockTestOmrPanel } from './MockTestOmrPanel';

interface AnalyticsViewProps {
  db: AppDatabaseState;
  initialMode?: 'discipline' | 'exam' | 'mock-test';
  initialExamTab?: 'upcoming' | 'history';
  onUpdateWeights: (weights: DisciplineWeights) => void;
  onSaveExam: (exam: ExamRecord) => void;
  onDeleteExam: (examId: string) => void;
  onSaveMockTest: (attempt: MockTestAttempt) => void;
  onDeleteMockTest: (attemptId: string) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  db,
  initialMode = 'discipline',
  initialExamTab = 'upcoming',
  onUpdateWeights,
  onSaveExam,
  onDeleteExam,
  onSaveMockTest,
  onDeleteMockTest,
}) => {
  const [mode, setMode] = useState<'discipline' | 'exam' | 'mock-test'>(initialMode);
  const [reportWindow, setReportWindow] = useState<'daily' | 'weekly' | 'monthly'>(
    'weekly'
  );
  const [examFormOpen, setExamFormOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamRecord | null>(null);
  const [detailsExam, setDetailsExam] = useState<ExamRecord | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const includeSample = db.preferences.showSampleBaseline;
  const records = includeSample
    ? db.analyticsRecords
    : db.analyticsRecords.filter((r) => !r.isSampleData);
  const sessions = includeSample
    ? db.focusSessions
    : db.focusSessions.filter((s) => !s.isSampleData);

  const slicedRecords =
    reportWindow === 'daily'
      ? records.slice(-1)
      : reportWindow === 'weekly'
      ? records.slice(-7)
      : records.slice(-30);

  const totalMinutes = slicedRecords.reduce((sum, r) => sum + r.studyMinutes, 0);
  const completedSessions = slicedRecords.reduce(
    (sum, r) => sum + r.completedSessions,
    0
  );
  const interruptedSessions = slicedRecords.reduce(
    (sum, r) => sum + r.interruptedSessions,
    0
  );
  const pdfPagesRead = slicedRecords.reduce((sum, r) => sum + r.pdfPagesRead, 0);
  const alarmsCompleted = slicedRecords.reduce(
    (sum, r) => sum + r.alarmsCompleted,
    0
  );

  const discipline = calculateDisciplineScore(
    db.analyticsRecords,
    db.focusSessions,
    db.profile.dailyStudyTargetMinutes,
    db.disciplineWeights,
    includeSample
  );

  const attendanceMetrics = computeAttendanceMetrics(
    db.libraryAttendance,
    db.attendanceSettings,
    Date.now()
  );

  // Subject-wise study time
  const knownSubjectIds = new Set(db.subjects.map((s) => s.id));
  const generalMinutes = sessions
    .filter((s) => !knownSubjectIds.has(s.subjectId))
    .reduce((acc, s) => acc + s.actualMinutes, 0);

  const subjectTotals = [
    ...db.subjects.map((sub) => {
      const mins = sessions
        .filter((s) => s.subjectId === sub.id)
        .reduce((acc, s) => acc + s.actualMinutes, 0);
      return { subject: sub, minutes: mins };
    }),
    ...(generalMinutes > 0 || db.subjects.length === 0
      ? [
          {
            subject: {
              id: 'general',
              name: 'General Study',
              code: 'GEN',
              accentColor: '#00D68F',
              weeklyTargetHours: 10,
            },
            minutes: generalMinutes,
          },
        ]
      : []),
  ];
  const maxSubjectMins = Math.max(60, ...subjectTotals.map((s) => s.minutes));

  const w = db.disciplineWeights;
  const weightSum =
    w.focusConsistency + w.targetCompletion + w.alarmDiscipline + w.readingProgress;

  const handleExportStudyCsv = () => {
    const csvCell = (val: string | number) => {
      const s = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows: Array<Array<string | number>> = [
      ['LEARVEXA Study Report', reportWindow.toUpperCase()],
      ['Generated On', new Date().toLocaleDateString()],
      ['Discipline Score', `${discipline.totalScore}/100`],
      ['Total Study Minutes', totalMinutes],
      ['Total Study Hours', (totalMinutes / 60).toFixed(2)],
      ['Completed Focus Sessions', completedSessions],
      ['Interrupted Focus Sessions', interruptedSessions],
      ['PDF Pages Read', pdfPagesRead],
      ['Smart Alarms Completed', alarmsCompleted],
      ['Library Attendance Days', attendanceMetrics.totalPresentDays],
      [],
      ['Subject', 'Minutes Logged', 'Hours Logged'],
      ...subjectTotals.map((s) => [
        s.subject.name,
        s.minutes,
        (s.minutes / 60).toFixed(2),
      ]),
    ];
    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `learvexa-study-report-${reportWindow}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F7F7]">
            {mode === 'exam'
              ? 'Exam Tracker & Countdown'
              : mode === 'mock-test'
              ? 'Mock Test & OMR Tracker'
              : 'Analytics & Discipline Tracker'}
          </h1>
          <p className="mt-1 text-sm text-[#929B9B]">
            {mode === 'exam'
              ? 'Manage upcoming exams, dates, boards, and exam history.'
              : mode === 'mock-test'
              ? 'Run timed offline OMR tests with automatic negative marking and accuracy history.'
              : includeSample
              ? 'Activity summary'
              : 'Your study & focus progress.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto max-w-full">
          <div className="inline-flex items-center p-1 rounded-xl bg-[#121719] border border-white/[0.08] h-10 overflow-x-auto no-scrollbar max-w-full">
            <button
              type="button"
              onClick={() => setMode('discipline')}
              className={`h-full px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                mode === 'discipline'
                  ? 'bg-[#00D68F] text-[#050607] font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              Study Analytics
            </button>
            <button
              type="button"
              onClick={() => setMode('exam')}
              className={`h-full px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                mode === 'exam'
                  ? 'bg-[#438BFF] text-white font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              Exam Tracker ({(db.exams || []).length})
            </button>
            <button
              type="button"
              onClick={() => setMode('mock-test')}
              className={`h-full px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                mode === 'mock-test'
                  ? 'bg-[#00D68F] text-[#050607] font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              Mock &amp; OMR ({(db.mockTests || []).length})
            </button>
          </div>

          {mode === 'discipline' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center p-1 rounded-xl bg-[#121719] border border-white/[0.08] h-10">
                {(['daily', 'weekly', 'monthly'] as const).map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => setReportWindow(period)}
                    className={`h-full px-3 rounded-lg text-xs font-medium capitalize transition-colors ${
                      reportWindow === period
                        ? 'bg-[#00D68F] text-[#050607] font-semibold'
                        : 'text-[#929B9B] hover:text-[#F5F7F7]'
                    }`}
                  >
                    {period}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleExportStudyCsv}
                className="h-10 px-3.5 rounded-xl bg-[#121719] border border-white/[0.08] hover:border-[#00D68F]/50 text-xs font-semibold text-[#F5F7F7] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                title="Export real study stats as CSV"
              >
                <Download className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
                <span>Report CSV</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {mode === 'mock-test' ? (
        <MockTestOmrPanel
          mockTests={db.mockTests || []}
          exams={db.exams || []}
          subjects={db.subjects}
          onSaveMockTest={onSaveMockTest}
          onDeleteMockTest={onDeleteMockTest}
        />
      ) : mode === 'exam' ? (
        <>
          <ExamTrackerPanel
            exams={db.exams || []}
            initialTab={initialExamTab}
            onAddExam={() => {
              setEditingExam(null);
              setExamFormOpen(true);
            }}
            onEditExam={(exam) => {
              setEditingExam(exam);
              setExamFormOpen(true);
            }}
            onViewDetails={(exam) => setDetailsExam(exam)}
            onMarkCompleted={(exam) =>
              onSaveExam({
                ...exam,
                status: 'Completed',
                updatedAt: new Date().toISOString(),
              })
            }
            onDeleteExam={onDeleteExam}
          />
          <ExamFormModal
            open={examFormOpen}
            initialExam={editingExam}
            onClose={() => {
              setExamFormOpen(false);
              setEditingExam(null);
            }}
            onSave={onSaveExam}
          />
          <ExamDetailsModal
            exam={detailsExam}
            now={new Date()}
            onClose={() => setDetailsExam(null)}
            onEdit={(exam) => {
              setEditingExam(exam);
              setExamFormOpen(true);
            }}
            onMarkCompleted={(exam) =>
              onSaveExam({
                ...exam,
                status: 'Completed',
                updatedAt: new Date().toISOString(),
              })
            }
            onDelete={onDeleteExam}
          />
        </>
      ) : (
        <>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5">
          <p className="text-xs text-[#929B9B]">Discipline Score</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#00D68F]">
            {discipline.hasRecordedData ? `${discipline.totalScore}/100` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-[#929B9B]">
            {discipline.streakDays} day streak
          </p>
        </div>

        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5">
          <p className="text-xs text-[#929B9B]">Study Time ({reportWindow})</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
            {formatMinutesAsHours(totalMinutes)}
          </p>
          <p className="mt-1 text-[11px] text-[#929B9B] font-mono tabular-nums">
            {slicedRecords.length} active days
          </p>
        </div>

        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5">
          <p className="text-xs text-[#929B9B]">Focus Sessions</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
            {completedSessions}
          </p>
          <p className="mt-1 text-[11px] text-[#929B9B] font-mono tabular-nums">
            {interruptedSessions} interrupted
          </p>
        </div>

        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5">
          <p className="text-xs text-[#929B9B]">PDF Pages Read</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#438BFF]">
            {pdfPagesRead}
          </p>
          <p className="mt-1 text-[11px] text-[#929B9B]">Local reader logs</p>
        </div>

        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 col-span-2 lg:col-span-1">
          <p className="text-xs text-[#929B9B]">Alarms Completed</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#F5F7F7]">
            {alarmsCompleted}
          </p>
          <p className="mt-1 text-[11px] text-[#929B9B]">Wake-up verified</p>
        </div>
      </div>

      {/* Subject Comparison & Configurable Discipline Formula */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#F5F7F7]">
            Subject-Wise Study Comparison
          </h2>
          {sessions.length === 0 ? (
            <p className="text-xs text-[#929B9B] py-6">
              No subject sessions recorded yet. Complete a Focus session to populate subject comparisons.
            </p>
          ) : (
            <div className="space-y-4">
              {subjectTotals.map(({ subject, minutes }) => {
                const pct = Math.min(100, Math.round((minutes / maxSubjectMins) * 100));
                return (
                  <div key={subject.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#F5F7F7] font-medium">
                        {subject.name}
                      </span>
                      <span className="font-mono tabular-nums text-[#929B9B]">
                        {formatMinutesAsHours(minutes)} / {subject.weeklyTargetHours}h goal
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#0D1012] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(4, pct)}%`,
                          backgroundColor: subject.accentColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Configurable Discipline Score Weights
              </h2>
              <p className="text-xs text-[#929B9B] mt-0.5">
                Adjust how each pillar shapes your Discipline Score (Total weight: {weightSum}%).
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {(
              [
                {
                  key: 'focusConsistency',
                  label: 'Focus Session Completion',
                  score: discipline.focusConsistencyScore,
                },
                {
                  key: 'targetCompletion',
                  label: 'Daily Study Target Attainment',
                  score: discipline.targetCompletionScore,
                },
                {
                  key: 'alarmDiscipline',
                  label: 'Smart Alarm Completion',
                  score: discipline.alarmDisciplineScore,
                },
                {
                  key: 'readingProgress',
                  label: 'PDF Reading Output',
                  score: discipline.readingScore,
                },
              ] as const
            ).map((metric) => (
              <div key={metric.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#F5F7F7]">{metric.label}</span>
                  <span className="font-mono tabular-nums text-[#929B9B]">
                    Subscore: {metric.score}% · Weight: {w[metric.key]}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  step={5}
                  value={w[metric.key]}
                  onChange={(e) =>
                    onUpdateWeights({
                      ...w,
                      [metric.key]: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#00D68F]"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Library Attendance & Duration Category Breakdown */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#F5F7F7]">
              Library Duration Category Analytics
            </h2>
            <p className="text-xs text-[#929B9B] mt-0.5">
              Present Days are marked immediately on check-in; duration categories track total study time spent in the library.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#00D68F]">
            {attendanceMetrics.totalPresentDays} Present Days ·{' '}
            {formatDurationShort(attendanceMetrics.totalLibrarySeconds)} total
          </span>
        </div>

        {(() => {
          const { halfDaySec, fullDaySec } = getDurationThresholdsSeconds(
            db.attendanceSettings
          );
          const halfHrs = Math.round((halfDaySec / 3600) * 10) / 10;
          const fullHrs = Math.round((fullDaySec / 3600) * 10) / 10;
          return (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-[#0D1012] border border-white/[0.06]">
                <p className="text-xs text-[#929B9B]">
                  {getDurationCategoryLabel('TIME_PASS', db.attendanceSettings)} (0–&lt;{halfHrs}h)
                </p>
                <p className="mt-1 text-xl font-bold font-mono tabular-nums text-cyan-400">
                  {attendanceMetrics.totalTimePassDays}d
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#0D1012] border border-white/[0.06]">
                <p className="text-xs text-[#929B9B]">
                  {getDurationCategoryLabel('HALF_DAY', db.attendanceSettings)} ({halfHrs}–&lt;{fullHrs}h)
                </p>
                <p className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-400">
                  {attendanceMetrics.totalHalfDays}d
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#0D1012] border border-white/[0.06]">
                <p className="text-xs text-[#929B9B]">
                  {getDurationCategoryLabel('FULL_DAY', db.attendanceSettings)} ({fullHrs}h+)
                </p>
                <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#00D68F]">
                  {attendanceMetrics.totalFullDays}d
                </p>
              </div>
            </div>
          );
        })()}
      </div>
        </>
      )}
    </div>
  );
};
