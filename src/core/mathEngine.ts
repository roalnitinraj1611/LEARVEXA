/**
 * Pure offline BODMAS / Scientific Expression Evaluator.
 * Supports: +, -, *, /, ^, %, !, (), sin, cos, tan, log, ln, sqrt, pi, e
 * Zero eval() usage; handles DEG/RAD trigonometric modes and floating-point cleanup.
 */

export type AngleMode = 'DEG' | 'RAD';

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  'π': Math.PI,
  e: Math.E,
};

const FUNCTIONS = new Set(['sin', 'cos', 'tan', 'log', 'ln', 'sqrt']);

function tokenize(raw: string): Token[] {
  const expr = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/√/g, 'sqrt')
    .replace(/π/g, 'pi')
    .trim();

  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        if (expr[i] === '.') dotCount++;
        if (dotCount > 1) throw new Error('Invalid decimal number');
        numStr += expr[i];
        i++;
      }
      if (numStr === '.') throw new Error('Invalid decimal point');
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error('Number overflow');
      tokens.push({ type: 'num', value: val });
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[a-zA-Z]/.test(expr[i])) {
        ident += expr[i].toLowerCase();
        i++;
      }
      if (!FUNCTIONS.has(ident) && !(ident in CONSTANTS)) {
        throw new Error(`Unknown symbol "${ident}"`);
      }
      tokens.push({ type: 'ident', value: ident });
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    if ('+-*/^%!'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    throw new Error(`Unexpected character "${ch}"`);
  }

  // Insert implicit multiplication tokens: e.g., 2(3), (2)(3), 2pi, 2sin(30), pi(2), 5!2
  const normalized: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const cur = tokens[idx];
    const prev = normalized[normalized.length - 1];
    if (prev) {
      const prevEndsValue =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && prev.value in CONSTANTS) ||
        (prev.type === 'op' && (prev.value === '!' || prev.value === '%'));
      const curStartsValue =
        cur.type === 'lparen' || cur.type === 'ident' || cur.type === 'num';

      if (prevEndsValue && curStartsValue) {
        normalized.push({ type: 'op', value: '*' });
      }
    }
    normalized.push(cur);
  }

  return normalized;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) {
    throw new Error('Factorial requires a non-negative integer');
  }
  if (n > 170) {
    throw new Error('Factorial overflow (max 170!)');
  }
  let res = 1;
  for (let k = 2; k <= n; k++) res *= k;
  return res;
}

export function formatCalculatorNumber(num: number): string {
  if (!Number.isFinite(num)) throw new Error('Math error (result undefined)');
  // Clean floating point noise like sin(pi) = 1.22e-16 or 0.1 + 0.2 = 0.30000000000000004
  const rounded = Math.abs(num) < 1e-12 ? 0 : Number(num.toPrecision(12));
  if (Math.abs(rounded) >= 1e12 || (rounded !== 0 && Math.abs(rounded) < 1e-8)) {
    return rounded.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return String(rounded);
}

export function evaluateBodmasExpression(
  expression: string,
  angleMode: AngleMode
): string {
  if (!expression.trim()) throw new Error('Enter an expression');
  const tokens = tokenize(expression);
  if (tokens.length === 0) throw new Error('Enter an expression');

  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => tokens[pos++];

  // BODMAS Grammar:
  // expr       := term (('+' | '-') term)*
  // term       := unary (('*' | '/') unary)*
  // unary      := ('+' | '-') unary | power
  // power      := postfix ('^' unary)?       (right-associative, binds tighter than unary -)
  // postfix    := primary ('!' | '%')*
  // primary    := num | const | func '(' expr ')' | '(' expr ')'

  function parseExpr(): number {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseUnary();
    while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[*/]$/)) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parseUnary();
      if (op === '*') {
        left = left * right;
      } else {
        if (Math.abs(right) < 1e-15) throw new Error('Cannot divide by zero');
        left = left / right;
      }
    }
    return left;
  }

  function parseUnary(): number {
    const next = peek();
    if (next?.type === 'op' && (next.value === '+' || next.value === '-')) {
      consume();
      const val = parseUnary();
      return next.value === '-' ? -val : val;
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePostfix();
    const next = peek();
    if (next?.type === 'op' && next.value === '^') {
      consume();
      const exp = parseUnary();
      const res = Math.pow(base, exp);
      if (!Number.isFinite(res)) throw new Error('Power domain error');
      return res;
    }
    return base;
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (
      peek()?.type === 'op' &&
      ((peek() as { type: 'op'; value: string }).value === '!' ||
        (peek() as { type: 'op'; value: string }).value === '%')
    ) {
      const op = (consume() as { type: 'op'; value: string }).value;
      if (op === '!') {
        val = factorial(val);
      } else if (op === '%') {
        val = val / 100;
      }
    }
    return val;
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Incomplete expression');

    if (tok.type === 'num') {
      consume();
      return tok.value;
    }

    if (tok.type === 'ident') {
      consume();
      if (tok.value in CONSTANTS) {
        return CONSTANTS[tok.value];
      }
      if (FUNCTIONS.has(tok.value)) {
        const open = peek();
        let arg: number;
        if (open?.type === 'lparen') {
          consume();
          arg = parseExpr();
          const close = peek();
          if (close?.type !== 'rparen') throw new Error('Missing closing bracket )');
          consume();
        } else {
          arg = parseUnary();
        }

        const rad = angleMode === 'DEG' ? (arg * Math.PI) / 180 : arg;
        switch (tok.value) {
          case 'sin':
            return Math.sin(rad);
          case 'cos':
            return Math.cos(rad);
          case 'tan': {
            const cosVal = Math.cos(rad);
            if (Math.abs(cosVal) < 1e-12) throw new Error('tan undefined at 90° / π/2');
            return Math.tan(rad);
          }
          case 'log':
            if (arg <= 0) throw new Error('log domain requires > 0');
            return Math.log10(arg);
          case 'ln':
            if (arg <= 0) throw new Error('ln domain requires > 0');
            return Math.log(arg);
          case 'sqrt':
            if (arg < 0) throw new Error('Square root of negative number');
            return Math.sqrt(arg);
          default:
            throw new Error(`Unsupported function "${tok.value}"`);
        }
      }
    }

    if (tok.type === 'lparen') {
      consume();
      const val = parseExpr();
      const close = peek();
      if (close?.type !== 'rparen') throw new Error('Missing closing bracket )');
      consume();
      return val;
    }

    throw new Error('Invalid syntax');
  }

  const result = parseExpr();
  if (pos < tokens.length) {
    throw new Error('Unexpected trailing token or mismatched bracket');
  }

  return formatCalculatorNumber(result);
}
