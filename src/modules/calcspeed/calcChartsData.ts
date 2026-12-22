export interface FractionPercentEntry {
  num: number;
  den: number;
  label: string;
  percent: number;
  percentLabel: string;
  decimalLabel: string;
}

export const FRACTION_PERCENT_LIST: FractionPercentEntry[] = [
  { num: 1, den: 2, label: '1/2', percent: 50, percentLabel: '50%', decimalLabel: '0.50' },
  { num: 1, den: 3, label: '1/3', percent: 33.33, percentLabel: '33.33%', decimalLabel: '0.333' },
  { num: 2, den: 3, label: '2/3', percent: 66.67, percentLabel: '66.67%', decimalLabel: '0.667' },
  { num: 1, den: 4, label: '1/4', percent: 25, percentLabel: '25%', decimalLabel: '0.25' },
  { num: 3, den: 4, label: '3/4', percent: 75, percentLabel: '75%', decimalLabel: '0.75' },
  { num: 1, den: 5, label: '1/5', percent: 20, percentLabel: '20%', decimalLabel: '0.20' },
  { num: 2, den: 5, label: '2/5', percent: 40, percentLabel: '40%', decimalLabel: '0.40' },
  { num: 3, den: 5, label: '3/5', percent: 60, percentLabel: '60%', decimalLabel: '0.60' },
  { num: 4, den: 5, label: '4/5', percent: 80, percentLabel: '80%', decimalLabel: '0.80' },
  { num: 1, den: 6, label: '1/6', percent: 16.67, percentLabel: '16.67%', decimalLabel: '0.167' },
  { num: 5, den: 6, label: '5/6', percent: 83.33, percentLabel: '83.33%', decimalLabel: '0.833' },
  { num: 1, den: 7, label: '1/7', percent: 14.29, percentLabel: '14.29%', decimalLabel: '0.143' },
  { num: 2, den: 7, label: '2/7', percent: 28.57, percentLabel: '28.57%', decimalLabel: '0.286' },
  { num: 3, den: 7, label: '3/7', percent: 42.86, percentLabel: '42.86%', decimalLabel: '0.429' },
  { num: 1, den: 8, label: '1/8', percent: 12.5, percentLabel: '12.5%', decimalLabel: '0.125' },
  { num: 3, den: 8, label: '3/8', percent: 37.5, percentLabel: '37.5%', decimalLabel: '0.375' },
  { num: 5, den: 8, label: '5/8', percent: 62.5, percentLabel: '62.5%', decimalLabel: '0.625' },
  { num: 7, den: 8, label: '7/8', percent: 87.5, percentLabel: '87.5%', decimalLabel: '0.875' },
  { num: 1, den: 9, label: '1/9', percent: 11.11, percentLabel: '11.11%', decimalLabel: '0.111' },
  { num: 1, den: 10, label: '1/10', percent: 10, percentLabel: '10%', decimalLabel: '0.10' },
  { num: 1, den: 11, label: '1/11', percent: 9.09, percentLabel: '9.09%', decimalLabel: '0.091' },
  { num: 1, den: 12, label: '1/12', percent: 8.33, percentLabel: '8.33%', decimalLabel: '0.083' },
  { num: 1, den: 14, label: '1/14', percent: 7.14, percentLabel: '7.14%', decimalLabel: '0.071' },
  { num: 1, den: 15, label: '1/15', percent: 6.67, percentLabel: '6.67%', decimalLabel: '0.067' },
  { num: 1, den: 16, label: '1/16', percent: 6.25, percentLabel: '6.25%', decimalLabel: '0.0625' },
  { num: 1, den: 20, label: '1/20', percent: 5, percentLabel: '5%', decimalLabel: '0.05' },
  { num: 1, den: 25, label: '1/25', percent: 4, percentLabel: '4%', decimalLabel: '0.04' },
];

export interface PowerEntry {
  base: number;
  exp: number;
  value: number;
}

export const POWERS_GROUPS: Array<{ title: string; base: number; entries: PowerEntry[] }> = [
  {
    title: 'Powers of 2',
    base: 2,
    entries: Array.from({ length: 12 }, (_, i) => ({
      base: 2,
      exp: i + 1,
      value: Math.pow(2, i + 1),
    })),
  },
  {
    title: 'Powers of 3',
    base: 3,
    entries: Array.from({ length: 7 }, (_, i) => ({
      base: 3,
      exp: i + 1,
      value: Math.pow(3, i + 1),
    })),
  },
  {
    title: 'Powers of 5',
    base: 5,
    entries: Array.from({ length: 5 }, (_, i) => ({
      base: 5,
      exp: i + 1,
      value: Math.pow(5, i + 1),
    })),
  },
];

export const PYTHAGOREAN_TRIPLETS: Array<[number, number, number]> = [
  [3, 4, 5],
  [5, 12, 13],
  [7, 24, 25],
  [8, 15, 17],
  [9, 40, 41],
  [11, 60, 61],
  [12, 35, 37],
  [13, 84, 85],
  [16, 63, 65],
  [20, 21, 29],
  [28, 45, 53],
  [33, 56, 65],
];

export const DIVISIBILITY_RULES: Array<{ divisor: string; rule: string }> = [
  { divisor: '3', rule: 'Sum of all digits is divisible by 3.' },
  { divisor: '4', rule: 'Last 2 digits form a number divisible by 4.' },
  { divisor: '6', rule: 'Divisible by both 2 (even) and 3.' },
  { divisor: '7', rule: 'Double last digit and subtract from remaining number.' },
  { divisor: '8', rule: 'Last 3 digits form a number divisible by 8.' },
  { divisor: '9', rule: 'Sum of all digits is divisible by 9.' },
  { divisor: '11', rule: 'Difference of alternating digit sums is 0 or multiple of 11.' },
  { divisor: '12', rule: 'Divisible by both 3 and 4.' },
];
