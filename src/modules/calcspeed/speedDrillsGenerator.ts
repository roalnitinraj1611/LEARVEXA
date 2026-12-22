import { CalcDifficulty, CalcQuestion, CalcTopicId } from './calcSpeedTypes';

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function makeId(tag: string, seq: number): string {
  return `sq_${tag}_${Date.now().toString(36)}_${seq}_${Math.random().toString(36).slice(2, 5)}`;
}

function digitRoot(n: number): number {
  const abs = Math.abs(Math.floor(n));
  if (abs === 0) return 0;
  const r = abs % 9;
  return r === 0 ? 9 : r;
}

function makeQ(
  tag: string,
  seq: number,
  topic: CalcTopicId,
  difficulty: CalcDifficulty,
  prompt: string,
  answer: number,
  solutionSteps: string[],
  hint?: string
): CalcQuestion {
  return {
    id: makeId(tag, seq),
    topic,
    difficulty,
    prompt,
    hint,
    answer,
    tolerance: 0,
    displayAnswer: String(answer),
    solutionSteps,
  };
}

/** Fast multiplication shortcuts: ×11, ×15, ×25, ×50, ×99, ×125 */
export function generateShortcutMultiplyQuestions(
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const multPool =
    difficulty === 'beginner'
      ? [11, 15, 25, 50]
      : difficulty === 'intermediate'
      ? [11, 15, 25, 50, 99]
      : [11, 15, 25, 50, 99, 125];
  const seen = new Set<string>();
  const out: CalcQuestion[] = [];

  for (let i = 0; i < count; i++) {
    let q: CalcQuestion;
    let guard = 0;
    do {
      const m = pick(multPool);
      let n = 0;
      let steps: string[] = [];
      if (m === 11) {
        n = randInt(difficulty === 'beginner' ? 12 : 23, difficulty === 'expert' ? 99 : 79);
        const tens = Math.floor(n / 10);
        const ones = n % 10;
        const sum = tens + ones;
        steps = [
          `Add digits: ${tens} + ${ones} = ${sum}`,
          sum < 10
            ? `Place between: ${tens}[${sum}]${ones} = ${n * 11}`
            : `Carry 1 to tens: (${tens + 1})[${sum % 10}]${ones} = ${n * 11}`,
        ];
      } else if (m === 15) {
        n = randInt(difficulty === 'beginner' ? 6 : 12, difficulty === 'expert' ? 64 : 36) * 2;
        steps = [
          `${n} × 10 = ${n * 10}`,
          `Add half (${n * 5}): ${n * 10} + ${n * 5} = ${n * 15}`,
        ];
      } else if (m === 25) {
        n = randInt(difficulty === 'beginner' ? 3 : 6, difficulty === 'expert' ? 36 : 20) * 4;
        steps = [`Divide by 4: ${n} ÷ 4 = ${n / 4}`, `Append 00 → ${n * 25}`];
      } else if (m === 50) {
        n = randInt(difficulty === 'beginner' ? 4 : 8, difficulty === 'expert' ? 48 : 28) * 2;
        steps = [`Halve it: ${n} ÷ 2 = ${n / 2}`, `Append 00 → ${n * 50}`];
      } else if (m === 99) {
        n = randInt(difficulty === 'intermediate' ? 12 : 21, difficulty === 'expert' ? 89 : 59);
        steps = [`${n} × 100 = ${n * 100}`, `Subtract ${n}: ${n * 100} − ${n} = ${n * 99}`];
      } else {
        // 125
        n = randInt(2, difficulty === 'expert' ? 24 : 12) * 8;
        steps = [`Divide by 8: ${n} ÷ 8 = ${n / 8}`, `Append 000 → ${n * 125}`];
      }
      q = makeQ('smul', i, 'multiplication', difficulty, `${n} × ${m}`, n * m, steps, `Shortcut ×${m}`);
      guard++;
    } while (seen.has(q.prompt) && guard < 15);
    seen.add(q.prompt);
    out.push(q);
  }
  return out;
}

/** Fast division shortcuts: ÷5, ÷25, ÷125 */
export function generateShortcutDivideQuestions(
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const divPool = difficulty === 'beginner' ? [5, 25] : [5, 25, 125];
  const seen = new Set<string>();
  const out: CalcQuestion[] = [];

  for (let i = 0; i < count; i++) {
    let q: CalcQuestion;
    let guard = 0;
    do {
      const d = pick(divPool);
      const ans =
        d === 5
          ? randInt(12, difficulty === 'expert' ? 189 : 95)
          : d === 25
          ? randInt(4, difficulty === 'expert' ? 96 : 48)
          : randInt(2, difficulty === 'expert' ? 40 : 20);
      const dividend = ans * d;
      const steps =
        d === 5
          ? [`Double it: ${dividend} × 2 = ${dividend * 2}`, `Shift decimal 1 left → ${ans}`]
          : d === 25
          ? [`Multiply by 4: ${dividend} × 4 = ${dividend * 4}`, `Shift decimal 2 left → ${ans}`]
          : [`Multiply by 8: ${dividend} × 8 = ${dividend * 8}`, `Shift decimal 3 left → ${ans}`];
      q = makeQ('sdiv', i, 'division', difficulty, `${dividend} ÷ ${d}`, ans, steps, `Shortcut ÷${d}`);
      guard++;
    } while (seen.has(q.prompt) && guard < 15);
    seen.add(q.prompt);
    out.push(q);
  }
  return out;
}

/** Ending in 5 & Base 50 / Base 100 fast squares */
export function generateBaseSquaresQuestions(
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const seen = new Set<string>();
  const out: CalcQuestion[] = [];

  for (let i = 0; i < count; i++) {
    let q: CalcQuestion;
    let guard = 0;
    do {
      const mode = pick(
        difficulty === 'beginner'
          ? (['end5', 'base50'] as const)
          : (['end5', 'base50', 'base100'] as const)
      );
      if (mode === 'end5') {
        const tens = randInt(1, difficulty === 'expert' ? 11 : 9);
        const n = tens * 10 + 5;
        q = makeQ(
          'bsq',
          i,
          'squares',
          difficulty,
          `${n}²`,
          n * n,
          [`${tens} × ${tens + 1} = ${tens * (tens + 1)}`, `Append 25 → ${n * n}`],
          'Ends in 5'
        );
      } else if (mode === 'base50') {
        const d = pick([-12, -11, -9, -8, -7, -6, -4, -3, -2, -1, 1, 2, 3, 4, 6, 7, 8, 9, 11, 12]);
        const n = 50 + d;
        const left = 25 + d;
        const right = String(d * d).padStart(2, '0');
        q = makeQ(
          'bsq',
          i,
          'squares',
          difficulty,
          `${n}²`,
          n * n,
          [
            `Diff from 50: d = ${d >= 0 ? '+' : ''}${d}`,
            `25 ${d >= 0 ? '+' : '−'} ${Math.abs(d)} = ${left}, d² = ${right}`,
            `Combine → ${n * n}`,
          ],
          'Base 50 trick'
        );
      } else {
        const d = pick([-14, -12, -11, -9, -8, -7, -6, -4, -3, -2, 2, 3, 4, 6, 7, 8, 9, 11, 12, 14]);
        const n = 100 + d;
        const left = n + d;
        const right = String(d * d).padStart(2, '0');
        q = makeQ(
          'bsq',
          i,
          'squares',
          difficulty,
          `${n}²`,
          n * n,
          [
            `Diff from 100: d = ${d >= 0 ? '+' : ''}${d}`,
            `${n} ${d >= 0 ? '+' : '−'} ${Math.abs(d)} = ${left}, d² = ${right}`,
            `Combine → ${n * n}`,
          ],
          'Base 100 trick'
        );
      }
      guard++;
    } while (seen.has(q.prompt) && guard < 20);
    seen.add(q.prompt);
    out.push(q);
  }
  return out;
}

/** Missing Number / Reverse Equation Recall */
export function generateMissingNumberQuestions(
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const seen = new Set<string>();
  const out: CalcQuestion[] = [];

  for (let i = 0; i < count; i++) {
    let q: CalcQuestion;
    let guard = 0;
    do {
      const kind = pick(['add', 'sub', 'mul', 'pct', 'sq'] as const);
      if (kind === 'add') {
        const a = randInt(difficulty === 'beginner' ? 8 : 25, difficulty === 'expert' ? 420 : 120);
        const x = randInt(difficulty === 'beginner' ? 5 : 15, difficulty === 'expert' ? 350 : 95);
        q = makeQ('miss', i, 'simplification', difficulty, `${a} + ? = ${a + x}`, x, [
          `? = ${a + x} − ${a} = ${x}`,
        ]);
      } else if (kind === 'sub') {
        const x = randInt(12, difficulty === 'expert' ? 280 : 90);
        const b = randInt(8, difficulty === 'expert' ? 190 : 70);
        q = makeQ('miss', i, 'simplification', difficulty, `? − ${b} = ${x}`, x + b, [
          `? = ${x} + ${b} = ${x + b}`,
        ]);
      } else if (kind === 'mul') {
        const a = randInt(difficulty === 'beginner' ? 3 : 6, difficulty === 'expert' ? 24 : 16);
        const x = randInt(4, difficulty === 'expert' ? 19 : 14);
        q = makeQ('miss', i, 'multiplication', difficulty, `${a} × ? = ${a * x}`, x, [
          `? = ${a * x} ÷ ${a} = ${x}`,
        ]);
      } else if (kind === 'pct') {
        const x = pick([5, 10, 15, 20, 25, 30, 40, 50, 60, 75]);
        const base = randInt(2, 12) * 20;
        const val = (x * base) / 100;
        q = makeQ('miss', i, 'percentage', difficulty, `?% of ${base} = ${val}`, x, [
          `? = (${val} × 100) ÷ ${base} = ${x}`,
        ]);
      } else {
        const x = randInt(3, difficulty === 'beginner' ? 15 : difficulty === 'expert' ? 35 : 25);
        q = makeQ('miss', i, 'square_roots', difficulty, `?² = ${x * x}`, x, [
          `Take square root: √${x * x} = ${x}`,
        ]);
      }
      guard++;
    } while (seen.has(q.prompt) && guard < 15);
    seen.add(q.prompt);
    out.push(q);
  }
  return out;
}

/** Unit Digit Finder (answers 0-9, instant speed!) */
export function generateUnitDigitQuestions(
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const seen = new Set<string>();
  const out: CalcQuestion[] = [];

  for (let i = 0; i < count; i++) {
    let q: CalcQuestion;
    let guard = 0;
    do {
      const isPower = difficulty !== 'beginner' && Math.random() < 0.55;
      if (isPower) {
        const base = randInt(12, difficulty === 'expert' ? 98 : 49);
        const exp = randInt(11, difficulty === 'expert' ? 99 : 48);
        const u = base % 10;
        const mod = exp % 4 === 0 ? 4 : exp % 4;
        const ans = Math.pow(u, mod) % 10;
        const sup = String(exp)
          .split('')
          .map((ch) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(ch)] || ch)
          .join('');
        q = makeQ(
          'unit',
          i,
          'simplification',
          difficulty,
          `Unit digit of ${base}${sup}`,
          ans,
          [
            `Take last digit of base: ${u}`,
            `Power mod 4 → ${exp} % 4 = ${exp % 4} (use ${mod})`,
            `Last digit of ${u}^${mod} (${Math.pow(u, mod)}) = ${ans}`,
          ],
          'Enter 1 digit (0–9)'
        );
      } else {
        const a = randInt(11, 89);
        const b = randInt(11, 89);
        const c = randInt(11, 89);
        const ans = ((a % 10) * (b % 10) * (c % 10)) % 10;
        q = makeQ(
          'unit',
          i,
          'multiplication',
          difficulty,
          `Unit digit: ${a} × ${b} × ${c}`,
          ans,
          [
            `Multiply last digits only: ${a % 10} × ${b % 10} × ${c % 10} = ${(a % 10) * (b % 10) * (c % 10)}`,
            `Unit digit = ${ans}`,
          ],
          'Enter 1 digit (0–9)'
        );
      }
      guard++;
    } while (seen.has(q.prompt) && guard < 15);
    seen.add(q.prompt);
    out.push(q);
  }
  return out;
}

/** Digital Sum / Digit Root (1–9) for fast option elimination */
export function generateDigitalSumQuestions(
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const seen = new Set<string>();
  const out: CalcQuestion[] = [];

  for (let i = 0; i < count; i++) {
    let q: CalcQuestion;
    let guard = 0;
    do {
      const mode = pick(['sum', 'mul'] as const);
      if (mode === 'sum') {
        const a = randInt(120, difficulty === 'expert' ? 9899 : 899);
        const b = randInt(120, difficulty === 'expert' ? 9899 : 899);
        const drA = digitRoot(a);
        const drB = digitRoot(b);
        const ans = digitRoot(drA + drB);
        q = makeQ(
          'dsum',
          i,
          'addition',
          difficulty,
          `Digit sum: ${a} + ${b}`,
          ans,
          [
            `DS(${a}) = ${drA}, DS(${b}) = ${drB}`,
            `DS(${drA} + ${drB}) = ${ans}`,
          ],
          'Cast out 9s (1–9)'
        );
      } else {
        const a = randInt(23, difficulty === 'expert' ? 498 : 98);
        const b = randInt(14, difficulty === 'expert' ? 398 : 89);
        const drA = digitRoot(a);
        const drB = digitRoot(b);
        const ans = digitRoot(drA * drB);
        q = makeQ(
          'dsum',
          i,
          'multiplication',
          difficulty,
          `Digit sum: ${a} × ${b}`,
          ans,
          [
            `DS(${a}) = ${drA}, DS(${b}) = ${drB}`,
            `DS(${drA} × ${drB}) = DS(${drA * drB}) = ${ans}`,
          ],
          'Cast out 9s (1–9)'
        );
      }
      guard++;
    } while (seen.has(q.prompt) && guard < 15);
    seen.add(q.prompt);
    out.push(q);
  }
  return out;
}

/** Running Chain Math (3–5 terms, builds DI working memory) */
export function generateChainMathQuestions(
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const terms =
    difficulty === 'beginner' ? 3 : difficulty === 'intermediate' ? 4 : 5;
  const maxVal =
    difficulty === 'beginner' ? 18 : difficulty === 'intermediate' ? 35 : difficulty === 'advanced' ? 55 : 85;
  const seen = new Set<string>();
  const out: CalcQuestion[] = [];

  for (let i = 0; i < count; i++) {
    let q: CalcQuestion;
    let guard = 0;
    do {
      let acc = randInt(Math.floor(maxVal * 0.4), maxVal);
      const exprParts = [String(acc)];
      const steps: string[] = [];
      for (let t = 1; t < terms; t++) {
        const val = randInt(4, Math.floor(maxVal * 0.7));
        const op = acc > val + 4 && Math.random() < 0.45 ? '−' : '+';
        const next = op === '+' ? acc + val : acc - val;
        exprParts.push(`${op} ${val}`);
        steps.push(`${acc} ${op} ${val} = ${next}`);
        acc = next;
      }
      q = makeQ(
        'chain',
        i,
        'mental' as CalcTopicId, // safe fallback normalized below
        difficulty,
        exprParts.join(' '),
        acc,
        steps,
        'Solve left to right'
      );
      q.topic = 'addition';
      guard++;
    } while (seen.has(q.prompt) && guard < 15);
    seen.add(q.prompt);
    out.push(q);
  }
  return out;
}

/** Non-stop 60-Second Blitz Sprint pool (120 crisp high-speed questions) */
export function generateBlitzQuestions(
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const out: CalcQuestion[] = [];
  const mulPool = generateShortcutMultiplyQuestions(Math.ceil(count * 0.25), difficulty);
  const missPool = generateMissingNumberQuestions(Math.ceil(count * 0.2), difficulty);
  const sqPool = generateBaseSquaresQuestions(Math.ceil(count * 0.15), difficulty);

  for (let i = 0; i < count; i++) {
    const r = i % 10;
    if (r === 0 || r === 5) {
      out.push(mulPool[i % mulPool.length]);
    } else if (r === 2) {
      out.push(missPool[i % missPool.length]);
    } else if (r === 7) {
      out.push(sqPool[i % sqPool.length]);
    } else if (r === 1 || r === 6) {
      // Quick add/sub
      const a = randInt(12, difficulty === 'expert' ? 99 : 65);
      const b = randInt(8, difficulty === 'expert' ? 89 : 49);
      const isAdd = Math.random() < 0.55;
      const hi = Math.max(a, b);
      const lo = Math.min(a, b);
      out.push(
        makeQ(
          'blitz',
          i,
          isAdd ? 'addition' : 'subtraction',
          difficulty,
          isAdd ? `${a} + ${b}` : `${hi} − ${lo}`,
          isAdd ? a + b : hi - lo,
          [isAdd ? `${a} + ${b} = ${a + b}` : `${hi} − ${lo} = ${hi - lo}`]
        )
      );
    } else if (r === 3 || r === 8) {
      // Quick table recall (up to 30)
      const base = randInt(2, difficulty === 'beginner' ? 12 : difficulty === 'intermediate' ? 20 : 30);
      const mult = randInt(2, 10);
      out.push(
        makeQ('blitz', i, 'tables', difficulty, `${base} × ${mult}`, base * mult, [
          `${base} × ${mult} = ${base * mult}`,
        ])
      );
    } else {
      // Quick exact %
      const pct = pick([10, 20, 25, 50]);
      const base = randInt(2, 16) * (pct === 25 ? 4 : 10);
      const ans = (pct * base) / 100;
      out.push(
        makeQ('blitz', i, 'percentage', difficulty, `${pct}% of ${base}`, ans, [
          `${pct}% of ${base} = ${ans}`,
        ])
      );
    }
  }
  return out;
}
