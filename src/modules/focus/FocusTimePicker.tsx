import React from 'react';
import { Clock, Minus, Plus } from 'lucide-react';

export function getCurrentHHMM(now = new Date()): string {
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function addMinutesToHHMM(hhmm: string, deltaMinutes: number): string {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const h = Number.isFinite(hRaw) ? hRaw : 0;
  const m = Number.isFinite(mRaw) ? mRaw : 0;
  const total = (((h * 60 + m + deltaMinutes) % 1440) + 1440) % 1440;
  const nextH = String(Math.floor(total / 60)).padStart(2, '0');
  const nextM = String(total % 60).padStart(2, '0');
  return `${nextH}:${nextM}`;
}

export function formatHHMMTo12Hour(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const h24 = Number.isFinite(hRaw) ? Math.max(0, Math.min(23, hRaw)) : 0;
  const m = Number.isFinite(mRaw) ? Math.max(0, Math.min(59, mRaw)) : 0;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function hhmmTo12HourParts(hhmm: string): {
  hour12: number;
  minute: number;
  period: 'AM' | 'PM';
} {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const h24 = Number.isFinite(hRaw) ? Math.max(0, Math.min(23, hRaw)) : 0;
  const minute = Number.isFinite(mRaw) ? Math.max(0, Math.min(59, mRaw)) : 0;
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, period };
}

export function parts12HourToHHMM(
  hour12: number,
  minute: number,
  period: 'AM' | 'PM'
): string {
  const safeHour = Math.max(1, Math.min(12, hour12));
  const safeMinute = ((minute % 60) + 60) % 60;
  let h24 = safeHour % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(safeMinute).padStart(2, '0')}`;
}

const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => i);

interface FocusTimePickerProps {
  label: string;
  value: string; // HH:mm (24h)
  onChange: (nextHHMM: string) => void;
  compact?: boolean;
  accent?: 'emerald' | 'blue';
  headerAction?: React.ReactNode;
  badgeText?: string;
}

export const FocusTimePicker: React.FC<FocusTimePickerProps> = ({
  label,
  value,
  onChange,
  compact = false,
  accent = 'emerald',
  headerAction,
  badgeText,
}) => {
  const { hour12, minute, period } = hhmmTo12HourParts(value);
  const accentText = accent === 'emerald' ? 'text-[#00D68F]' : 'text-[#438BFF]';
  const accentActive =
    accent === 'emerald'
      ? 'bg-[#00D68F] text-[#050607] border-[#00D68F]'
      : 'bg-[#438BFF] text-white border-[#438BFF]';
  const accentFocus =
    accent === 'emerald' ? 'focus:border-[#00D68F]' : 'focus:border-[#438BFF]';

  const stepMinutes = (delta: number) => {
    onChange(addMinutesToHHMM(value, delta));
  };

  return (
    <div
      className={`rounded-xl bg-[#121719] border border-white/[0.08] ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Clock className={`w-3.5 h-3.5 shrink-0 ${accentText}`} />
          <span className="text-xs font-medium text-[#929B9B] truncate">
            {label}
          </span>
          {badgeText && (
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#00D68F]/12 border border-[#00D68F]/30 ${accentText} shrink-0`}
            >
              {badgeText}
            </span>
          )}
        </div>
        {headerAction}
      </div>

      {/* Hour : Minute AM/PM — big touch-friendly controls, no tiny native clock icon */}
      <div className="flex items-center gap-1.5">
        <select
          aria-label={`${label} hour`}
          value={hour12}
          onChange={(e) =>
            onChange(parts12HourToHHMM(Number(e.target.value), minute, period))
          }
          className={`flex-1 min-w-0 ${
            compact ? 'min-h-[40px] text-sm px-2' : 'min-h-[44px] text-base px-2.5'
          } rounded-xl bg-[#0D1012] border border-white/[0.1] font-mono tabular-nums font-semibold text-[#F5F7F7] focus:outline-none ${accentFocus}`}
        >
          {HOURS_12.map((h) => (
            <option key={h} value={h}>
              {String(h).padStart(2, '0')}
            </option>
          ))}
        </select>

        <span className="text-base font-bold font-mono text-[#929B9B] select-none">
          :
        </span>

        <select
          aria-label={`${label} minute`}
          value={minute}
          onChange={(e) =>
            onChange(parts12HourToHHMM(hour12, Number(e.target.value), period))
          }
          className={`flex-1 min-w-0 ${
            compact ? 'min-h-[40px] text-sm px-2' : 'min-h-[44px] text-base px-2.5'
          } rounded-xl bg-[#0D1012] border border-white/[0.1] font-mono tabular-nums font-semibold text-[#F5F7F7] focus:outline-none ${accentFocus}`}
        >
          {MINUTES_60.map((m) => (
            <option key={m} value={m}>
              {String(m).padStart(2, '0')}
            </option>
          ))}
        </select>

        <div className="flex rounded-xl overflow-hidden border border-white/[0.1] shrink-0">
          {(['AM', 'PM'] as const).map((p) => {
            const active = period === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onChange(parts12HourToHHMM(hour12, minute, p))}
                className={`${
                  compact ? 'min-h-[40px] px-2 text-[11px]' : 'min-h-[44px] px-2.5 text-xs'
                } font-semibold transition-colors ${
                  active
                    ? accentActive
                    : 'bg-[#0D1012] text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                {p}
              </button>
            );
          })}
        </div>
      </div>

      {/* Fine step buttons (-5m / +5m) for quick tapping */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono tabular-nums text-[#929B9B]">
          Selected: <strong className="text-[#F5F7F7]">{formatHHMMTo12Hour(value)}</strong>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => stepMinutes(-5)}
            aria-label={`Decrease ${label} by 5 minutes`}
            className="min-h-[40px] sm:min-h-[30px] px-2 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] font-mono text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center gap-0.5"
          >
            <Minus className="w-3 h-3" />
            5m
          </button>
          <button
            type="button"
            onClick={() => stepMinutes(5)}
            aria-label={`Increase ${label} by 5 minutes`}
            className="min-h-[40px] sm:min-h-[30px] px-2 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] font-mono text-[#929B9B] hover:text-[#F5F7F7] inline-flex items-center gap-0.5"
          >
            <Plus className="w-3 h-3" />
            5m
          </button>
        </div>
      </div>
    </div>
  );
};
