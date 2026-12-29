import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Play, Search } from 'lucide-react';
import { CalcDifficulty, CalcSessionConfig } from './calcSpeedTypes';
import {
  DIVISIBILITY_RULES,
  FRACTION_PERCENT_LIST,
  POWERS_GROUPS,
  PYTHAGOREAN_TRIPLETS,
} from './calcChartsData';
import {
  generateCubeRootsRangeQuestions,
  generateCubesRangeQuestions,
  generateFractionPercentQuestions,
  generatePowersQuestions,
  generateSquareRootsRangeQuestions,
  generateSquaresRangeQuestions,
  generateTablesRangeQuestions,
} from './questionGenerator';

type ChartTab = 'tables' | 'squares' | 'cubes' | 'frac_pct' | 'more';

const SQUARE_RANGES: Array<{ id: string; label: string; min: number; max: number }> = [
  { id: '1-25', label: '1–25', min: 1, max: 25 },
  { id: '26-50', label: '26–50', min: 26, max: 50 },
  { id: '51-75', label: '51–75', min: 51, max: 75 },
  { id: '76-100', label: '76–100', min: 76, max: 100 },
  { id: '1-100', label: 'All (1–100)', min: 1, max: 100 },
];

const CUBE_RANGES: Array<{ id: string; label: string; min: number; max: number }> = [
  { id: '1-10', label: '1–10', min: 1, max: 10 },
  { id: '11-20', label: '11–20', min: 11, max: 20 },
  { id: '21-30', label: '21–30', min: 21, max: 30 },
  { id: '31-40', label: '31–40', min: 31, max: 40 },
  { id: '1-40', label: 'All (1–40)', min: 1, max: 40 },
];

interface CalcChartsViewProps {
  difficulty: CalcDifficulty;
  onLaunchSession: (config: CalcSessionConfig) => void;
}

export const CalcChartsView: React.FC<CalcChartsViewProps> = ({
  difficulty,
  onLaunchSession,
}) => {
  const [subTab, setSubTab] = useState<ChartTab>('tables');
  const [selectedTable, setSelectedTable] = useState<number>(17);
  const [sqRangeId, setSqRangeId] = useState<string>('1-25');
  const [sqSearch, setSqSearch] = useState<string>('');
  const [cbRangeId, setCbRangeId] = useState<string>('1-10');
  const [hideAnswers, setHideAnswers] = useState<boolean>(false);
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set());

  const toggleHideMode = () => {
    setHideAnswers((v) => !v);
    setRevealedKeys(new Set());
  };

  const toggleReveal = (key: string) => {
    if (!hideAnswers) return;
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const activeSqRange = SQUARE_RANGES.find((r) => r.id === sqRangeId) || SQUARE_RANGES[0];
  const activeCbRange = CUBE_RANGES.find((r) => r.id === cbRangeId) || CUBE_RANGES[0];

  const squareNumbers = useMemo(() => {
    const q = sqSearch.trim();
    if (q) {
      return Array.from({ length: 100 }, (_, i) => i + 1).filter(
        (n) => String(n).includes(q) || String(n * n).includes(q)
      );
    }
    return Array.from(
      { length: activeSqRange.max - activeSqRange.min + 1 },
      (_, i) => activeSqRange.min + i
    );
  }, [activeSqRange, sqSearch]);

  const cubeNumbers = useMemo(
    () =>
      Array.from(
        { length: activeCbRange.max - activeCbRange.min + 1 },
        (_, i) => activeCbRange.min + i
      ),
    [activeCbRange]
  );

  return (
    <div className="space-y-4">
      {/* Sub-navigation + Self-Test toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl bg-[#121719] border border-white/[0.08] overflow-x-auto no-scrollbar max-w-full">
          {(
            [
              { id: 'tables', label: 'Tables (30)' },
              { id: 'squares', label: 'Squares (100)' },
              { id: 'cubes', label: 'Cubes (40)' },
              { id: 'frac_pct', label: 'Frac ↔ %' },
              { id: 'more', label: 'More' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSubTab(item.id);
                setRevealedKeys(new Set());
              }}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                subTab === item.id
                  ? 'bg-[#438BFF] text-white'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {subTab !== 'more' && (
          <button
            type="button"
            onClick={toggleHideMode}
            className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              hideAnswers
                ? 'bg-amber-400/15 border-amber-400/50 text-amber-300'
                : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
            }`}
          >
            {hideAnswers ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {hideAnswers ? 'Tap to Peek (ON)' : 'Hide Answers'}
          </button>
        )}
      </div>

      {/* TABLES 2 TO 30 */}
      {subTab === 'tables' && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: 29 }, (_, i) => i + 2).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setSelectedTable(n);
                    setRevealedKeys(new Set());
                  }}
                  className={`min-w-[38px] min-h-[36px] px-2 rounded-lg border text-xs font-bold font-mono transition-colors ${
                    selectedTable === n
                      ? 'bg-[#00D68F] border-[#00D68F] text-black'
                      : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7] hover:border-white/25'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-1 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() =>
                  onLaunchSession({
                    mode: 'topic',
                    difficulty,
                    topic: 'tables',
                    questionCount: 9,
                    totalTimerSeconds: 0,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateTablesRangeQuestions(
                      selectedTable,
                      selectedTable,
                      9,
                      difficulty
                    ),
                    sessionLabel: `Table of ${selectedTable}`,
                  })
                }
                className="min-h-[38px] px-3.5 rounded-xl bg-[#00D68F] text-black text-xs font-bold flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Practice {selectedTable}
              </button>
              <button
                type="button"
                onClick={() =>
                  onLaunchSession({
                    mode: 'topic',
                    difficulty: 'intermediate',
                    topic: 'tables',
                    questionCount: 20,
                    totalTimerSeconds: 180,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateTablesRangeQuestions(11, 20, 20, 'intermediate'),
                    sessionLabel: 'Tables 11–20 Drill',
                  })
                }
                className="min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] hover:border-[#00D68F]/50 text-[#F5F7F7] text-xs font-semibold"
              >
                11–20 (20Q)
              </button>
              <button
                type="button"
                onClick={() =>
                  onLaunchSession({
                    mode: 'topic',
                    difficulty: 'expert',
                    topic: 'tables',
                    questionCount: 20,
                    totalTimerSeconds: 240,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateTablesRangeQuestions(21, 30, 20, 'expert'),
                    sessionLabel: 'Tables 21–30 Drill',
                  })
                }
                className="min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] hover:border-[#00D68F]/50 text-[#F5F7F7] text-xs font-semibold"
              >
                21–30 (20Q)
              </button>
              <button
                type="button"
                onClick={() =>
                  onLaunchSession({
                    mode: 'topic',
                    difficulty,
                    topic: 'tables',
                    questionCount: 30,
                    totalTimerSeconds: 300,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateTablesRangeQuestions(2, 30, 30, difficulty),
                    sessionLabel: 'All Tables 2–30',
                  })
                }
                className="min-h-[38px] px-3 rounded-xl bg-[#438BFF]/15 border border-[#438BFF]/40 text-[#438BFF] text-xs font-semibold"
              >
                Mix 2–30 (30Q)
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4">
            <h3 className="text-sm font-bold text-[#F5F7F7] mb-3 font-mono">
              Table of {selectedTable}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Array.from({ length: 10 }, (_, idx) => {
                const m = idx + 1;
                const key = `t_${selectedTable}_${m}`;
                const hidden = hideAnswers && !revealedKeys.has(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleReveal(key)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.07] flex items-center justify-between font-mono text-sm hover:border-[#00D68F]/40 transition-colors"
                  >
                    <span className="text-[#929B9B]">
                      {selectedTable} × {m}
                    </span>
                    <span className={hidden ? 'text-amber-300/70 text-xs' : 'text-[#00D68F] font-bold'}>
                      {hidden ? 'tap?' : selectedTable * m}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SQUARES 1 TO 100 */}
      {subTab === 'squares' && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {SQUARE_RANGES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setSqRangeId(r.id);
                      setSqSearch('');
                      setRevealedKeys(new Set());
                    }}
                    className={`min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold ${
                      sqRangeId === r.id && !sqSearch
                        ? 'bg-[#00D68F] border-[#00D68F] text-black'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#929B9B] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  inputMode="numeric"
                  value={sqSearch}
                  onChange={(e) => setSqSearch(e.target.value)}
                  placeholder="Jump 1–100"
                  className="w-32 min-h-[40px] sm:min-h-[34px] pl-8 pr-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-xs text-[#F5F7F7] placeholder:text-[#929B9B]/70 focus:outline-none focus:border-[#00D68F]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() =>
                  onLaunchSession({
                    mode: 'topic',
                    difficulty,
                    topic: 'squares',
                    questionCount: Math.min(25, activeSqRange.max - activeSqRange.min + 1),
                    totalTimerSeconds: 0,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateSquaresRangeQuestions(
                      activeSqRange.min,
                      activeSqRange.max,
                      Math.min(25, activeSqRange.max - activeSqRange.min + 1),
                      difficulty
                    ),
                    sessionLabel: `Squares ${activeSqRange.min}–${activeSqRange.max}`,
                  })
                }
                className="min-h-[38px] px-3.5 rounded-xl bg-[#00D68F] text-black text-xs font-bold flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Practice x² ({activeSqRange.label})
              </button>
              <button
                type="button"
                onClick={() =>
                  onLaunchSession({
                    mode: 'topic',
                    difficulty,
                    topic: 'square_roots',
                    questionCount: 20,
                    totalTimerSeconds: 0,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateSquareRootsRangeQuestions(
                      activeSqRange.min,
                      activeSqRange.max,
                      20,
                      difficulty
                    ),
                    sessionLabel: `√ Roots (${activeSqRange.min}–${activeSqRange.max})`,
                  })
                }
                className="min-h-[38px] px-3.5 rounded-xl bg-[#438BFF]/15 border border-[#438BFF]/40 text-[#438BFF] text-xs font-semibold"
              >
                Practice √ Roots
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
            {squareNumbers.map((n) => {
              const key = `sq_${n}`;
              const hidden = hideAnswers && !revealedKeys.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleReveal(key)}
                  className="rounded-xl bg-[#121719] border border-white/[0.08] hover:border-[#00D68F]/40 px-3 py-2.5 flex items-center justify-between font-mono text-xs transition-colors"
                >
                  <span className="text-[#929B9B] font-semibold">{n}²</span>
                  <span className={hidden ? 'text-amber-300/70' : 'text-[#00D68F] font-bold text-sm'}>
                    {hidden ? '?' : (n * n).toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* CUBES 1 TO 40 */}
      {subTab === 'cubes' && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {CUBE_RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setCbRangeId(r.id);
                    setRevealedKeys(new Set());
                  }}
                  className={`min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold ${
                    cbRangeId === r.id
                      ? 'bg-[#00D68F] border-[#00D68F] text-black'
                      : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-1 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() =>
                  onLaunchSession({
                    mode: 'topic',
                    difficulty,
                    topic: 'cubes',
                    questionCount: Math.min(20, activeCbRange.max - activeCbRange.min + 1),
                    totalTimerSeconds: 0,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateCubesRangeQuestions(
                      activeCbRange.min,
                      activeCbRange.max,
                      Math.min(20, activeCbRange.max - activeCbRange.min + 1),
                      difficulty
                    ),
                    sessionLabel: `Cubes ${activeCbRange.min}–${activeCbRange.max}`,
                  })
                }
                className="min-h-[38px] px-3.5 rounded-xl bg-[#00D68F] text-black text-xs font-bold flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Practice x³ ({activeCbRange.label})
              </button>
              <button
                type="button"
                onClick={() =>
                  onLaunchSession({
                    mode: 'topic',
                    difficulty,
                    topic: 'cubes',
                    questionCount: Math.min(20, activeCbRange.max - activeCbRange.min + 1),
                    totalTimerSeconds: 0,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generateCubeRootsRangeQuestions(
                      activeCbRange.min,
                      activeCbRange.max,
                      Math.min(20, activeCbRange.max - activeCbRange.min + 1),
                      difficulty
                    ),
                    sessionLabel: `∛ Cube Roots (${activeCbRange.min}–${activeCbRange.max})`,
                  })
                }
                className="min-h-[38px] px-3.5 rounded-xl bg-[#438BFF]/15 border border-[#438BFF]/40 text-[#438BFF] text-xs font-semibold"
              >
                Practice ∛ Cube Roots
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
            {cubeNumbers.map((n) => {
              const key = `cb_${n}`;
              const hidden = hideAnswers && !revealedKeys.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleReveal(key)}
                  className="rounded-xl bg-[#121719] border border-white/[0.08] hover:border-[#00D68F]/40 px-3 py-2.5 flex items-center justify-between font-mono text-xs transition-colors"
                >
                  <span className="text-[#929B9B] font-semibold">{n}³</span>
                  <span className={hidden ? 'text-amber-300/70' : 'text-[#00D68F] font-bold text-sm'}>
                    {hidden ? '?' : (n * n * n).toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* FRACTION <-> PERCENT */}
      {subTab === 'frac_pct' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#121719] border border-white/[0.08] p-3.5">
            <div className="text-xs font-semibold text-[#F5F7F7]">
              Essential Fraction ↔ Percentage Table ({FRACTION_PERCENT_LIST.length})
            </div>
            <button
              type="button"
              onClick={() =>
                onLaunchSession({
                  mode: 'topic',
                  difficulty,
                  topic: 'percentage',
                  questionCount: 15,
                  totalTimerSeconds: 180,
                  perQuestionSeconds: 0,
                  autoNext: true,
                  customQuestions: generateFractionPercentQuestions(15, difficulty),
                  sessionLabel: 'Fraction ↔ % Drill',
                })
              }
              className="min-h-[38px] px-4 rounded-xl bg-[#00D68F] text-black text-xs font-bold flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Practice Frac ↔ %
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {FRACTION_PERCENT_LIST.map((entry) => {
              const key = `fp_${entry.label}`;
              const hidden = hideAnswers && !revealedKeys.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleReveal(key)}
                  className="rounded-xl bg-[#121719] border border-white/[0.08] hover:border-[#00D68F]/40 px-3 py-2.5 flex items-center justify-between font-mono text-xs transition-colors"
                >
                  <span className="text-[#F5F7F7] font-bold text-sm">{entry.label}</span>
                  <span className={hidden ? 'text-amber-300/70' : 'text-right'}>
                    {hidden ? (
                      '?'
                    ) : (
                      <>
                        <span className="block text-[#00D68F] font-bold">{entry.percentLabel}</span>
                        <span className="block text-[10px] text-[#929B9B]">{entry.decimalLabel}</span>
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* MORE: POWERS, PYTHAGOREAN TRIPLETS, DIVISIBILITY */}
      {subTab === 'more' && (
        <div className="space-y-4">
          {/* Powers of 2, 3, 5 */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#F5F7F7]">Powers of 2, 3 &amp; 5</h3>
              <button
                type="button"
                onClick={() =>
                  onLaunchSession({
                    mode: 'topic',
                    difficulty,
                    topic: 'simplification',
                    questionCount: 15,
                    totalTimerSeconds: 180,
                    perQuestionSeconds: 0,
                    autoNext: true,
                    customQuestions: generatePowersQuestions(15, difficulty),
                    sessionLabel: 'Powers of 2, 3 & 5',
                  })
                }
                className="min-h-[36px] px-3.5 rounded-xl bg-[#00D68F] text-black text-xs font-bold flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Practice Powers
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {POWERS_GROUPS.map((grp) => (
                <div
                  key={grp.title}
                  className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-3 space-y-1.5"
                >
                  <div className="text-xs font-semibold text-[#438BFF]">{grp.title}</div>
                  <div className="grid grid-cols-2 gap-1 text-xs font-mono">
                    {grp.entries.map((e) => (
                      <div key={e.exp} className="flex items-center justify-between px-1.5 py-0.5 rounded bg-[#121719]">
                        <span className="text-[#929B9B]">
                          {e.base}^{e.exp}
                        </span>
                        <span className="text-[#F5F7F7] font-bold">
                          {e.value.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pythagorean Triplets */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#F5F7F7]">
              Pythagorean Triplets (a² + b² = c²)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {PYTHAGOREAN_TRIPLETS.map(([a, b, c]) => (
                <div
                  key={`${a}_${b}_${c}`}
                  className="rounded-xl bg-[#0D1012] border border-white/[0.06] px-3 py-2 text-center font-mono text-xs font-bold text-[#00D68F]"
                >
                  ({a}, {b}, {c})
                </div>
              ))}
            </div>
          </div>

          {/* Divisibility Rules */}
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#F5F7F7]">Quick Divisibility Rules</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DIVISIBILITY_RULES.map((item) => (
                <div
                  key={item.divisor}
                  className="rounded-xl bg-[#0D1012] border border-white/[0.06] px-3 py-2.5 flex items-start gap-2.5 text-xs"
                >
                  <span className="min-w-[28px] h-7 rounded-lg bg-[#438BFF]/15 text-[#438BFF] font-mono font-bold inline-flex items-center justify-center shrink-0">
                    ÷{item.divisor}
                  </span>
                  <span className="text-[#F5F7F7]/90 leading-relaxed">{item.rule}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
