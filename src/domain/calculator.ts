import { toMinor, type Minor } from './money';

/**
 * Tiny calculator for the amount keypad. The expression is kept as the string the user sees,
 * e.g. "120,5+30×2" or "384−3%". Operators: + − × ÷, a percent sign after a number; decimal separator: ",".
 *
 * Percent works like a phone calculator: "a − b%" = a − a·b/100 (a = everything to the left),
 * "a × b%" = a·b/100, "a ÷ b%" = a ÷ (b/100). A percent on the very first number is not allowed.
 */
export const OPERATORS = ['+', '−', '×', '÷'] as const;
export type Operator = (typeof OPERATORS)[number];
export type CalcKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | '⌫' | '%' | Operator;

const isOp = (c: string | undefined): c is Operator => c !== undefined && (OPERATORS as readonly string[]).includes(c);

/** Applies one key press to the expression. Keeps it well-formed (no double operators, max 2 decimals). */
export function pressKey(expr: string, key: CalcKey): string {
  if (key === '⌫') return expr.slice(0, -1);
  const last = expr.at(-1);
  if (key === '%') {
    // Only right after a number, and never on the first number (a percent of nothing).
    if (!last || isOp(last) || last === '%' || !/[+−×÷]/.test(expr)) return expr;
    return expr + '%';
  }
  if (isOp(key)) {
    if (!expr) return expr;
    return isOp(last) ? expr.slice(0, -1) + key : expr + key;
  }
  if (last === '%') return expr; // after a percent only an operator or ⌫
  const current = expr.split(/[+−×÷]/).at(-1) ?? '';
  if (key === ',') {
    if (current.includes(',')) return expr;
    return expr + (current === '' ? '0,' : ',');
  }
  // digit
  const decimals = current.split(',')[1];
  if (decimals !== undefined && decimals.length >= 2) return expr;
  if (current === '0') return expr.slice(0, -1) + key; // no leading zeros
  if (current.replace(',', '').length >= 10) return expr;
  return expr + key;
}

/** Evaluates the expression with the usual precedence. Trailing operator is ignored. Returns null on error. */
export function evaluate(expr: string): number | null {
  const tokens = expr.match(/\d+(?:,\d*)?%?|[+−×÷%]/g);
  if (!tokens) return expr === '' ? 0 : null;
  while (tokens.length && isOp(tokens.at(-1))) tokens.pop();
  if (!tokens.length) return 0;

  type Num = { v: number; pct: boolean };
  const num = (tk: string | undefined): Num | null => {
    if (!tk || !/^\d/.test(tk)) return null;
    const pct = tk.endsWith('%');
    return { v: Number((pct ? tk.slice(0, -1) : tk).replace(',', '.')), pct };
  };

  // Split into additive terms (sign + product chain), then fold left to right,
  // so that "a − b%" can take b percent of everything to its left.
  let sum = 0;
  let i = 0;
  let first = true;
  while (i < tokens.length) {
    let sign: '+' | '−' = '+';
    if (!first) {
      const op = tokens[i++];
      if (op !== '+' && op !== '−') return null;
      sign = op;
    }
    const head = num(tokens[i++]);
    if (!head) return null;
    let term: number;
    if (head.pct) {
      if (first) return null; // a percent of nothing
      term = (sum * head.v) / 100;
    } else {
      term = head.v;
    }
    while (tokens[i] === '×' || tokens[i] === '÷') {
      const op = tokens[i++];
      const f = num(tokens[i++]);
      if (!f) return null;
      const right = f.pct ? f.v / 100 : f.v;
      if (op === '÷' && right === 0) return null;
      term = op === '×' ? term * right : term / right;
    }
    sum = sign === '+' ? sum + term : sum - term;
    first = false;
  }
  return Number.isFinite(sum) ? sum : null;
}

export function hasOperator(expr: string): boolean {
  return /[+−×÷%]/.test(expr);
}

/** Expression text for an existing amount (major units), e.g. 1234.5 -> "1234,5". */
export function exprFromAmount(major: number): string {
  return String(Math.round(major * 100) / 100).replace('.', ',');
}

/** Typed on a keyboard: "120+45" / "99,90" / "3*40" / "384-3%": digits with operators. Returns the value or null. */
export function parseAmountExpr(token: string): number | null {
  if (!/^[\d.,+\-−*×/÷%]+$/.test(token) || !/\d/.test(token)) return null;
  if (/^[+\-−*×/÷%]/.test(token)) return null;
  const expr = token
    .replace(/\*/g, '×')
    .replace(/\//g, '÷')
    .replace(/-/g, '−')
    .replace(/\./g, ',');
  // Only one decimal separator per number.
  if (expr.split(/[+−×÷]/).some((n) => (n.match(/,/g) ?? []).length > 1 || /%./.test(n) || (n.match(/%/g) ?? []).length > 1)) return null;
  const v = evaluate(expr);
  return v != null && v > 0 ? Math.round(v * 100) / 100 : null;
}

/** Amount field text ("1 234,5", "500-120") → minor units; null when it is empty, wrong or not above zero. */
export function parseAmountText(text: string): Minor | null {
  const compact = text.replace(/\s/g, '');
  if (/[.,]\d{3}/.test(compact)) return null; // more than two decimals is a typo, not something to round
  const major = parseAmountExpr(compact);
  return major == null ? null : toMinor(major);
}
