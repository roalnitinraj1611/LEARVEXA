import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Flame,
  Pencil,
  Plus,
  Sunrise,
  Trash2,
} from 'lucide-react';
import { MorningMissionDayLog, MorningMissionTask } from '../../core/types';
import { getTodayDateStr } from '../../core/storage';
import { SetupModal } from '../../components/SetupModal';

interface MorningMissionPanelProps {
  tasks: MorningMissionTask[];
  logs: MorningMissionDayLog[];
  onSaveTasks: (tasks: MorningMissionTask[]) => void;
  onToggleTaskToday: (taskId: string) => void;
}

export const MorningMissionPanel: React.FC<MorningMissionPanelProps> = ({
  tasks,
  logs,
  onSaveTasks,
  onToggleTaskToday,
}) => {
  const todayKey = getTodayDateStr();
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [timeDraft, setTimeDraft] = useState('05:15');
  const [noteDraft, setNoteDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const todayCompletedSet = useMemo(() => {
    const rec = logs.find((l) => l.date === todayKey);
    return new Set(rec?.completedTaskIds || []);
  }, [logs, todayKey]);

  const completedCount = tasks.filter((t) => todayCompletedSet.has(t.id)).length;
  const pct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const taskIdSet = useMemo(() => new Set(tasks.map((t) => t.id)), [tasks]);

  const missionStreak = useMemo(() => {
    if (tasks.length === 0 || logs.length === 0) return 0;
    const byDate = new Map(logs.map((l) => [l.date, l.completedTaskIds]));
    const countValid = (ids: string[]) => ids.filter((id) => taskIdSet.has(id)).length;
    const toLocalKey = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
    const todayRec = byDate.get(todayKey);
    const startOffset = todayRec && countValid(todayRec) >= tasks.length ? 0 : 1;
    let streak = 0;
    const now = new Date();
    for (let i = startOffset; i < 365; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const done = byDate.get(toLocalKey(d)) || [];
      if (countValid(done) >= tasks.length && tasks.length > 0) {
        streak += 1;
      } else {
        break;
      }
    }
    return streak;
  }, [logs, tasks.length, taskIdSet, todayKey]);

  const last7Days = useMemo(() => {
    const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const byDate = new Map(logs.map((l) => [l.date, l.completedTaskIds]));
    const now = new Date();
    const out: Array<{ key: string; label: string; done: number; total: number }> = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const validDone = (byDate.get(key) || []).filter((id) => taskIdSet.has(id)).length;
      out.push({
        key,
        label: labels[d.getDay()],
        done: validDone,
        total: tasks.length,
      });
    }
    return out;
  }, [logs, tasks.length, taskIdSet]);

  const resetForm = () => {
    setTaskModalOpen(false);
    setEditingId(null);
    setTitleDraft('');
    setTimeDraft('05:15');
    setNoteDraft('');
    setErrorMsg('');
  };

  const openNewTaskModal = () => {
    setEditingId(null);
    setTitleDraft('');
    setTimeDraft('05:15');
    setNoteDraft('');
    setErrorMsg('');
    setTaskModalOpen(true);
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = titleDraft.trim();
    if (!cleanTitle) {
      setErrorMsg('Enter a task title.');
      return;
    }
    if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(timeDraft.trim())) {
      setErrorMsg('Enter a valid time (HH:MM).');
      return;
    }
    setErrorMsg('');
    if (editingId) {
      onSaveTasks(
        tasks.map((t) =>
          t.id === editingId
            ? { ...t, title: cleanTitle, timeHHMM: timeDraft.trim(), note: noteDraft.trim() || undefined }
            : t
        )
      );
    } else {
      onSaveTasks([
        ...tasks,
        {
          id: `mm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: cleanTitle,
          timeHHMM: timeDraft.trim(),
          note: noteDraft.trim() || undefined,
        },
      ]);
    }
    resetForm();
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= tasks.length) return;
    const copy = [...tasks];
    const [item] = copy.splice(index, 1);
    copy.splice(nextIndex, 0, item);
    onSaveTasks(copy);
  };

  const handleDelete = (taskId: string) => {
    onSaveTasks(tasks.filter((t) => t.id !== taskId));
    if (editingId === taskId) resetForm();
  };

  const handleSeedRoutine = () => {
    if (tasks.length > 0) return;
    onSaveTasks([
      { id: `mm_seed_1`, timeHHMM: '05:00', title: 'Wake Up & Drink Water', note: '250ml warm water' },
      { id: `mm_seed_2`, timeHHMM: '05:05', title: 'Light Stretch / Steps', note: '2 minutes movement' },
      { id: `mm_seed_3`, timeHHMM: '05:15', title: 'Quick Plan Review', note: 'Pick top 3 study goals' },
      { id: `mm_seed_4`, timeHHMM: '05:30', title: 'Start First Study Block', note: 'Phone away, focus on' },
    ]);
  };

  return (
    <div className="space-y-4">
      {/* Progress & Streak Card */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#00D68F]/12 border border-[#00D68F]/25 flex items-center justify-center">
              <Sunrise className="w-4 h-4 text-[#00D68F]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F5F7F7]">Morning Mission</h2>
              <p className="text-xs text-[#929B9B]">
                {completedCount}/{tasks.length} tasks done today ({pct}%)
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 py-2 text-xs">
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            <span className="font-mono font-semibold text-[#F5F7F7]">{missionStreak}d</span>
            <span className="text-[#929B9B]">streak</span>
          </div>
        </div>

        <div className="w-full h-2.5 rounded-full bg-[#0D1012] overflow-hidden">
          <div
            className="h-full bg-[#00D68F] transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {last7Days.map((day) => {
            const fullDone = day.total > 0 && day.done >= day.total;
            const partial = day.done > 0 && !fullDone;
            return (
              <div
                key={day.key}
                className={`rounded-lg border py-2 text-center ${
                  fullDone
                    ? 'bg-[#00D68F]/15 border-[#00D68F]/45 text-[#00D68F]'
                    : partial
                    ? 'bg-amber-500/12 border-amber-500/35 text-amber-300'
                    : 'bg-[#0D1012] border-white/[0.06] text-[#929B9B]'
                }`}
              >
                <div className="text-[10px] font-medium">{day.label}</div>
                <div className="text-[10px] font-mono tabular-nums mt-0.5">
                  {day.done}/{day.total}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Task List */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#F5F7F7]">Custom Routine Order</h3>
          <div className="flex items-center gap-2">
            {tasks.length === 0 && (
              <button
                type="button"
                onClick={handleSeedRoutine}
                className="min-h-[38px] px-3 rounded-xl bg-[#00D68F]/12 border border-[#00D68F]/35 text-xs font-semibold text-[#00D68F]"
              >
                Load Sample
              </button>
            )}
            <button
              type="button"
              onClick={openNewTaskModal}
              className="min-h-[38px] px-3 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Task
            </button>
          </div>
        </div>

        {tasks.length === 0 ? (
          <p className="text-xs text-[#929B9B] py-4 text-center">
            No morning mission tasks yet. Tap &ldquo;Add Task&rdquo; to create your wake-up routine.
          </p>
        ) : (
          <div className="space-y-2">
            {tasks.map((task, idx) => {
              const done = todayCompletedSet.has(task.id);
              return (
                <div
                  key={task.id}
                  className={`rounded-xl border px-3 py-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3 ${
                    done
                      ? 'bg-[#00D68F]/10 border-[#00D68F]/35'
                      : 'bg-[#0D1012] border-white/[0.08]'
                  }`}
                >
                  <button
                    type="button"
                    aria-label={done ? 'Mark incomplete' : 'Mark complete'}
                    onClick={() => onToggleTaskToday(task.id)}
                    className={`w-9 h-9 rounded-xl border shrink-0 flex items-center justify-center transition-colors ${
                      done
                        ? 'bg-[#00D68F] border-[#00D68F] text-[#050607]'
                        : 'bg-[#121719] border-white/[0.15] text-transparent'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                  </button>

                  <div className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] sm:basis-auto">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono tabular-nums font-semibold text-[#00D68F] shrink-0">
                        {task.timeHHMM}
                      </span>
                      <span
                        className={`text-sm font-medium truncate ${
                          done ? 'line-through text-[#929B9B]' : 'text-[#F5F7F7]'
                        }`}
                      >
                        {task.title}
                      </span>
                    </div>
                    {task.note && (
                      <p className="text-xs text-[#929B9B] truncate mt-0.5">{task.note}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0 ml-auto">
                    <button
                      type="button"
                      aria-label="Move up"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      className="w-8 h-8 rounded-lg bg-[#121719] border border-white/[0.08] flex items-center justify-center text-[#929B9B] disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Move down"
                      disabled={idx === tasks.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      className="w-8 h-8 rounded-lg bg-[#121719] border border-white/[0.08] flex items-center justify-center text-[#929B9B] disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Edit task"
                      onClick={() => {
                        setEditingId(task.id);
                        setTitleDraft(task.title);
                        setTimeDraft(task.timeHHMM);
                        setNoteDraft(task.note || '');
                        setErrorMsg('');
                        setTaskModalOpen(true);
                      }}
                      className="w-8 h-8 rounded-lg bg-[#121719] border border-white/[0.08] flex items-center justify-center text-[#929B9B] hover:text-[#F5F7F7]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete task"
                      onClick={() => handleDelete(task.id)}
                      className="w-8 h-8 rounded-lg bg-[#121719] border border-white/[0.08] flex items-center justify-center text-[#929B9B] hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Task Popup */}
      <SetupModal
        open={taskModalOpen}
        title={editingId ? 'Edit Mission Task' : 'Add Mission Task'}
        onClose={resetForm}
        onSubmit={handleSaveTask}
        maxWidthClass="max-w-md"
        footer={
          <div className="space-y-2">
            {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
            <div className="flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[42px] flex-1 sm:flex-none px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {editingId ? 'Save Changes' : 'Add Task'}
              </button>
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2.5">
          <div>
            <label className="block text-xs text-[#929B9B] mb-1">Time</label>
            <input
              type="time"
              value={timeDraft}
              onChange={(e) => setTimeDraft(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 text-sm font-mono text-[#F5F7F7]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929B9B] mb-1">Task Title</label>
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              placeholder="e.g. Drink water & stretch"
              className="w-full min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 text-sm text-[#F5F7F7] placeholder:text-[#929B9B]/70"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs text-[#929B9B] mb-1">Optional Note</label>
          <input
            type="text"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="e.g. 250ml warm water"
            className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.1] px-3 text-xs text-[#F5F7F7] placeholder:text-[#929B9B]/70"
          />
        </div>
      </SetupModal>
    </div>
  );
};
