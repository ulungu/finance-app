import type { Minor } from './money';
export { monthRange } from './period';

/** What a budget row is for: a category (expense limit / expected income) or a savings account (planned deposit). */
export type BudgetTarget = { categoryId: string } | { accountId: string };

export function budgetKey(target: BudgetTarget): string {
  return 'categoryId' in target ? target.categoryId : `a:${target.accountId}`;
}

export interface BudgetRow {
  month: string; // YYYY-MM
  categoryId: string | null;
  accountId: string | null;
  limitAmount: Minor;
  updatedAt: string;
}

/**
 * Limits in force for `month`: for every target, the row of the latest month not after `month`.
 * So a limit set once keeps working in the next months until it is changed.
 */
export function effectiveLimits(rows: BudgetRow[], month: string): Map<string, Minor> {
  const best = new Map<string, BudgetRow>();
  for (const r of rows) {
    if (r.month > month) continue;
    const key = r.categoryId ?? (r.accountId ? `a:${r.accountId}` : null);
    if (!key) continue;
    const cur = best.get(key);
    if (!cur || r.month > cur.month || (r.month === cur.month && r.updatedAt > cur.updatedAt)) best.set(key, r);
  }
  const out = new Map<string, Minor>();
  for (const [k, r] of best) if (r.limitAmount > 0) out.set(k, r.limitAmount);
  return out;
}

/** Share of the plan reached, 0..100. With no plan, any amount counts as full. */
export function progressPercent(done: Minor, plan: Minor): number {
  if (plan > 0) return Math.min(done / plan, 1) * 100;
  return done > 0 ? 100 : 0;
}

/** "YYYY-MM" of a month shifted by `delta` months. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}


/**
 * Header of a budget section («План / Потрачено / Можно ещё»). Only rows with a plan count towards
 * the done total, so a single limit is compared with the spending in that category alone.
 * With no plan at all the done total covers every row (nothing to compare it with).
 */
export function budgetTotals(rows: { plan: Minor; done: Minor }[]): { plan: Minor; done: Minor; rest: Minor } {
  const planned = rows.filter((r) => r.plan > 0);
  const plan = planned.reduce((s, r) => s + r.plan, 0);
  const done = (planned.length > 0 ? planned : rows).reduce((s, r) => s + r.done, 0);
  return { plan, done, rest: plan - done };
}
