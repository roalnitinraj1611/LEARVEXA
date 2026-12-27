import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
} from 'lucide-react';
import { AlarmConfiguration, AlarmHistory, DayOfWeek } from '../../core/types';
import { getAlarmCategoryLabel } from '../../core/alarmUtils';
import { getTodayDateStr } from '../../core/storage';

const DOW_LABELS: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface AlarmCalendarPanelProps {
  alarms: AlarmConfiguration[];
  history: AlarmHistory[];
  onEditAlarm: (alarm: AlarmConfiguration) => void;
  onAddAlarmForDate: (dateKey: string) => void;
}

function toDateKey(y: number, mZeroIdx: number, d: number): string {
  return `${y}-${String(mZeroIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export const AlarmCalendarPanel: React.FC<AlarmCalendarPanelProps> = ({
  alarms,
  history,
  onEditAlarm,
  onAddAlarmForDate,
}) => {
  const todayKey = getTodayDateStr();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedKey, setSelectedKey] = useState<string>(todayKey);

  const monthLabel = useMemo(() => {
    const dt = new Date(cursor.year, cursor.month, 1);
    return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [cursor]);

  const calendarCells = useMemo(() => {
    const firstDow = new Date(cursor.year, cursor.month, 1).getDay();
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const cells: Array<{ day: number; key: string; dow: DayOfWeek } | null> = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(cursor.year, cursor.month, d);
      cells.push({
        day: d,
        key: toDateKey(cursor.year, cursor.month, d),
        dow: DOW_LABELS[dt.getDay()],
      });
    }
    return cells;
  }, [cursor]);

  const realHistoryByDate = useMemo(() => {
    const map = new Map<string, AlarmHistory[]>();
    for (const h of history) {
      if (h.isSampleData) continue;
      let key = h.triggeredDate;
      if (!key) {
        const dt = new Date(h.triggeredAt);
        if (Number.isNaN(dt.getTime())) continue;
        key = toDateKey(dt.getFullYear(), dt.getMonth(), dt.getDate());
      }
      const list = map.get(key) || [];
      list.push(h);
      map.set(key, list);
    }
    return map;
  }, [history]);

  const getScheduledForDay = (dateKey: string, dow: DayOfWeek) =>
    alarms
      .filter((a) => {
        if (a.customDate) return a.customDate === dateKey;
        if (!a.enabled) return false;
        if (a.repeatDays.length > 0) return a.repeatDays.includes(dow);
        return dateKey === todayKey;
      })
      .sort((a, b) => a.time.localeCompare(b.time));

  const selectedDow = useMemo(() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(selectedKey);
    if (!m) return DOW_LABELS[new Date().getDay()];
    return DOW_LABELS[new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay()];
  }, [selectedKey]);

  const selectedAlarms = getScheduledForDay(selectedKey, selectedDow);
  const selectedLogs = realHistoryByDate.get(selectedKey) || [];

  const shiftMonth = (delta: -1 | 1) => {
    setCursor((prev) => {
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() };
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-[#00D68F]" />
            <h2 className="text-sm font-semibold text-[#F5F7F7]">{monthLabel}</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
              className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#F5F7F7]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
              className="w-9 h-9 rounded-xl bg-[#0D1012] border border-white/[0.08] flex items-center justify-center text-[#F5F7F7]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#929B9B]">
          {DOW_LABELS.map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell) return <div key={`empty_${idx}`} />;
            const scheduled = getScheduledForDay(cell.key, cell.dow);
            const activeScheduled = scheduled.filter((a) => a.enabled);
            const logs = realHistoryByDate.get(cell.key) || [];
            const hasMissed = logs.some((l) => l.outcome === 'missed');
            const hasCompleted = logs.some((l) => l.outcome === 'completed');
            const isSelected = cell.key === selectedKey;
            const isToday = cell.key === todayKey;

            return (
              <button
                key={cell.key}
                type="button"
                onClick={() => setSelectedKey(cell.key)}
                className={`min-h-[46px] rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors ${
                  isSelected
                    ? 'bg-[#00D68F]/18 border-[#00D68F] text-[#F5F7F7]'
                    : isToday
                    ? 'bg-[#0D1012] border-[#00D68F]/45 text-[#00D68F]'
                    : 'bg-[#0D1012] border-white/[0.06] text-[#F5F7F7]'
                }`}
              >
                <span className="text-xs font-mono font-semibold">{cell.day}</span>
                <div className="flex items-center gap-1 h-1.5">
                  {activeScheduled.length > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00D68F]" />
                  )}
                  {hasCompleted && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#438BFF]" />
                  )}
                  {hasMissed && (
                    <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#929B9B] pt-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#00D68F]" /> Scheduled
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#438BFF]" /> Completed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-400" /> Missed
          </span>
        </div>
      </div>

      {/* Selected Day Agenda */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F7F7]">
              {selectedKey === todayKey ? `Today · ${selectedKey}` : selectedKey}
            </h3>
            <p className="text-xs text-[#929B9B]">
              {selectedAlarms.length} scheduled · {selectedLogs.length} history logs
            </p>
          </div>
          <button
            type="button"
            onClick={() => onAddAlarmForDate(selectedKey)}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add on {selectedKey.slice(5)}
          </button>
        </div>

        {selectedAlarms.length === 0 ? (
          <p className="text-xs text-[#929B9B] py-2">No alarms scheduled for this date.</p>
        ) : (
          <div className="space-y-2">
            {selectedAlarms.map((alarm) => (
              <div
                key={alarm.id}
                className="rounded-xl bg-[#0D1012] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold font-mono tabular-nums text-[#F5F7F7]">
                      {alarm.time}
                    </span>
                    <span className="text-xs font-medium text-[#00D68F] truncate">
                      {getAlarmCategoryLabel(alarm.category)}
                    </span>
                  </div>
                  <div className="text-xs text-[#929B9B] truncate">
                    {alarm.label}
                    {alarm.customDate ? ' · Custom Date' : ''}
                    {!alarm.enabled ? ' · Disabled' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onEditAlarm(alarm)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#121719] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] inline-flex items-center gap-1.5 shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
              </div>
            ))}
          </div>
        )}

        {selectedLogs.length > 0 && (
          <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
            <p className="text-[11px] font-semibold text-[#929B9B]">History</p>
            {selectedLogs.slice(0, 8).map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-[#0D1012]"
              >
                <span className="text-[#F5F7F7] truncate">{log.alarmLabel}</span>
                <span
                  className={`font-semibold capitalize ${
                    log.outcome === 'completed'
                      ? 'text-[#00D68F]'
                      : log.outcome === 'missed'
                      ? 'text-red-400'
                      : 'text-amber-400'
                  }`}
                >
                  {log.outcome.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
