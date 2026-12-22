import { CalcTopicId } from './calcSpeedTypes';

export interface CalcTrickItem {
  id: string;
  title: string;
  topic: CalcTopicId;
  rule: string;
  exampleProblem: string;
  exampleSteps: string[];
  exampleAnswer: string;
}

export const CALC_TRICKS: CalcTrickItem[] = [
  {
    id: 'tr_sq5',
    title: 'Square of Numbers Ending in 5',
    topic: 'squares',
    rule: 'Multiply the leading digit(s) n by (n + 1), then attach 25 at the end.',
    exampleProblem: '75² = ?',
    exampleSteps: ['Leading digit n = 7', '7 × (7 + 1) = 7 × 8 = 56', 'Attach 25 → 5625'],
    exampleAnswer: '5625',
  },
  {
    id: 'tr_mul11',
    title: 'Fast Multiplication by 11',
    topic: 'multiplication',
    rule: 'Write first digit, add adjacent pairs, carry if ≥ 10, end with last digit.',
    exampleProblem: '54 × 11 = ?',
    exampleSteps: ['First: 5, Last: 4', 'Middle: 5 + 4 = 9', 'Combine → 594'],
    exampleAnswer: '594',
  },
  {
    id: 'tr_base100',
    title: 'Near-100 Multiplication',
    topic: 'multiplication',
    rule: 'Find deviations from 100. Cross-add for the left part; multiply deviations for the last 2 digits.',
    exampleProblem: '96 × 94 = ?',
    exampleSteps: ['96 = 100 − 4, 94 = 100 − 6', 'Left: 96 − 6 = 90', 'Right: (−4) × (−6) = 24 → 9024'],
    exampleAnswer: '9024',
  },
  {
    id: 'tr_mul25',
    title: 'Multiply by 25 in 2 Seconds',
    topic: 'multiplication',
    rule: 'Divide the number by 4 and multiply by 100 (or shift decimals).',
    exampleProblem: '68 × 25 = ?',
    exampleSteps: ['68 ÷ 4 = 17', '17 × 100 = 1700'],
    exampleAnswer: '1700',
  },
  {
    id: 'tr_pct_split',
    title: 'Split Percentage (10% + 5% + 1%)',
    topic: 'percentage',
    rule: 'Find 10% by shifting decimal left once. Halve it for 5%, divide by 10 for 1%.',
    exampleProblem: '16% of 450 = ?',
    exampleSteps: ['10% = 45', '5% = 22.5, 1% = 4.5', 'Add: 45 + 22.5 + 4.5 = 72'],
    exampleAnswer: '72',
  },
  {
    id: 'tr_frac_pct',
    title: 'Key Fraction-to-Percentage Values',
    topic: 'percentage',
    rule: 'Memorize: 1/8 = 12.5%, 3/8 = 37.5%, 5/8 = 62.5%, 1/6 ≈ 16.67%, 1/3 ≈ 33.33%.',
    exampleProblem: '37.5% of 320 = ?',
    exampleSteps: ['37.5% = 3/8', '320 ÷ 8 = 40', '40 × 3 = 120'],
    exampleAnswer: '120',
  },
  {
    id: 'tr_sqrt_pair',
    title: 'Exact Square Root Last-Digit Trick',
    topic: 'square_roots',
    rule: 'Drop last 2 digits. Match ending digit (1→1/9, 4→2/8, 5→5, 6→4/6, 9→3/7) and pick tens root below.',
    exampleProblem: '√2025 = ?',
    exampleSteps: ['Drop 25 → remaining is 20', 'Largest square ≤ 20 is 4² = 16 → tens = 4', 'Ends in 5 → ones = 5 → 45'],
    exampleAnswer: '45',
  },
  {
    id: 'tr_avg_assumed',
    title: 'Assumed Mean for Averages',
    topic: 'average',
    rule: 'Pick a round middle guess, average the small (+/−) differences, and add back to the guess.',
    exampleProblem: 'Average of 72, 75, 78, 83, 82 = ?',
    exampleSteps: ['Guess = 78', 'Diffs: −6, −3, 0, +5, +4 → sum = 0', 'Average = 78 + (0/5) = 78'],
    exampleAnswer: '78',
  },
  {
    id: 'tr_add_round',
    title: 'Round-and-Adjust Addition',
    topic: 'addition',
    rule: 'Round numbers ending in 8 or 9 up to the nearest ten, add fast, then subtract the extra.',
    exampleProblem: '347 + 198 = ?',
    exampleSteps: ['Treat 198 as 200 − 2', '347 + 200 = 547', '547 − 2 = 545'],
    exampleAnswer: '545',
  },
  {
    id: 'tr_sub_comp',
    title: 'Complement Subtraction from 1000',
    topic: 'subtraction',
    rule: 'Subtract each digit from 9, and the final non-zero digit from 10.',
    exampleProblem: '1000 − 437 = ?',
    exampleSteps: ['9 − 4 = 5', '9 − 3 = 6', '10 − 7 = 3 → 563'],
    exampleAnswer: '563',
  },
  {
    id: 'tr_div5',
    title: 'Fast Division by 5',
    topic: 'division',
    rule: 'Double the number and move the decimal one place to the left.',
    exampleProblem: '435 ÷ 5 = ?',
    exampleSteps: ['435 × 2 = 870', 'Shift decimal left → 87'],
    exampleAnswer: '87',
  },
  {
    id: 'tr_ratio_unit',
    title: 'One-Unit Method for Ratios',
    topic: 'ratio',
    rule: 'Divide total by sum of ratio parts to get 1 unit, then multiply by the asked share.',
    exampleProblem: 'Split 560 in 3:5 → 2nd share?',
    exampleSteps: ['Total parts = 3 + 5 = 8', '1 unit = 560 ÷ 8 = 70', '2nd share = 5 × 70 = 350'],
    exampleAnswer: '350',
  },
];
