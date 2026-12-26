import React, { useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Edit3,
  Eye,
  FileBadge2,
  History,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { ExamRecord } from '../../core/types';
import { isExamHistoryStatus, partitionExams } from '../../core/examTracker';

interface ExamTrackerPanelProps {
  exams: ExamRecord[];
  initialTab?: 'upcoming' | 'history';
  onAddExam: () => void;
  onEditExam: (exam: ExamRecord) => void;
  onViewDetails: (exam: ExamRecord) => void;
  onMarkCompleted: (exam: ExamRecord) => void;
  onDeleteExam: (examId: string) => void;
}

export const ExamTrackerPanel: React.FC<ExamTrackerPanelProps> = ({
  exams,
  initialTab = 'upcoming',
  onAddExam,
  onEditExam,
  onViewDetails,
  onMarkCompleted,
  onDeleteExam,
}) => {
  const [tab, setTab] = useState<'upcoming' | 'history'>(initialTab);
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const now = new Date(nowMs);
  const { upcoming, history } = partitionExams(exams, now);
  const activeList = tab === 'upcoming' ? upcoming : history;

  const q = search.trim().toLowerCase();
  const filtered = activeList.filter(({ exam }) => {
    if (!q) return true;
    return (
      exam.examName.toLowerCase().includes(q) ||
      exam.organization.toLowerCase().includes(q) ||
      exam.postName.toLowerCase().includes(q) ||
      exam.status.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#F5F7F7]">
              Exam Tracker &amp; History
            </h2>
            <p className="text-xs text-[#929B9B] mt-0.5">
              Nearest upcoming examinations sync live to your Home Dashboard. Expired dates automatically move into Exam History.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddExam}
            className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold hover:bg-[#00C07F] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add Exam
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
          <div className="inline-flex p-1 rounded-xl bg-[#0D1012] border border-white/[0.08] self-start">
            <button
              type="button"
              onClick={() => setTab('upcoming')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium transition-colors ${
                tab === 'upcoming'
                  ? 'bg-[#00D68F] text-[#050607] font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              Upcoming ({upcoming.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1.5 ${
                tab === 'history'
                  ? 'bg-[#438BFF] text-white font-semibold'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Exam History ({history.length})
            </button>
          </div>

          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-4 h-4 text-[#929B9B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exam, board, or post..."
              className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] pl-9 pr-3 text-xs text-[#F5F7F7]"
            />
          </div>
        </div>
      </div>

      {/* Exam List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-8 text-center space-y-3">
          <p className="text-sm text-[#929B9B]">
            {tab === 'upcoming'
              ? exams.length === 0
                ? 'No exams saved yet. Add your first examination to start tracking its countdown.'
                : 'No upcoming exams match your filter.'
              : 'No past or completed exams in Exam History yet.'}
          </p>
          {tab === 'upcoming' && (
            <button
              type="button"
              onClick={onAddExam}
              className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Your First Exam
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map(({ exam, countdown }) => {
            const autoExpired =
              countdown.isExpired && !isExamHistoryStatus(exam.status);

            return (
              <div
                key={exam.id}
                className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#438BFF]/15 border border-[#438BFF]/30 text-[#438BFF]">
                        {exam.status}
                      </span>
                      {autoExpired && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/15 border border-amber-500/30 text-amber-400">
                          Date Passed
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-[#F5F7F7] break-words">
                      {exam.examName}
                    </h3>
                    <div className="space-y-1 text-xs text-[#929B9B]">
                      <div className="flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#438BFF] shrink-0" />
                        <span className="truncate">
                          {exam.organization || 'Board not specified'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <FileBadge2 className="w-3.5 h-3.5 text-[#00D68F] shrink-0" />
                        <span className="truncate">
                          {exam.postName || 'Post not specified'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[#F5F7F7]">
                        <Calendar className="w-3.5 h-3.5 text-[#438BFF] shrink-0" />
                        <span className="font-mono tabular-nums">
                          {countdown.formattedDate}
                          {exam.examTime ? ` · ${exam.examTime}` : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 py-2.5 text-center shrink-0 min-w-[92px]">
                    <div className="text-[10px] font-semibold tracking-[0.12em] text-[#929B9B] uppercase">
                      {countdown.eyebrow}
                    </div>
                    <div
                      className={`mt-0.5 text-lg font-bold font-mono tabular-nums ${
                        countdown.isExpired
                          ? 'text-[#929B9B]'
                          : 'text-[#00D68F]'
                      }`}
                    >
                      {countdown.countText}
                    </div>
                    {countdown.unitText && (
                      <div className="text-[10px] font-mono text-[#929B9B]">
                        {countdown.unitText}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/[0.06]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onViewDetails(exam)}
                      className="min-h-[40px] sm:min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:border-[#00D68F]/50 inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#00D68F]" />
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditExam(exam)}
                      className="min-h-[40px] sm:min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:border-[#438BFF]/50 inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#438BFF]" />
                      Edit
                    </button>
                    {tab === 'upcoming' && (
                      <button
                        type="button"
                        onClick={() => onMarkCompleted(exam)}
                        className="min-h-[40px] sm:min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#00D68F] inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Complete
                      </button>
                    )}
                  </div>

                  {confirmDeleteId === exam.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteExam(exam.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-red-500 text-white text-xs font-semibold"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[40px] sm:min-h-[34px] px-2 rounded-lg bg-[#0D1012] text-xs text-[#929B9B]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(exam.id)}
                      aria-label={`Delete ${exam.examName}`}
                      className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg text-[#929B9B] hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
