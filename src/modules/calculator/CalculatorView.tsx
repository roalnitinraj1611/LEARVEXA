import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Copy,
  Check,
  Delete,
  History,
  Trash2,
  RotateCcw,
  Keyboard,
} from 'lucide-react';
import { AppDatabaseState, CalculationHistoryItem } from '../../core/types';
import { AngleMode, evaluateBodmasExpression } from '../../core/mathEngine';

interface CalculatorViewProps {
  db: AppDatabaseState;
  onAddCalculation: (item: CalculationHistoryItem) => void;
  onClearHistory: () => void;
}

export const CalculatorView: React.FC<CalculatorViewProps> = ({
  db,
  onAddCalculation,
  onClearHistory,
}) => {
  const [expression, setExpression] = useState('');
  const [result, setResult] = useState<string>('0');
  const [errorMsg, setErrorMsg] = useState('');
  const [angleMode, setAngleMode] = useState<AngleMode>('DEG');
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDesktopPointer, setIsDesktopPointer] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return !window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: none) and (pointer: coarse)');
    const update = () => setIsDesktopPointer(!mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const appendToken = useCallback((token: string) => {
    setErrorMsg('');
    setExpression((prev) => prev + token);
  }, []);

  const handleClear = useCallback(() => {
    setExpression('');
    setResult('0');
    setErrorMsg('');
  }, []);

  const handleDelete = useCallback(() => {
    setErrorMsg('');
    setExpression((prev) => {
      const funcs = ['sqrt(', 'sin(', 'cos(', 'tan(', 'log(', 'ln(', '√('];
      for (const f of funcs) {
        if (prev.endsWith(f)) return prev.slice(0, -f.length);
      }
      return prev.slice(0, -1);
    });
  }, []);

  const handleEvaluate = useCallback(() => {
    if (!expression.trim()) return;
    try {
      const evaluated = evaluateBodmasExpression(expression, angleMode);
      setResult(evaluated);
      setErrorMsg('');
      onAddCalculation({
        id: `calc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        expression,
        result: evaluated,
        angleMode,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid expression');
    }
  }, [expression, angleMode, onAddCalculation]);

  // Laptop / PC physical keyboard support (disabled on touch-only mobile/tablet)
  useEffect(() => {
    if (!isDesktopPointer) return;

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const isOurInput = target === inputRef.current;
      const isOtherField =
        target &&
        !isOurInput &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isOtherField) return;

      if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEvaluate();
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
        return;
      }

      // When focused inside the input, let native cursor editing handle text/operators cleanly
      if (isOurInput) {
        return;
      }

      // Global typing directly into Calculator without clicking the input box
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleDelete();
        return;
      }
      if (e.key === 'Delete') {
        e.preventDefault();
        handleClear();
        return;
      }

      const keyMap: Record<string, string> = {
        '*': '×',
        '/': '÷',
        '+': '+',
        '-': '-',
        '.': '.',
        ',': '.',
        '(': '(',
        ')': ')',
        '^': '^',
        '%': '%',
        '!': '!',
        p: 'π',
        P: 'π',
        e: 'e',
        E: 'e',
        s: 'sin(',
        S: 'sin(',
        c: 'cos(',
        C: 'cos(',
        t: 'tan(',
        T: 'tan(',
        l: 'log(',
        L: 'log(',
        r: '√(',
        R: '√(',
      };

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        appendToken(e.key);
        return;
      }

      if (keyMap[e.key]) {
        e.preventDefault();
        appendToken(keyMap[e.key]);
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [
    isDesktopPointer,
    appendToken,
    handleClear,
    handleDelete,
    handleEvaluate,
  ]);

  const handleCopyResult = async () => {
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  const sciButtons: Array<{ label: string; insert: string }> = [
    { label: 'sin', insert: 'sin(' },
    { label: 'cos', insert: 'cos(' },
    { label: 'tan', insert: 'tan(' },
    { label: 'log', insert: 'log(' },
    { label: 'ln', insert: 'ln(' },
    { label: '√', insert: '√(' },
    { label: 'xʸ', insert: '^' },
    { label: 'x²', insert: '^2' },
    { label: 'π', insert: 'π' },
    { label: 'e', insert: 'e' },
    { label: 'n!', insert: '!' },
    { label: '%', insert: '%' },
  ];

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
        <h1 className="text-2xl font-semibold text-[#F5F7F7]">Calculator</h1>

        <div className="inline-flex items-center p-1 rounded-xl bg-[#121719] border border-white/[0.08] h-10 self-start sm:self-auto shrink-0">
          {(['DEG', 'RAD'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setAngleMode(mode)}
              className={`h-full px-4 rounded-lg text-xs font-mono font-semibold transition-colors ${
                angleMode === mode
                  ? 'bg-[#00D68F] text-[#050607]'
                  : 'text-[#929B9B] hover:text-[#F5F7F7]'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Calculator Body */}
        <div className="lg:col-span-8 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 sm:p-6 space-y-5">
          {/* Display Panel */}
          <div className="rounded-2xl bg-[#050607] border border-white/[0.08] p-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-[#929B9B]">
              <span className="font-mono">{angleMode} · BODMAS</span>
              <button
                type="button"
                onClick={handleCopyResult}
                className="min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.08] text-xs text-[#F5F7F7] hover:border-[#00D68F] inline-flex items-center gap-1.5"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#00D68F]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#438BFF]" />
                    Copy Result
                  </>
                )}
              </button>
            </div>

            <input
              ref={inputRef}
              type="text"
              readOnly={!isDesktopPointer}
              inputMode={isDesktopPointer ? 'text' : 'none'}
              value={expression}
              onChange={(e) => {
                setErrorMsg('');
                setExpression(e.target.value);
              }}
              placeholder="0"
              aria-label="Calculator expression"
              className="w-full bg-transparent text-right text-lg sm:text-xl font-mono text-[#929B9B] focus:outline-none"
            />

            <div className="text-right text-3xl sm:text-4xl font-bold font-mono tabular-nums text-[#F5F7F7] break-all">
              {errorMsg ? (
                <span className="text-base font-medium text-red-400">{errorMsg}</span>
              ) : (
                result
              )}
            </div>
          </div>

          {/* Scientific Function Strip */}
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
            {sciButtons.map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={() => appendToken(btn.insert)}
                className="min-h-[44px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs sm:text-sm font-mono font-medium text-[#438BFF] hover:bg-[#171D20] hover:border-[#438BFF]/40 active:scale-[0.98] transition-all"
              >
                {btn.label}
              </button>
            ))}
          </div>

          {/* Standard Keypad */}
          <div className="grid grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={handleClear}
              className="min-h-[54px] rounded-xl bg-red-500/12 border border-red-500/30 text-sm font-semibold text-red-400 hover:bg-red-500/20"
            >
              AC
            </button>
            <button
              type="button"
              onClick={() => appendToken('(')}
              className="min-h-[54px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-base font-mono text-[#F5F7F7] hover:bg-[#171D20]"
            >
              (
            </button>
            <button
              type="button"
              onClick={() => appendToken(')')}
              className="min-h-[54px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-base font-mono text-[#F5F7F7] hover:bg-[#171D20]"
            >
              )
            </button>
            <button
              type="button"
              onClick={() => appendToken('÷')}
              className="min-h-[54px] rounded-xl bg-[#171D20] border border-white/[0.1] text-lg font-mono text-[#00D68F] hover:border-[#00D68F]/50"
            >
              ÷
            </button>

            {['7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => appendToken(d)}
                className="min-h-[54px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-lg font-mono font-semibold text-[#F5F7F7] hover:bg-[#171D20]"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => appendToken('×')}
              className="min-h-[54px] rounded-xl bg-[#171D20] border border-white/[0.1] text-lg font-mono text-[#00D68F] hover:border-[#00D68F]/50"
            >
              ×
            </button>

            {['4', '5', '6'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => appendToken(d)}
                className="min-h-[54px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-lg font-mono font-semibold text-[#F5F7F7] hover:bg-[#171D20]"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => appendToken('-')}
              className="min-h-[54px] rounded-xl bg-[#171D20] border border-white/[0.1] text-lg font-mono text-[#00D68F] hover:border-[#00D68F]/50 active:scale-95 transition-transform"
            >
              −
            </button>

            {['1', '2', '3'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => appendToken(d)}
                className="min-h-[54px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-lg font-mono font-semibold text-[#F5F7F7] hover:bg-[#171D20] active:scale-95 transition-transform"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => appendToken('+')}
              className="min-h-[54px] rounded-xl bg-[#171D20] border border-white/[0.1] text-lg font-mono text-[#00D68F] hover:border-[#00D68F]/50 active:scale-95 transition-transform"
            >
              +
            </button>

            <button
              type="button"
              onClick={() => appendToken('0')}
              className="min-h-[54px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-lg font-mono font-semibold text-[#F5F7F7] hover:bg-[#171D20] active:scale-95 transition-transform"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => appendToken('.')}
              className="min-h-[54px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-lg font-mono font-semibold text-[#F5F7F7] hover:bg-[#171D20] active:scale-95 transition-transform"
            >
              .
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="min-h-[54px] rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7] flex items-center justify-center active:scale-95 transition-transform"
              aria-label="Delete last input"
            >
              <Delete className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleEvaluate}
              className="min-h-[54px] rounded-xl bg-[#00D68F] text-[#050607] text-xl font-bold hover:bg-[#00C07F] active:scale-95 transition-transform"
              aria-label="Equals"
            >
              =
            </button>
          </div>

          {isDesktopPointer && (
            <div className="hidden md:flex items-center justify-between gap-2 pt-1 text-[11px] text-[#929B9B] font-mono">
              <span className="inline-flex items-center gap-1.5">
                <Keyboard className="w-3.5 h-3.5 text-[#00D68F]" />
                Keyboard Active: 0–9, + − × ÷ ( ) ^ % ! · p=π
              </span>
              <span>Enter / = Calculate · Backspace · Esc Clear</span>
            </div>
          )}
        </div>

        {/* Calculation History Panel */}
        <div className="lg:col-span-4 rounded-2xl bg-[#121719] border border-white/[0.08] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#00D68F]" />
              <h2 className="text-base font-semibold text-[#F5F7F7]">
                Calculation History
              </h2>
            </div>
            {db.calculatorHistory.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="text-xs text-[#929B9B] hover:text-red-400 inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          {db.calculatorHistory.length === 0 ? (
            <p className="text-xs text-[#929B9B] py-6">
              No calculations recorded yet. Evaluate an expression to save it locally.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06] max-h-[420px] overflow-y-auto pr-1">
              {db.calculatorHistory.slice(0, 25).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setExpression(item.expression);
                    setResult(item.result);
                    setAngleMode(item.angleMode);
                    setErrorMsg('');
                  }}
                  className="w-full text-left py-3 hover:bg-[#0D1012]/60 rounded-lg px-2 transition-colors"
                >
                  <div className="flex items-center justify-between text-[11px] text-[#929B9B] font-mono">
                    <span>{item.angleMode}</span>
                    <RotateCcw className="w-3 h-3" />
                  </div>
                  <div className="mt-1 text-xs font-mono text-[#929B9B] truncate">
                    {item.expression}
                  </div>
                  <div className="mt-0.5 text-base font-bold font-mono tabular-nums text-[#00D68F]">
                    = {item.result}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
