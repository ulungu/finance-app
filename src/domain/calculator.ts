/**
 * Tiny calculator for the amount keypad. The expression is kept as the string the user sees,
 * e.g. "120,5+30×2". Operators: + − × ÷ ; decimal separator: ",".
 */
export const OPERATORS = ['+', '−', '×', '÷'] as const;
export type Operator = (typeof OPERATORS)[number];
export type CalcKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | '⌫' | Operator;

const isOp = (c: string | undefined): c is Operator => c !== undefined && (OPERATORS as readonly string[]).includes(c);

/** Applies one key press to the expression. Keeps it well-formed (no double operators, max 2 decimals). */
export function pressKey(expr: string, key: CalcKey): string {
  if (key === '⌫') return expr.slice(0, -1);
  const last = expr.at(-1);
  if (isOp(key)) {
    if (!expr) return expr;
    return isOp(last) ? expr.slice(0, -1) + key : expr + key;
  }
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
  const tokens = expr.match(/\d+(?:,\d*)?|[+−×÷]/g);
  if (!tokens) return expr === '' ? 0 : null;
  while (tokens.length && isOp(tokens.at(-1))) tokens.pop();
  if (!tokens.length) return 0;

  // First pass: × and ÷
  const terms: (number | Operator)[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i]!;
    if (tk === '×' || tk === '÷') {
      const left = terms.pop() as number;
      const right = Number(tokens[++i]!.replace(',', '.'));
      if (tk === '÷' && right === 0) return null;
      terms.push(tk === '×' ? left * right : left / right);
    } else if (isOp(tk)) {
      terms.push(tk);
    } else {
      terms.push(Number(tk.replace(',', '.')));
    }
  }
  // Second pass: + and −
  let result = terms[0] as number;
  for (let i = 1; i < terms.length; i += 2) {
    const op = terms[i] as Operator;
    const v = terms[i + 1] as number;
    result = op === '+' ? result + v : result - v;
  }
  return Number.isFinite(result) ? result : null;
}

export function hasOperator(expr: string): boolean {
  return /[+−×÷]/.test(expr);
}

/** Expression text for an existing amount (major units), e.g. 1234.5 -> "1234,5". */
export function exprFromAmount(major: number): string {
  return String(Math.round(major * 100) / 100).replace('.', ',');
}

/** Typed on a keyboard: "120+45" / "99,90" / "3*40": digits with operators. Returns the value or null. */
export function parseAmountExpr(token: string): number | null {
  if (!/^[\d.,+\-−*×/÷]+$/.test(token) || !/\d/.test(token)) return null;
  if (/^[+\-−*×/÷]/.test(token)) return null;
  const expr = token
    .replace(/\*/g, '×')
    .replace(/\//g, '÷')
    .replace(/-/g, '−')
    .replace(/\./g, ',');
  // Only one decimal separator per number.
  if (expr.split(/[+−×÷]/).some((n) => (n.match(/,/g) ?? []).length > 1)) return null;
  const v = evaluate(expr);
  return v != null && v > 0 ? Math.round(v * 100) / 100 : null;
}
