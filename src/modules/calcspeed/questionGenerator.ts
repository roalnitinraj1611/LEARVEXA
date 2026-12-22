import {
  CALC_TOPICS,
  CalcDifficulty,
  CalcQuestion,
  CalcTopicId,
} from './calcSpeedTypes';
import { FRACTION_PERCENT_LIST, POWERS_GROUPS } from './calcChartsData';

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function fmtNum(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toFixed(2)));
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function makeId(topic: CalcTopicId, seq: number): string {
  return `q_${topic}_${Date.now().toString(36)}_${seq}_${Math.random().toString(36).slice(2, 5)}`;
}

function genAddition(diff: CalcDifficulty, seq: number): CalcQuestion {
  const ranges: Record<CalcDifficulty, [number, number, number]> = {
    beginner: [12, 89, 2],
    intermediate: [120, 980, 2],
    advanced: [250, 990, 3],
    expert: [1250, 8990, 3],
  };
  const [lo, hi, count] = ranges[diff];
  const nums = Array.from({ length: count }, () => randInt(lo, hi));
  const ans = nums.reduce((a, b) => a + b, 0);
  const steps: string[] = [];
  let acc = nums[0];
  for (let i = 1; i < nums.length; i++) {
    const next = acc + nums[i];
    steps.push(`${acc} + ${nums[i]} = ${next}`);
    acc = next;
  }
  return {
    id: makeId('addition', seq),
    topic: 'addition',
    difficulty: diff,
    prompt: nums.join(' + '),
    answer: ans,
    tolerance: 0,
    displayAnswer: fmtNum(ans),
    solutionSteps: steps,
  };
}

function genSubtraction(diff: CalcDifficulty, seq: number): CalcQuestion {
  const ranges: Record<CalcDifficulty, [number, number]> = {
    beginner: [20, 99],
    intermediate: [150, 990],
    advanced: [800, 4999],
    expert: [3500, 19999],
  };
  const [lo, hi] = ranges[diff];
  let a = randInt(lo, hi);
  let b = randInt(Math.floor(lo * 0.4), hi);
  if (b > a) [a, b] = [b, a];
  const ans = a - b;
  const tens = Math.floor(b / 10) * 10;
  const rem = b - tens;
  return {
    id: makeId('subtraction', seq),
    topic: 'subtraction',
    difficulty: diff,
    prompt: `${a} − ${b}`,
    answer: ans,
    tolerance: 0,
    displayAnswer: String(ans),
    solutionSteps:
      rem > 0
        ? [`Break ${b} into ${tens} + ${rem}`, `${a} − ${tens} = ${a - tens}`, `${a - tens} − ${rem} = ${ans}`]
        : [`${a} − ${b} = ${ans}`],
  };
}

function genMultiplication(diff: CalcDifficulty, seq: number): CalcQuestion {
  const pair: Record<CalcDifficulty, [[number, number], [number, number]]> = {
    beginner: [[6, 19], [2, 9]],
    intermediate: [[12, 39], [6, 15]],
    advanced: [[21, 99], [11, 29]],
    expert: [[31, 99], [21, 99]],
  };
  const [[a1, a2], [b1, b2]] = pair[diff];
  const a = randInt(a1, a2);
  const b = randInt(b1, b2);
  const ans = a * b;
  const bTens = Math.floor(b / 10) * 10;
  const bOnes = b - bTens;
  const steps =
    bTens > 0 && bOnes > 0
      ? [
          `Split ${b} = ${bTens} + ${bOnes}`,
          `${a} × ${bTens} = ${a * bTens}`,
          `${a} × ${bOnes} = ${a * bOnes}`,
          `${a * bTens} + ${a * bOnes} = ${ans}`,
        ]
      : [`${a} × ${b} = ${ans}`];
  return {
    id: makeId('multiplication', seq),
    topic: 'multiplication',
    difficulty: diff,
    prompt: `${a} × ${b}`,
    answer: ans,
    tolerance: 0,
    displayAnswer: String(ans),
    solutionSteps: steps,
  };
}

function genDivision(diff: CalcDifficulty, seq: number): CalcQuestion {
  const cfg: Record<CalcDifficulty, [[number, number], [number, number]]> = {
    beginner: [[2, 9], [3, 15]],
    intermediate: [[6, 16], [8, 28]],
    advanced: [[12, 29], [14, 48]],
    expert: [[17, 47], [22, 89]],
  };
  const [[d1, d2], [q1, q2]] = cfg[diff];
  const divisor = randInt(d1, d2);
  const quotient = randInt(q1, q2);
  const dividend = divisor * quotient;
  return {
    id: makeId('division', seq),
    topic: 'division',
    difficulty: diff,
    prompt: `${dividend} ÷ ${divisor}`,
    answer: quotient,
    tolerance: 0,
    displayAnswer: String(quotient),
    solutionSteps: [
      `Find q such that ${divisor} × q = ${dividend}`,
      `${divisor} × ${quotient} = ${dividend}`,
      `Answer = ${quotient}`,
    ],
  };
}

function genTables(diff: CalcDifficulty, seq: number): CalcQuestion {
  const range: Record<CalcDifficulty, [number, number]> = {
    beginner: [2, 12],
    intermediate: [11, 20],
    advanced: [16, 25],
    expert: [21, 30],
  };
  const [lo, hi] = range[diff];
  const base = randInt(lo, hi);
  const mult = randInt(diff === 'beginner' ? 2 : 2, 10);
  const ans = base * mult;
  return {
    id: makeId('tables', seq),
    topic: 'tables',
    difficulty: diff,
    prompt: `${base} × ${mult}`,
    hint: 'Table recall (up to 30)',
    answer: ans,
    tolerance: 0,
    displayAnswer: String(ans),
    solutionSteps: [
      `${base} × 10 = ${base * 10}`,
      mult === 10
        ? `Result = ${ans}`
        : `${base} × ${10 - mult} = ${base * (10 - mult)} → ${base * 10} − ${base * (10 - mult)} = ${ans}`,
    ],
  };
}

function genSquares(diff: CalcDifficulty, seq: number): CalcQuestion {
  const range: Record<CalcDifficulty, [number, number]> = {
    beginner: [2, 25],
    intermediate: [21, 50],
    advanced: [45, 75],
    expert: [65, 100],
  };
  const [lo, hi] = range[diff];
  const n = randInt(lo, hi);
  const ans = n * n;
  const near = Math.round(n / 10) * 10;
  const diffVal = n - near;
  return {
    id: makeId('squares', seq),
    topic: 'squares',
    difficulty: diff,
    prompt: `${n}²`,
    answer: ans,
    tolerance: 0,
    displayAnswer: String(ans),
    solutionSteps:
      diffVal !== 0
        ? [
            `Use (a ± b)² with a = ${near}, b = ${Math.abs(diffVal)}`,
            `${near}² ${diffVal > 0 ? '+' : '−'} 2×${near}×${Math.abs(diffVal)} + ${diffVal * diffVal}`,
            `${near * near} ${diffVal > 0 ? '+' : '−'} ${2 * near * Math.abs(diffVal)} + ${diffVal * diffVal} = ${ans}`,
          ]
        : [`${n} × ${n} = ${ans}`],
  };
}

function genCubes(diff: CalcDifficulty, seq: number): CalcQuestion {
  const range: Record<CalcDifficulty, [number, number]> = {
    beginner: [2, 12],
    intermediate: [11, 20],
    advanced: [18, 30],
    expert: [25, 40],
  };
  const [lo, hi] = range[diff];
  const n = randInt(lo, hi);
  const ans = n * n * n;
  return {
    id: makeId('cubes', seq),
    topic: 'cubes',
    difficulty: diff,
    prompt: `${n}³`,
    answer: ans,
    tolerance: 0,
    displayAnswer: String(ans),
    solutionSteps: [`${n}² = ${n * n}`, `${n * n} × ${n} = ${ans}`],
  };
}

function genSquareRoots(diff: CalcDifficulty, seq: number): CalcQuestion {
  const range: Record<CalcDifficulty, [number, number]> = {
    beginner: [2, 25],
    intermediate: [21, 50],
    advanced: [45, 75],
    expert: [65, 100],
  };
  const [lo, hi] = range[diff];
  const root = randInt(lo, hi);
  const sq = root * root;
  const lastDigit = sq % 10;
  return {
    id: makeId('square_roots', seq),
    topic: 'square_roots',
    difficulty: diff,
    prompt: `√${sq}`,
    answer: root,
    tolerance: 0,
    displayAnswer: String(root),
    solutionSteps: [
      `Last digit of ${sq} is ${lastDigit}`,
      `Group digits from right: √${sq} lies between nearest ten squares`,
      `Verify: ${root} × ${root} = ${sq}`,
    ],
  };
}

function genPercentage(diff: CalcDifficulty, seq: number): CalcQuestion {
  if (diff === 'beginner') {
    const pct = pick([10, 20, 25, 50, 75, 30, 40]);
    const base = randInt(2, 20) * (pct === 25 || pct === 75 ? 4 : 10);
    const ans = round2((pct * base) / 100);
    return {
      id: makeId('percentage', seq),
      topic: 'percentage',
      difficulty: diff,
      prompt: `${pct}% of ${base}`,
      answer: ans,
      tolerance: 0.01,
      displayAnswer: fmtNum(ans),
      solutionSteps: [`10% of ${base} = ${fmtNum(base / 10)}`, `${pct}% of ${base} = (${pct} × ${base}) / 100 = ${fmtNum(ans)}`],
    };
  }
  const pctList =
    diff === 'intermediate'
      ? [5, 12, 15, 18, 22, 35, 45, 60, 80]
      : diff === 'advanced'
      ? [12.5, 16, 24, 32, 37.5, 48, 62.5, 72]
      : [14, 17, 23, 28, 37.5, 44, 67, 83, 87.5];
  const pct = pick(pctList);
  const mult = pct === 12.5 || pct === 37.5 || pct === 62.5 || pct === 87.5 ? 8 : 50;
  const base = randInt(2, diff === 'expert' ? 24 : 14) * mult;
  const ans = round2((pct * base) / 100);
  return {
    id: makeId('percentage', seq),
    topic: 'percentage',
    difficulty: diff,
    prompt: `${pct}% of ${base}`,
    hint: 'Exact decimal if needed',
    answer: ans,
    tolerance: 0.01,
    displayAnswer: fmtNum(ans),
    solutionSteps: [
      `(${pct} × ${base}) ÷ 100`,
      `${fmtNum(pct * base)} ÷ 100 = ${fmtNum(ans)}`,
    ],
  };
}

function genFraction(diff: CalcDifficulty, seq: number): CalcQuestion {
  const denPool =
    diff === 'beginner'
      ? [2, 4, 5, 10]
      : diff === 'intermediate'
      ? [2, 4, 5, 8, 10, 20]
      : [4, 5, 8, 10, 16, 20, 25];
  const d1 = pick(denPool);
  const d2 = pick(denPool);
  const n1 = randInt(1, Math.min(d1 * 2 - 1, 15));
  const n2 = randInt(1, Math.min(d2 * 2 - 1, 15));
  const isAdd = Math.random() < 0.65;
  const num = isAdd ? n1 * d2 + n2 * d1 : Math.abs(n1 * d2 - n2 * d1);
  const den = d1 * d2;
  const g = gcd(num, den);
  const sn = num / g;
  const sd = den / g;
  const ans = round2(sn / sd);
  const pStr = isAdd
    ? `${n1}/${d1} + ${n2}/${d2}`
    : n1 * d2 >= n2 * d1
    ? `${n1}/${d1} − ${n2}/${d2}`
    : `${n2}/${d2} − ${n1}/${d1}`;

  return {
    id: makeId('fraction', seq),
    topic: 'fraction',
    difficulty: diff,
    prompt: pStr,
    hint: 'Answer as decimal (2 dp)',
    answer: ans,
    tolerance: 0.02,
    displayAnswer: fmtNum(ans),
    solutionSteps: [
      `Common denominator = ${den}`,
      `Result fraction = ${num}/${den} = ${sn}/${sd}`,
      `In decimal ≈ ${fmtNum(ans)}`,
    ],
  };
}

function genDecimal(diff: CalcDifficulty, seq: number): CalcQuestion {
  const scale = diff === 'beginner' ? 10 : 100;
  const op = pick(['+', '−', '×'] as const);
  if (op === '×') {
    const a = randInt(11, diff === 'expert' ? 99 : 49) / 10;
    const b = randInt(2, diff === 'beginner' ? 9 : 19) / (diff === 'beginner' ? 1 : 10);
    const ans = round2(a * b);
    return {
      id: makeId('decimal', seq),
      topic: 'decimal',
      difficulty: diff,
      prompt: `${a} × ${b}`,
      hint: 'Up to 2 decimals',
      answer: ans,
      tolerance: 0.01,
      displayAnswer: fmtNum(ans),
      solutionSteps: [
        `Ignore decimals and multiply integers`,
        `Place decimal back → ${fmtNum(ans)}`,
      ],
    };
  }
  let a = randInt(15, diff === 'expert' ? 950 : 250) / scale;
  let b = randInt(12, diff === 'expert' ? 850 : 220) / scale;
  if (op === '−' && b > a) [a, b] = [b, a];
  const ans = round2(op === '+' ? a + b : a - b);
  return {
    id: makeId('decimal', seq),
    topic: 'decimal',
    difficulty: diff,
    prompt: `${a} ${op} ${b}`,
    hint: 'Up to 2 decimals',
    answer: ans,
    tolerance: 0.01,
    displayAnswer: fmtNum(ans),
    solutionSteps: [`Align decimal points`, `${a} ${op} ${b} = ${fmtNum(ans)}`],
  };
}

function genBodmas(diff: CalcDifficulty, seq: number): CalcQuestion {
  if (diff === 'beginner') {
    const a = randInt(4, 20);
    const b = randInt(2, 9);
    const c = randInt(2, 9);
    const ans = a + b * c;
    return {
      id: makeId('bodmas', seq),
      topic: 'bodmas',
      difficulty: diff,
      prompt: `${a} + ${b} × ${c}`,
      answer: ans,
      tolerance: 0,
      displayAnswer: String(ans),
      solutionSteps: [`Multiply first: ${b} × ${c} = ${b * c}`, `Then add: ${a} + ${b * c} = ${ans}`],
    };
  }
  if (diff === 'intermediate') {
    const b = randInt(2, 8);
    const q = randInt(3, 12);
    const c = randInt(2, 10);
    const d = randInt(2, 15);
    const a = b * q;
    const ans = q + c * d;
    return {
      id: makeId('bodmas', seq),
      topic: 'bodmas',
      difficulty: diff,
      prompt: `${a} ÷ ${b} + ${c} × ${d}`,
      answer: ans,
      tolerance: 0,
      displayAnswer: String(ans),
      solutionSteps: [
        `Divide: ${a} ÷ ${b} = ${q}`,
        `Multiply: ${c} × ${d} = ${c * d}`,
        `Add: ${q} + ${c * d} = ${ans}`,
      ],
    };
  }
  const x = randInt(4, 15);
  const y = randInt(2, 12);
  const mult = randInt(2, diff === 'expert' ? 9 : 6);
  const root = randInt(3, diff === 'expert' ? 12 : 8);
  const sub = randInt(3, 18);
  const ans = (x + y) * mult + root - sub;
  return {
    id: makeId('bodmas', seq),
    topic: 'bodmas',
    difficulty: diff,
    prompt: `(${x} + ${y}) × ${mult} + √${root * root} − ${sub}`,
    answer: ans,
    tolerance: 0,
    displayAnswer: String(ans),
    solutionSteps: [
      `Bracket: ${x} + ${y} = ${x + y}`,
      `Order/Root: √${root * root} = ${root}`,
      `Multiply: ${x + y} × ${mult} = ${(x + y) * mult}`,
      `${(x + y) * mult} + ${root} − ${sub} = ${ans}`,
    ],
  };
}

function genSimplification(diff: CalcDifficulty, seq: number): CalcQuestion {
  const n = randInt(diff === 'beginner' ? 3 : 6, diff === 'expert' ? 22 : 14);
  const sq = n * n;
  const pct = pick([10, 20, 25, 50]);
  const base = randInt(2, diff === 'expert' ? 16 : 8) * 20;
  const pctVal = (pct * base) / 100;
  const add = randInt(5, 35);
  const ans = sq + pctVal - add;
  return {
    id: makeId('simplification', seq),
    topic: 'simplification',
    difficulty: diff,
    prompt: `${n}² + ${pct}% of ${base} − ${add}`,
    answer: ans,
    tolerance: 0,
    displayAnswer: fmtNum(ans),
    solutionSteps: [
      `${n}² = ${sq}`,
      `${pct}% of ${base} = ${fmtNum(pctVal)}`,
      `${sq} + ${fmtNum(pctVal)} − ${add} = ${fmtNum(ans)}`,
    ],
  };
}

function genRatio(diff: CalcDifficulty, seq: number): CalcQuestion {
  const r1 = randInt(1, diff === 'beginner' ? 5 : 9);
  const r2 = randInt(1, diff === 'beginner' ? 5 : 9);
  const unit = randInt(diff === 'beginner' ? 3 : 6, diff === 'expert' ? 45 : 22);
  const total = (r1 + r2) * unit;
  const askFirst = Math.random() < 0.5;
  const ans = askFirst ? r1 * unit : r2 * unit;
  return {
    id: makeId('ratio', seq),
    topic: 'ratio',
    difficulty: diff,
    prompt: `Split ${total} in ${r1}:${r2}. Find ${askFirst ? '1st' : '2nd'} part`,
    answer: ans,
    tolerance: 0,
    displayAnswer: String(ans),
    solutionSteps: [
      `Sum of ratio parts = ${r1} + ${r2} = ${r1 + r2}`,
      `1 part = ${total} ÷ ${r1 + r2} = ${unit}`,
      `${askFirst ? '1st' : '2nd'} part = ${askFirst ? r1 : r2} × ${unit} = ${ans}`,
    ],
  };
}

function genAverage(diff: CalcDifficulty, seq: number): CalcQuestion {
  const count = diff === 'beginner' ? 3 : diff === 'intermediate' ? 4 : 5;
  const targetMean = randInt(diff === 'beginner' ? 8 : 25, diff === 'expert' ? 140 : 80);
  const spread = diff === 'beginner' ? 6 : 18;
  const nums: number[] = [];
  let sum = 0;
  for (let i = 0; i < count - 1; i++) {
    const v = Math.max(1, targetMean + randInt(-spread, spread));
    nums.push(v);
    sum += v;
  }
  const last = targetMean * count - sum;
  if (last <= 0) {
    // Fallback safe positive set
    const base = randInt(10, 50);
    const fixed = Array.from({ length: count }, (_, i) => base + i * 2);
    const fSum = fixed.reduce((a, b) => a + b, 0);
    const fMean = fSum / count;
    return {
      id: makeId('average', seq),
      topic: 'average',
      difficulty: diff,
      prompt: `Average of ${fixed.join(', ')}`,
      answer: round2(fMean),
      tolerance: 0.01,
      displayAnswer: fmtNum(fMean),
      solutionSteps: [`Sum = ${fSum}`, `Average = ${fSum} ÷ ${count} = ${fmtNum(fMean)}`],
    };
  }
  nums.push(last);
  const totalSum = nums.reduce((a, b) => a + b, 0);
  return {
    id: makeId('average', seq),
    topic: 'average',
    difficulty: diff,
    prompt: `Average of ${nums.join(', ')}`,
    answer: targetMean,
    tolerance: 0,
    displayAnswer: String(targetMean),
    solutionSteps: [`Sum = ${totalSum}`, `Average = ${totalSum} ÷ ${count} = ${targetMean}`],
  };
}

function genApproximation(diff: CalcDifficulty, seq: number): CalcQuestion {
  const aBase = randInt(diff === 'beginner' ? 20 : 120, diff === 'expert' ? 880 : 480);
  const bBase = randInt(diff === 'beginner' ? 12 : 45, diff === 'expert' ? 390 : 180);
  const aNoise = pick([-0.92, -0.88, 0.06, 0.09, 0.94, 1.05]);
  const bNoise = pick([-0.95, 0.07, 0.11, 0.92]);
  const aDisp = Number((aBase + aNoise).toFixed(2));
  const bDisp = Number((bBase + bNoise).toFixed(2));
  const aRound = Math.round(aDisp);
  const bRound = Math.round(bDisp);
  const op = Math.random() < 0.55 ? '+' : '−';
  const ans = op === '+' ? aRound + bRound : aRound - bRound;

  return {
    id: makeId('approximation', seq),
    topic: 'approximation',
    difficulty: diff,
    prompt: `${aDisp} ${op} ${bDisp} ≈ ?`,
    hint: 'Nearest integer (±1 ok)',
    answer: ans,
    tolerance: 1,
    displayAnswer: String(ans),
    solutionSteps: [
      `Round ${aDisp} ≈ ${aRound}`,
      `Round ${bDisp} ≈ ${bRound}`,
      `${aRound} ${op} ${bRound} = ${ans}`,
    ],
  };
}

const GENERATORS: Record<CalcTopicId, (diff: CalcDifficulty, seq: number) => CalcQuestion> = {
  addition: genAddition,
  subtraction: genSubtraction,
  multiplication: genMultiplication,
  division: genDivision,
  tables: genTables,
  squares: genSquares,
  cubes: genCubes,
  square_roots: genSquareRoots,
  percentage: genPercentage,
  fraction: genFraction,
  decimal: genDecimal,
  bodmas: genBodmas,
  simplification: genSimplification,
  ratio: genRatio,
  average: genAverage,
  approximation: genApproximation,
};

export function generateQuestionForTopic(
  topic: CalcTopicId,
  difficulty: CalcDifficulty,
  seq: number
): CalcQuestion {
  return GENERATORS[topic](difficulty, seq);
}

export function generateQuestionSet(
  count: number,
  difficulty: CalcDifficulty,
  topic: CalcTopicId | 'mixed'
): CalcQuestion[] {
  const result: CalcQuestion[] = [];
  const seenPrompts = new Set<string>();
  const allTopicIds = CALC_TOPICS.map((t) => t.id);

  for (let i = 0; i < count; i++) {
    let attempts = 0;
    let q: CalcQuestion;
    do {
      const chosenTopic = topic === 'mixed' ? pick(allTopicIds) : topic;
      q = generateQuestionForTopic(chosenTopic, difficulty, i);
      attempts++;
    } while (seenPrompts.has(q.prompt) && attempts < 12);
    seenPrompts.add(q.prompt);
    result.push(q);
  }
  return result;
}

export function checkNumericAnswer(
  rawInput: string,
  question: CalcQuestion
): { parsed: number | null; isCorrect: boolean } {
  const cleaned = rawInput.trim().replace(/,/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') {
    return { parsed: null, isCorrect: false };
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num)) {
    return { parsed: null, isCorrect: false };
  }
  const diff = Math.abs(num - question.answer);
  const tol = Math.max(question.tolerance, 1e-6);
  return { parsed: num, isCorrect: diff <= tol };
}

export type LiveInputStatus = 'pending' | 'correct' | 'wrong';

/**
 * Evaluates a user's in-progress answer so exact matches auto-advance
 * immediately when typed, while wrong full-length answers trigger retry
 * feedback without prematurely failing partial entries.
 */
export function evaluateLiveInput(
  rawInput: string,
  question: CalcQuestion
): LiveInputStatus {
  const cleaned = rawInput.trim().replace(/,/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.' || cleaned.endsWith('.')) {
    return 'pending';
  }

  const { parsed, isCorrect } = checkNumericAnswer(cleaned, question);
  if (parsed === null) return 'pending';

  // Exact integer questions (tolerance === 0)
  if (question.tolerance === 0) {
    if (isCorrect) return 'correct';
    const target = question.displayAnswer;
    const isLeadingZero =
      cleaned.startsWith('0') && cleaned.length > 1 && !target.startsWith('0');
    if (isLeadingZero) return 'pending';
    // Only auto-flag wrong when user has typed at least the full length of the expected answer
    if (
      target.startsWith('-') === cleaned.startsWith('-') &&
      cleaned.replace('-', '').length >= target.replace('-', '').length
    ) {
      return 'wrong';
    }
    return 'pending';
  }

  // Decimal / Fraction-Percent / Approximation questions (tolerance > 0)
  if (cleaned === question.displayAnswer) return 'correct';
  if (
    question.tolerance < 0.5 &&
    isCorrect &&
    cleaned.length >= question.displayAnswer.length
  ) {
    return 'correct';
  }

  return 'pending';
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateTablesRangeQuestions(
  minBase: number,
  maxBase: number,
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const lo = Math.max(2, Math.min(30, minBase));
  const hi = Math.max(lo, Math.min(30, maxBase));
  const pairs: Array<[number, number]> = [];
  for (let b = lo; b <= hi; b++) {
    for (let m = 2; m <= 10; m++) {
      pairs.push([b, m]);
    }
  }
  const pool = shuffle(pairs);
  const result: CalcQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const [base, mult] = pool[i % pool.length];
    const ans = base * mult;
    result.push({
      id: makeId('tables', i),
      topic: 'tables',
      difficulty,
      prompt: `${base} × ${mult}`,
      hint: lo === hi ? `Table of ${lo}` : `Tables ${lo}–${hi}`,
      answer: ans,
      tolerance: 0,
      displayAnswer: String(ans),
      solutionSteps: [
        `${base} × 10 = ${base * 10}`,
        mult === 10
          ? `Answer = ${ans}`
          : `${base} × ${10 - mult} = ${base * (10 - mult)} → ${base * 10} − ${base * (10 - mult)} = ${ans}`,
      ],
    });
  }
  return result;
}

export function generateSquaresRangeQuestions(
  minN: number,
  maxN: number,
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const lo = Math.max(1, Math.min(100, minN));
  const hi = Math.max(lo, Math.min(100, maxN));
  const nums = shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i));
  const result: CalcQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const n = nums[i % nums.length];
    const ans = n * n;
    const near = Math.round(n / 10) * 10;
    const d = n - near;
    result.push({
      id: makeId('squares', i),
      topic: 'squares',
      difficulty,
      prompt: `${n}²`,
      hint: `Squares ${lo}–${hi}`,
      answer: ans,
      tolerance: 0,
      displayAnswer: String(ans),
      solutionSteps:
        d !== 0
          ? [
              `Use (${near} ${d > 0 ? '+' : '−'} ${Math.abs(d)})²`,
              `${near * near} ${d > 0 ? '+' : '−'} ${2 * near * Math.abs(d)} + ${d * d} = ${ans}`,
            ]
          : [`${n} × ${n} = ${ans}`],
    });
  }
  return result;
}

export function generateSquareRootsRangeQuestions(
  minN: number,
  maxN: number,
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const lo = Math.max(1, Math.min(100, minN));
  const hi = Math.max(lo, Math.min(100, maxN));
  const nums = shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i));
  const result: CalcQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const root = nums[i % nums.length];
    const sq = root * root;
    result.push({
      id: makeId('square_roots', i),
      topic: 'square_roots',
      difficulty,
      prompt: `√${sq}`,
      hint: `Roots ${lo}–${hi}`,
      answer: root,
      tolerance: 0,
      displayAnswer: String(root),
      solutionSteps: [
        `Last digit of ${sq} is ${sq % 10}`,
        `Verify: ${root} × ${root} = ${sq}`,
      ],
    });
  }
  return result;
}

export function generateCubesRangeQuestions(
  minN: number,
  maxN: number,
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const lo = Math.max(1, Math.min(40, minN));
  const hi = Math.max(lo, Math.min(40, maxN));
  const nums = shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i));
  const result: CalcQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const n = nums[i % nums.length];
    const ans = n * n * n;
    result.push({
      id: makeId('cubes', i),
      topic: 'cubes',
      difficulty,
      prompt: `${n}³`,
      hint: `Cubes ${lo}–${hi}`,
      answer: ans,
      tolerance: 0,
      displayAnswer: String(ans),
      solutionSteps: [`${n}² = ${n * n}`, `${n * n} × ${n} = ${ans}`],
    });
  }
  return result;
}

export function generateCubeRootsRangeQuestions(
  minN: number,
  maxN: number,
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const lo = Math.max(1, Math.min(40, minN));
  const hi = Math.max(lo, Math.min(40, maxN));
  const nums = shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i));
  const result: CalcQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const root = nums[i % nums.length];
    const cube = root * root * root;
    result.push({
      id: makeId('cubes', i),
      topic: 'cubes',
      difficulty,
      prompt: `∛${cube}`,
      hint: `Cube roots ${lo}–${hi}`,
      answer: root,
      tolerance: 0,
      displayAnswer: String(root),
      solutionSteps: [
        `Last digit of ${cube} is ${cube % 10} (maps directly to cube-root last digit)`,
        `Verify: ${root}³ = ${cube}`,
      ],
    });
  }
  return result;
}

export function generateFractionPercentQuestions(
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const pool = shuffle(FRACTION_PERCENT_LIST);
  const result: CalcQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const entry = pool[i % pool.length];
    const isExact = Number.isInteger(entry.percent);
    result.push({
      id: makeId('percentage', i),
      topic: 'percentage',
      difficulty,
      prompt: `${entry.label} = ?%`,
      hint: isExact ? 'Enter % number' : 'Round to 2 decimals',
      answer: entry.percent,
      tolerance: isExact ? 0 : 0.15,
      displayAnswer: String(entry.percent),
      solutionSteps: [
        `Multiply by 100: (${entry.num} × 100) ÷ ${entry.den}`,
        `Result ≈ ${entry.percentLabel}`,
      ],
    });
  }
  return result;
}

export function generatePowersQuestions(
  count: number,
  difficulty: CalcDifficulty
): CalcQuestion[] {
  const all = shuffle(POWERS_GROUPS.flatMap((g) => g.entries));
  const result: CalcQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const e = all[i % all.length];
    const sup = String(e.exp)
      .split('')
      .map((ch) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(ch)] || ch)
      .join('');
    result.push({
      id: makeId('simplification', i),
      topic: 'simplification',
      difficulty,
      prompt: `${e.base}${sup}`,
      hint: 'Power value recall',
      answer: e.value,
      tolerance: 0,
      displayAnswer: String(e.value),
      solutionSteps: [
        `Multiply ${e.base} by itself ${e.exp} time(s)`,
        `${e.base}${sup} = ${e.value}`,
      ],
    });
  }
  return result;
}
