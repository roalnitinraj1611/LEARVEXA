import React, { useState } from 'react';
import {
  Plus,
  ArrowUp,
  ArrowDown,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  Bell,
  Edit3,
} from 'lucide-react';
import {
  AppDatabaseState,
  DayOfWeek,
  NavSection,
  Subject,
  TimetableEntry,
} from '../../core/types';
import { getCurrentDayOfWeek } from '../../core/storage';
import { SetupModal } from '../../components/SetupModal';

interface TimetableViewProps {
  db: AppDatabaseState;
  onSaveEntry: (entry: TimetableEntry) => void;
  onDeleteEntry: (id: string) => void;
  onReorderEntry: (id: string, direction: 'up' | 'down') => void;
  onAddSubject: (subject: Subject) => void;
  onDeleteSubject?: (subjectId: string) => void;
  onNavigate?: (section: NavSection) => void;
}

const WEEK_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const TimetableView: React.FC<TimetableViewProps> = ({
  db,
  onSaveEntry,
  onDeleteEntry,
  onReorderEntry,
  onAddSubject,
  onDeleteSubject,
  onNavigate,
}) => {
  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily');
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(getCurrentDayOfWeek());
  const [editing, setEditing] = useState<TimetableEntry | null>(null);
  const [isNewEntry, setIsNewEntry] = useState(false);
  const [entryError, setEntryError] = useState('');
  const [showSubjectForm, setShowSubjectForm] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubHours, setNewSubHours] = useState(6);

  const openNewEntry = () => {
    const pref = db.preferences.defaultSubjectId;
    const defaultSub =
      pref === 'general'
        ? 'general'
        : pref && db.subjects.some((s) => s.id === pref)
        ? pref
        : db.subjects[0]?.id || 'general';
    setEntryError('');
    setIsNewEntry(true);
    setEditing({
      id: `tt_${Date.now()}`,
      subjectId: defaultSub,
      title: '',
      dayOfWeek: viewMode === 'daily' ? 'Daily' : selectedDay,
      startTime: '17:00',
      endTime: '18:30',
      breakMinutes: 15,
      studyTarget: '',
      revisionReminder: true,
      sessionNotification: true,
      autoFocusLock: false,
      status: 'pending',
      orderIndex: db.timetable.length,
    });
  };

  const sortedEntries = [...db.timetable].sort((a, b) => a.orderIndex - b.orderIndex);
  const dailyEntries = sortedEntries.filter(
    (e) => e.dayOfWeek === 'Daily' || e.dayOfWeek === selectedDay
  );

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim()) return;
    onAddSubject({
      id: `sub_${Date.now()}`,
      name: newSubName.trim(),
      code: newSubCode.trim().toUpperCase() || 'SUB-101',
      accentColor: '#00D68F',
      weeklyTargetHours: newSubHours,
    });
    setNewSubName('');
    setNewSubCode('');
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
        <h1 className="text-2xl font-semibold text-[#F5F7F7]">Timetable</h1>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowSubjectForm(!showSubjectForm)}
            className="h-10 px-3.5 rounded-xl bg-[#121719] border border-white/[0.08] text-xs font-medium text-[#F5F7F7] hover:bg-[#171D20] whitespace-nowrap"
          >
            Subjects ({db.subjects.length})
          </button>
          <button
            type="button"
            onClick={openNewEntry}
            className="h-10 px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold hover:bg-[#00C07F] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Study Block</span>
          </button>
        </div>
      </div>

      {/* Subjects Manager Popup */}
      <SetupModal
        open={showSubjectForm}
        title="Manage Study Subjects"
        subtitle={`${db.subjects.length} subjects saved`}
        onClose={() => setShowSubjectForm(false)}
        maxWidthClass="max-w-lg"
        onSubmit={handleCreateSubject}
        footer={
          <div className="flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setShowSubjectForm(false)}
              className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
            >
              Done
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Subject
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={newSubName}
            onChange={(e) => setNewSubName(e.target.value)}
            placeholder="Subject name (e.g., Linear Algebra)"
            className="min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
          />
          <input
            type="text"
            value={newSubCode}
            onChange={(e) => setNewSubCode(e.target.value)}
            placeholder="Code (e.g., MA-204)"
            className="min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={60}
            value={newSubHours}
            onChange={(e) => setNewSubHours(Number(e.target.value))}
            className="w-24 min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
          />
          <span className="text-xs text-[#929B9B]">weekly target hours</span>
        </div>

        {db.subjects.length > 0 && (
          <div className="pt-3 border-t border-white/[0.06] flex flex-wrap gap-2">
            {db.subjects.map((sub) => (
              <div
                key={sub.id}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0D1012] border border-white/[0.08] px-3 py-1.5 text-xs text-[#F5F7F7]"
              >
                <span>{sub.name}</span>
                {onDeleteSubject && (
                  <button
                    type="button"
                    onClick={() => onDeleteSubject(sub.id)}
                    className="text-[#929B9B] hover:text-rose-400"
                    aria-label={`Delete ${sub.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </SetupModal>

      {/* Timetable Entry Add/Edit Popup */}
      <SetupModal
        open={Boolean(editing)}
        title={isNewEntry ? 'Add Study Block' : 'Edit Study Block'}
        onClose={() => {
          setEntryError('');
          setEditing(null);
        }}
        maxWidthClass="max-w-xl"
        footer={
          editing ? (
            <div className="space-y-2">
              {entryError && (
                <p className="text-xs text-red-400">{entryError}</p>
              )}
              <div className="flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setEntryError('');
                    setEditing(null);
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!editing.title.trim()) {
                      setEntryError('Please enter a session title.');
                      return;
                    }
                    setEntryError('');
                    onSaveEntry({ ...editing, isSampleData: false });
                    setEditing(null);
                  }}
                  className="min-h-[42px] flex-1 sm:flex-none px-6 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
                >
                  Save Block
                </button>
              </div>
            </div>
          ) : null
        }
      >
        {editing && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#929B9B] mb-1">Subject</label>
                <select
                  value={editing.subjectId}
                  onChange={(e) =>
                    setEditing({ ...editing, subjectId: e.target.value })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                >
                  <option value="general">General Study</option>
                  {db.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#929B9B] mb-1">Session Title</label>
                <input
                  type="text"
                  value={editing.title}
                  onChange={(e) => {
                    setEntryError('');
                    setEditing({ ...editing, title: e.target.value });
                  }}
                  placeholder="e.g., Sorting & Binary Search"
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#929B9B] mb-1">Schedule Cadence</label>
                <select
                  value={editing.dayOfWeek}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      dayOfWeek: e.target.value as TimetableEntry['dayOfWeek'],
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                >
                  <option value="Daily">Daily</option>
                  {WEEK_DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#929B9B] mb-1">
                  Break Duration (mins)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={editing.breakMinutes}
                  onChange={(e) =>
                    setEditing({ ...editing, breakMinutes: Number(e.target.value) })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#929B9B] mb-1">Start Time</label>
                <input
                  type="time"
                  value={editing.startTime}
                  onChange={(e) =>
                    setEditing({ ...editing, startTime: e.target.value })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#929B9B] mb-1">End Time</label>
                <input
                  type="time"
                  value={editing.endTime}
                  onChange={(e) =>
                    setEditing({ ...editing, endTime: e.target.value })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#929B9B] mb-1">Study Target</label>
              <input
                type="text"
                value={editing.studyTarget}
                onChange={(e) =>
                  setEditing({ ...editing, studyTarget: e.target.value })
                }
                placeholder="Specific measurable goal for this block"
                className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#F5F7F7]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.revisionReminder}
                  onChange={(e) =>
                    setEditing({ ...editing, revisionReminder: e.target.checked })
                  }
                  className="accent-[#00D68F]"
                />
                Revision Reminder
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.sessionNotification}
                  onChange={(e) =>
                    setEditing({ ...editing, sessionNotification: e.target.checked })
                  }
                  className="accent-[#00D68F]"
                />
                Session Notification
              </label>
              <label className="flex items-center gap-2 text-[#00D68F] font-medium">
                <input
                  type="checkbox"
                  checked={Boolean(editing.autoFocusLock)}
                  onChange={(e) =>
                    setEditing({ ...editing, autoFocusLock: e.target.checked })
                  }
                  className="accent-[#00D68F]"
                />
                Auto-Lock App at Start Time
              </label>
            </div>
          </>
        )}
      </SetupModal>

      {/* View Switcher & Day Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[#121719] border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setViewMode('daily')}
            className={`min-h-[36px] px-4 rounded-lg text-xs font-medium transition-colors ${
              viewMode === 'daily'
                ? 'bg-[#00D68F] text-[#050607]'
                : 'text-[#929B9B] hover:text-[#F5F7F7]'
            }`}
          >
            Daily Schedule
          </button>
          <button
            type="button"
            onClick={() => setViewMode('weekly')}
            className={`min-h-[36px] px-4 rounded-lg text-xs font-medium transition-colors ${
              viewMode === 'weekly'
                ? 'bg-[#00D68F] text-[#050607]'
                : 'text-[#929B9B] hover:text-[#F5F7F7]'
            }`}
          >
            Weekly Calendar
          </button>
        </div>

        {viewMode === 'daily' && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full pb-0.5">
            {WEEK_DAYS.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(day)}
                className={`min-h-[42px] px-3.5 rounded-xl text-xs font-medium border shrink-0 active:scale-95 transition-transform ${
                  selectedDay === day
                    ? 'bg-[#438BFF]/15 border-[#438BFF] text-[#438BFF]'
                    : 'bg-[#121719] border-white/[0.08] text-[#929B9B]'
                }`}
              >
                {day}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Daily Schedule View */}
      {viewMode === 'daily' ? (
        <div className="space-y-3">
          {dailyEntries.length === 0 ? (
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-8 text-center text-sm text-[#929B9B]">
              No study blocks scheduled for {selectedDay}.
            </div>
          ) : (
            dailyEntries.map((entry, idx) => {
              const sub = db.subjects.find((s) => s.id === entry.subjectId);
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#929B9B]">
                      <span className="font-mono tabular-nums text-[#F5F7F7] font-medium">
                        {entry.startTime} – {entry.endTime}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#00D68F] font-medium">
                        {sub?.name || 'General Study'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.breakMinutes}m break</span>
                      {entry.revisionReminder && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#438BFF]">
                            <Bell className="w-3 h-3" />
                            Revision reminder
                          </span>
                        </>
                      )}
                      {entry.autoFocusLock && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#00D68F] font-medium">
                            Auto-Lock Armed
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-[#F5F7F7]">
                      {entry.title}
                    </h3>
                    <p className="text-xs text-[#929B9B]">{entry.studyTarget}</p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onSaveEntry({
                          ...entry,
                          status:
                            entry.status === 'completed' ? 'pending' : 'completed',
                        })
                      }
                      className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 active:scale-95 transition-transform ${
                        entry.status === 'completed'
                          ? 'bg-[#00D68F]/15 border-[#00D68F]/50 text-[#00D68F]'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {entry.status === 'completed' ? 'Completed' : 'Mark Done'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onSaveEntry({
                          ...entry,
                          status: entry.status === 'missed' ? 'pending' : 'missed',
                        })
                      }
                      className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 active:scale-95 transition-transform ${
                        entry.status === 'missed'
                          ? 'bg-red-500/15 border-red-500/40 text-red-400'
                          : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B] hover:text-red-400'
                      }`}
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Missed
                    </button>

                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onReorderEntry(entry.id, 'up')}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#929B9B] disabled:opacity-30 active:scale-95 transition-transform"
                      aria-label="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === dailyEntries.length - 1}
                      onClick={() => onReorderEntry(entry.id, 'down')}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#929B9B] disabled:opacity-30 active:scale-95 transition-transform"
                      aria-label="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEntryError('');
                        setIsNewEntry(false);
                        setEditing(entry);
                      }}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7] active:scale-95 transition-transform"
                      aria-label="Edit block"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-red-400 active:scale-95 transition-transform"
                      aria-label="Delete block"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* Weekly Calendar View */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {WEEK_DAYS.map((day) => {
            const entriesForDay = sortedEntries.filter(
              (e) => e.dayOfWeek === 'Daily' || e.dayOfWeek === day
            );
            return (
              <div
                key={day}
                className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
                  <span className="text-xs font-semibold text-[#F5F7F7]">{day}</span>
                  <span className="text-[11px] font-mono text-[#929B9B]">
                    {entriesForDay.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {entriesForDay.map((entry) => {
                    const sub = db.subjects.find((s) => s.id === entry.subjectId);
                    return (
                      <div
                        key={`${day}_${entry.id}`}
                        className="rounded-xl bg-[#0D1012] p-2.5 space-y-1"
                      >
                        <div className="flex items-center gap-1 text-[10px] font-mono tabular-nums text-[#00D68F]">
                          <Clock className="w-3 h-3" />
                          {entry.startTime}
                        </div>
                        <p className="text-xs font-medium text-[#F5F7F7] leading-snug">
                          {entry.title}
                        </p>
                        <p className="text-[10px] text-[#929B9B] truncate">
                          {sub?.name || 'General Study'} · {entry.status}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
