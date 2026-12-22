import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock, X } from 'lucide-react';
import { ExamRecord, ExamStatus } from '../../core/types';
import { EXAM_STATUS_OPTIONS } from '../../core/examTracker';

interface ExamFormModalProps {
  open: boolean;
  initialExam: ExamRecord | null;
  onClose: () => void;
  onSave: (exam: ExamRecord) => void;
}

export const ExamFormModal: React.FC<ExamFormModalProps> = ({
  open,
  initialExam,
  onClose,
  onSave,
}) => {
  const [examName, setExamName] = useState('');
  const [organization, setOrganization] = useState('');
  const [postName, setPostName] = useState('');
  const [examDate, setExamDate] = useState('');
  const [examTime, setExamTime] = useState('');
  const [status, setStatus] = useState<ExamStatus>('Scheduled');
  const [applicationNumber, setApplicationNumber] = useState('');
  const [examCenter, setExamCenter] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialExam) {
      setExamName(initialExam.examName);
      setOrganization(initialExam.organization);
      setPostName(initialExam.postName);
      setExamDate(initialExam.examDate);
      setExamTime(initialExam.examTime || '');
      setStatus(initialExam.status);
      setApplicationNumber(initialExam.applicationNumber || '');
      setExamCenter(initialExam.examCenter || '');
      setNotes(initialExam.notes || '');
    } else {
      setExamName('');
      setOrganization('');
      setPostName('');
      setExamDate('');
      setExamTime('');
      setStatus('Scheduled');
      setApplicationNumber('');
      setExamCenter('');
      setNotes('');
    }
  }, [open, initialExam]);

  if (!open || typeof document === 'undefined') return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examName.trim()) {
      setError('Please enter the examination name.');
      return;
    }
    if (!examDate) {
      setError('Please select the exact examination date.');
      return;
    }

    const nowIso = new Date().toISOString();
    onSave({
      id: initialExam?.id || `exam_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      examName: examName.trim(),
      organization: organization.trim(),
      postName: postName.trim(),
      examDate,
      examTime: examTime.trim() || undefined,
      status,
      applicationNumber: applicationNumber.trim() || undefined,
      examCenter: examCenter.trim() || undefined,
      notes: notes.trim() || undefined,
      createdAt: initialExam?.createdAt || nowIso,
      updatedAt: nowIso,
    });
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-form-title"
    >
      <div className="w-full sm:max-w-xl max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#121719] border border-white/[0.1] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-5 shadow-2xl">
        <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto -mt-1 mb-1" />
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#438BFF]/12 border border-[#438BFF]/30 flex items-center justify-center">
              <CalendarClock className="w-4 h-4 text-[#438BFF]" />
            </div>
            <div>
              <h2
                id="exam-form-title"
                className="text-base font-semibold text-[#F5F7F7]"
              >
                {initialExam ? 'Edit Exam Details' : 'Add Exam'}
              </h2>
              <p className="text-xs text-[#929B9B]">
                Countdown updates automatically from your exact exam date.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exam form"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-400">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Exam Name *
              </label>
              <input
                type="text"
                value={examName}
                onChange={(e) => setExamName(e.target.value)}
                placeholder="Enter official exam name"
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Organization / Board
              </label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="Conducting board or commission"
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Post Name
              </label>
              <input
                type="text"
                value={postName}
                onChange={(e) => setPostName(e.target.value)}
                placeholder="Applied post or cadre"
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Exact Exam Date *
              </label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm font-mono text-[#F5F7F7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Exam Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ExamStatus)}
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7]"
              >
                {EXAM_STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Reporting / Shift Time (Optional)
              </label>
              <input
                type="time"
                value={examTime}
                onChange={(e) => setExamTime(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm font-mono text-[#F5F7F7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Roll / Application No. (Optional)
              </label>
              <input
                type="text"
                value={applicationNumber}
                onChange={(e) => setApplicationNumber(e.target.value)}
                placeholder="Registration or roll number"
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm font-mono text-[#F5F7F7]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Exam Center / City (Optional)
              </label>
              <input
                type="text"
                value={examCenter}
                onChange={(e) => setExamCenter(e.target.value)}
                placeholder="City or allotted exam venue"
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 text-sm text-[#F5F7F7]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#929B9B] mb-1.5">
                Preparation Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Syllabus stage, admit card instructions, documents to carry..."
                className="w-full rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 py-2.5 text-sm text-[#F5F7F7]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-bold hover:bg-[#00C07F]"
            >
              {initialExam ? 'Save Changes' : 'Save Exam'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
