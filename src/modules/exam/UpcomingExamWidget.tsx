import React from 'react';
import {
  ArrowUpRight,
  Building2,
  Calendar,
  CalendarClock,
  Edit3,
  Eye,
  FileBadge2,
  History,
  Plus,
} from 'lucide-react';
import { ExamRecord } from '../../core/types';
import { partitionExams } from '../../core/examTracker';

interface UpcomingExamWidgetProps {
  exams: ExamRecord[];
  now: Date;
  onViewAllExams: (initialTab?: 'upcoming' | 'history') => void;
  onAddExam: () => void;
  onEditExam: (exam: ExamRecord) => void;
  onViewDetails: (exam: ExamRecord) => void;
}

export const UpcomingExamWidget: React.FC<UpcomingExamWidgetProps> = ({
  exams,
  now,
  onViewAllExams,
  onAddExam,
  onEditExam,
  onViewDetails,
}) => {
  const { upcoming, history } = partitionExams(exams, now);
  const nearest = upcoming[0] || null;
  const otherUpcoming = upcoming.slice(1);

  return (
    <section
      aria-label="Upcoming Exam"
      className="rounded-2xl bg-[#121719] border border-[#438BFF]/25 p-5 sm:p-6 space-y-4"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#438BFF]/15 border border-[#438BFF]/35 flex items-center justify-center shrink-0">
            <CalendarClock className="w-4 h-4 text-[#438BFF]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold tracking-wide text-[#F5F7F7] uppercase">
                UPCOMING EXAM
              </h2>
              {upcoming.length > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-[#00D68F] font-semibold">
                  {upcoming.length} active
                </span>
              )}
            </div>
            <p className="text-xs text-[#929B9B]">
              Synced live with your Exam Tracker records
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddExam}
            className="min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:border-[#00D68F]/50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#00D68F]" />
            <span>Add Exam</span>
          </button>
          <button
            type="button"
            onClick={() => onViewAllExams('upcoming')}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#438BFF]/12 border border-[#438BFF]/30 text-xs font-semibold text-[#438BFF] hover:bg-[#438BFF]/20 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>View All Exams</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Nearest Upcoming Exam Spotlight OR Empty State */}
      {nearest ? (
        <div className="rounded-2xl bg-[#0D1012] border border-white/[0.08] p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Left: Exam Identity, Metadata & Quick Actions */}
          <div className="lg:col-span-7 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#00D68F]/15 border border-[#00D68F]/35 text-[#00D68F]">
                {nearest.exam.status}
              </span>
              <span className="text-[11px] font-mono uppercase tracking-[0.1em] text-[#929B9B]">
                Nearest Exam
              </span>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F5F7F7] break-words">
                {nearest.exam.examName}
              </h3>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#929B9B]">
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#438BFF] shrink-0" />
                  <span>
                    {nearest.exam.organization || 'Board / Organization not set'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FileBadge2 className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
                  <span>
                    {nearest.exam.postName || 'Post not specified'}
                  </span>
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5F7F7] pt-0.5">
                <Calendar className="w-3.5 h-3.5 text-[#438BFF] shrink-0" />
                <span className="font-mono tabular-nums">
                  {nearest.countdown.formattedDate}
                </span>
                {nearest.exam.examTime && (
                  <span className="text-[#929B9B] font-mono tabular-nums">
                    · {nearest.exam.examTime}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onViewDetails(nearest.exam)}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold hover:bg-[#00C07F] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Quick View Details</span>
              </button>

              <button
                type="button"
                onClick={() => onEditExam(nearest.exam)}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:border-[#438BFF]/50 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#438BFF]" />
                <span>Edit Exam</span>
              </button>
            </div>
          </div>

          {/* Right: Prominent Live Remaining Days Countdown */}
          <div className="lg:col-span-5 rounded-xl bg-[#121719] border border-[#00D68F]/30 p-4 sm:p-5 flex flex-col items-start sm:items-center justify-center text-left sm:text-center gap-1">
            <div className="text-xs font-bold tracking-wide uppercase text-[#F5F7F7] truncate max-w-full">
              {nearest.exam.examName}
            </div>
            <div className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#929B9B]">
              {nearest.countdown.eyebrow}
            </div>
            <div
              className={`font-mono font-bold tabular-nums tracking-tight leading-none py-1 ${
                nearest.countdown.isToday
                  ? 'text-3xl sm:text-4xl text-[#00D68F]'
                  : 'text-4xl sm:text-5xl text-[#00D68F]'
              }`}
            >
              {nearest.countdown.countText}{' '}
              {nearest.countdown.unitText && (
                <span className="text-xl sm:text-2xl font-bold">
                  {nearest.countdown.unitText}
                </span>
              )}
            </div>
            <div className="text-xs font-mono tabular-nums text-[#929B9B]">
              Exam Date: {nearest.countdown.shortDate}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#0D1012] border border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-semibold text-[#F5F7F7]">
              No Upcoming Exam Scheduled
            </h3>
            <p className="text-xs text-[#929B9B]">
              Save your target examination date, board, and post name to track a live daily countdown here.
            </p>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => onViewAllExams('history')}
                className="pt-1 text-xs font-medium text-[#438BFF] hover:underline inline-flex items-center gap-1"
              >
                <History className="w-3.5 h-3.5" />
                View {history.length} past exam{history.length === 1 ? '' : 's'} in Exam History
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onAddExam}
            className="min-h-[44px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold hover:bg-[#00C07F] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Add Your First Exam</span>
          </button>
        </div>
      )}

      {/* Horizontal Scrollable Cards for Additional Upcoming Exams */}
      {otherUpcoming.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[#929B9B]">
            <span className="font-medium">
              Next in Queue ({otherUpcoming.length} more upcoming)
            </span>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => onViewAllExams('history')}
                className="text-xs text-[#438BFF] hover:underline inline-flex items-center gap-1"
              >
                <History className="w-3 h-3" />
                {history.length} in History
              </button>
            )}
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1 snap-x">
            {otherUpcoming.map(({ exam, countdown }) => (
              <div
                key={exam.id}
                className="min-w-[250px] max-w-[290px] shrink-0 snap-start rounded-xl bg-[#0D1012] border border-white/[0.08] hover:border-[#438BFF]/40 p-3.5 flex flex-col justify-between gap-2.5 transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-[#F5F7F7] truncate">
                      {exam.examName}
                    </span>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#00D68F] shrink-0">
                      {countdown.compactText}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#929B9B] truncate">
                    {exam.organization || 'Board not set'}
                    {exam.postName ? ` · ${exam.postName}` : ''}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                    <span className="font-mono tabular-nums text-[#F5F7F7]">
                      {countdown.shortDate}
                    </span>
                    <span className="text-[#438BFF] font-medium truncate">
                      {exam.status}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => onViewDetails(exam)}
                    className="flex-1 min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.08] text-[11px] font-medium text-[#F5F7F7] hover:border-[#00D68F]/50 inline-flex items-center justify-center gap-1"
                  >
                    <Eye className="w-3 h-3 text-[#00D68F]" />
                    Details
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditExam(exam)}
                    aria-label={`Edit ${exam.examName}`}
                    className="min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.08] text-[11px] font-medium text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center justify-center gap-1"
                  >
                    <Edit3 className="w-3 h-3" />
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
