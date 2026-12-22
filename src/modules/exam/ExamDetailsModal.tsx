import React from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  FileBadge2,
  MapPin,
  Trash2,
  X,
} from 'lucide-react';
import { ExamRecord } from '../../core/types';
import { getExamCountdown, isExamHistoryStatus } from '../../core/examTracker';

interface ExamDetailsModalProps {
  exam: ExamRecord | null;
  now: Date;
  onClose: () => void;
  onEdit: (exam: ExamRecord) => void;
  onMarkCompleted?: (exam: ExamRecord) => void;
  onDelete?: (examId: string) => void;
  onOpenExamTracker?: () => void;
}

export const ExamDetailsModal: React.FC<ExamDetailsModalProps> = ({
  exam,
  now,
  onClose,
  onEdit,
  onMarkCompleted,
  onDelete,
  onOpenExamTracker,
}) => {
  if (!exam || typeof document === 'undefined') return null;

  const countdown = getExamCountdown(exam.examDate, now);
  const inHistory = countdown.isExpired || isExamHistoryStatus(exam.status);

  return createPortal(
    <div
      className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-details-title"
    >
      <div className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#121719] border border-white/[0.1] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-5 shadow-2xl">
        <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto -mt-1 mb-1" />
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#438BFF]/15 border border-[#438BFF]/30 text-[#438BFF]">
                {exam.status}
              </span>
              {inHistory && (
                <span className="px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-[#0D1012] border border-white/[0.08] text-[#929B9B]">
                  Exam History
                </span>
              )}
            </div>
            <h2
              id="exam-details-title"
              className="text-lg font-bold text-[#F5F7F7] break-words"
            >
              {exam.examName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exam details"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Countdown Banner */}
        <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[#929B9B]">
              {countdown.eyebrow}
            </div>
            <div className="mt-0.5 text-2xl font-bold font-mono tabular-nums text-[#00D68F]">
              {countdown.countText} {countdown.unitText}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-[#929B9B]">Exact Exam Date</div>
            <div className="mt-0.5 text-sm font-semibold font-mono tabular-nums text-[#F5F7F7]">
              {countdown.formattedDate}
            </div>
          </div>
        </div>

        {/* Structured Details */}
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-[#0D1012] border border-white/[0.06]">
              <div className="flex items-center gap-1.5 text-[11px] text-[#929B9B]">
                <Building2 className="w-3.5 h-3.5 text-[#438BFF]" />
                Organization / Board
              </div>
              <div className="mt-1 font-medium text-[#F5F7F7]">
                {exam.organization || 'Not specified'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#0D1012] border border-white/[0.06]">
              <div className="flex items-center gap-1.5 text-[11px] text-[#929B9B]">
                <FileBadge2 className="w-3.5 h-3.5 text-[#00D68F]" />
                Post Name
              </div>
              <div className="mt-1 font-medium text-[#F5F7F7]">
                {exam.postName || 'Not specified'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#0D1012] border border-white/[0.06]">
              <div className="flex items-center gap-1.5 text-[11px] text-[#929B9B]">
                <Calendar className="w-3.5 h-3.5 text-[#438BFF]" />
                Date &amp; Shift Time
              </div>
              <div className="mt-1 font-mono text-xs font-medium text-[#F5F7F7]">
                {exam.examDate}
                {exam.examTime ? ` · ${exam.examTime}` : ''}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#0D1012] border border-white/[0.06]">
              <div className="flex items-center gap-1.5 text-[11px] text-[#929B9B]">
                <Clock className="w-3.5 h-3.5 text-[#00D68F]" />
                Roll / Application No.
              </div>
              <div className="mt-1 font-mono text-xs font-medium text-[#F5F7F7]">
                {exam.applicationNumber || 'Not added'}
              </div>
            </div>
          </div>

          {exam.examCenter && (
            <div className="p-3 rounded-xl bg-[#0D1012] border border-white/[0.06]">
              <div className="flex items-center gap-1.5 text-[11px] text-[#929B9B]">
                <MapPin className="w-3.5 h-3.5 text-[#438BFF]" />
                Exam Center / Venue
              </div>
              <div className="mt-1 text-xs font-medium text-[#F5F7F7]">
                {exam.examCenter}
              </div>
            </div>
          )}

          {exam.notes && (
            <div className="p-3 rounded-xl bg-[#0D1012] border border-white/[0.06]">
              <div className="text-[11px] text-[#929B9B]">Notes</div>
              <p className="mt-1 text-xs text-[#F5F7F7] leading-relaxed whitespace-pre-wrap">
                {exam.notes}
              </p>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(exam);
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#438BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit Exam
            </button>
            {!inHistory && onMarkCompleted && (
              <button
                type="button"
                onClick={() => {
                  onMarkCompleted(exam);
                  onClose();
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-[#00D68F]/40 text-xs font-medium text-[#00D68F] inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mark Completed
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(exam.id);
                  onClose();
                }}
                className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-red-500/30 text-xs font-medium text-red-400 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
          </div>

          {onOpenExamTracker && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenExamTracker();
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:border-white/[0.2]"
            >
              Open Exam Tracker
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
