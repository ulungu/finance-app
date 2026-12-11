import type { CurrencyCode } from './currency';
import type { Minor } from './money';
import { addDays, monthOf, monthRange, shiftPeriod, type Period } from './period';
import { convert, type RateTable } from './rates';
import { shiftMonth } from './budget';
import type { DebtDirection, TransactionType } from './types';

/** Fields of an operation the analytics need. */
export interface AnTx {
  type: TransactionType;
  date: string;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  amount: Minor;
  currency: CurrencyCode;
  accountAmount: Minor | null;
  toAmount: Minor | null;
  /** Personal debt the operation issues or repays (debt_in / debt_out only). */
  debtId?: string | null;
}

export interface Money {
  main: CurrencyCode;
  rates: RateTable;
}

export interface DateRange {
  from: string;
  to: string;
}

export const inMain = (tx: AnTx, m: Money): Minor => convert(m.rates, tx.amount, tx.currency, m.main) ?? 0;

export function daysBetween(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number) as [number, number, number];
  const [y2, m2, d2] = toIso.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000) + 1;
}

const within = (date: string, r: DateRange) => date >= r.from && date <= r.to;

export function sumOf(txs: AnTx[], type: 'income' | 'expense', m: Money, r?: DateRange): Minor {
  let s = 0;
  for (const tx of txs) if (tx.type === type && (!r || within(tx.date, r))) s += inMain(tx, m);
  return s;
}

/**
 * The part of the period that has passed and the same stretch of the previous period,
 * so an unfinished month is compared with the same days of the month before.
 * Null for «всё время» and custom ranges.
 */
export function comparisonWindows(period: Period, today: string): { cur: DateRange; prev: DateRange } | null {
  if (period.kind === 'all' || period.kind === 'range' || !period.from || !period.to) return null;
  const p = shiftPeriod(period, -1);
  if (!p.from || !p.to) return null;
  if (today < period.from) return null;
  if (today > period.to) return { cur: { from: period.from, to: period.to }, prev: { from: p.from, to: p.to } };
  const passed = daysBetween(period.from, today);
  const prevTo = addDays(p.from, passed - 1);
  return { cur: { from: period.from, to: today }, prev: { from: p.from, to: prevTo < p.to ? prevTo : p.to } };
}

/** Relative change in percent, or null when there is nothing to compare with. */
export function changePercent(cur: number, prev: number): number | null {
  if (prev <= 0) return null;
  return Math.round((cur / prev - 1) * 100);
}

export interface MonthFlow {
  month: string; // YYYY-MM
  income: Minor;
  expense: Minor;
}

/** Last `count` budget months ending with `endMonth`. */
export function monthsEnding(endMonth: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => shiftMonth(endMonth, i - count + 1));
}

/** Income and expenses per budget month. */
export function monthlyFlow(txs: AnTx[], months: string[], m: Money): MonthFlow[] {
  const map = new Map(months.map((mo) => [mo, { month: mo, income: 0, expense: 0 }]));
  for (const tx of txs) {
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
    const row = map.get(monthOf(tx.date));
    if (row) row[tx.type] += inMain(tx, m);
  }
  return months.map((mo) => map.get(mo)!);
}

export interface Pace {
  days: number;
  /** Cumulative expenses of the month by day; only the days that have passed. */
  cur: Minor[];
  /** Cumulative expenses of the previous month, scaled to `days` points. */
  prev: Minor[];
  /** Expected total at month end at the current speed; null for finished months. */
  forecast: Minor | null;
}

function cumulative(txs: AnTx[], r: DateRange, upTo: string, m: Money): Minor[] {
  const n = daysBetween(r.from, r.to);
  const daily = new Array<number>(n).fill(0);
  for (const tx of txs) {
    if (tx.type !== 'expense' || !within(tx.date, r) || tx.date > upTo) continue;
    daily[daysBetween(r.from, tx.date) - 1]! += inMain(tx, m);
  }
  const last = upTo >= r.to ? n : Math.max(0, daysBetween(r.from, upTo));
  const out: Minor[] = [];
  let s = 0;
  for (let i = 0; i < last; i++) out.push((s += daily[i]!));
  return out;
}

/** Spending speed of a budget month next to the previous one. */
export function monthPace(txs: AnTx[], month: string, today: string, m: Money): Pace {
  const r = monthRange(month);
  const pr = monthRange(shiftMonth(month, -1));
  const days = daysBetween(r.from, r.to);
  const cur = today < r.from ? [] : cumulative(txs, r, today, m);
  const prevRaw = cumulative(txs, pr, pr.to, m);
  const prev = Array.from({ length: days }, (_, i) => prevRaw[Math.min(prevRaw.length - 1, Math.round((i * (prevRaw.length - 1)) / Math.max(1, days - 1)))] ?? 0);
  const ongoing = today >= r.from && today < r.to && cur.length > 0;
  const forecast = ongoing ? Math.round((cur.at(-1)! / cur.length) * days) : null;
  return { days, cur, prev, forecast };
}

export interface TreeNode {
  id: string;
  value: Minor;
  children: { id: string; value: Minor }[];
}

/** Totals per top-level category with their subcategories ('' = without subcategory). */
export function categoryTree(txs: AnTx[], type: 'income' | 'expense', m: Money, r: DateRange | null): TreeNode[] {
  const map = new Map<string, { value: Minor; subs: Map<string, Minor> }>();
  for (const tx of txs) {
    if (tx.type !== type || (r && !within(tx.date, r))) continue;
    const v = inMain(tx, m);
    const id = tx.categoryId ?? '';
    let node = map.get(id);
    if (!node) map.set(id, (node = { value: 0, subs: new Map() }));
    node.value += v;
    const sub = tx.subcategoryId ?? '';
    node.subs.set(sub, (node.subs.get(sub) ?? 0) + v);
  }
  return [...map.entries()]
    .map(([id, n]) => ({
      id,
      value: n.value,
      children: [...n.subs.entries()].map(([sid, value]) => ({ id: sid, value })).sort((a, b) => b.value - a.value),
    }))
    .filter((n) => n.value > 0)
    .sort((a, b) => b.value - a.value);
}

export interface CompareRow {
  categoryId: string;
  cur: Minor;
  prev: Minor;
  change: number | null;
  /** Expenses of the category in the last months, oldest first. */
  trend: Minor[];
}

export function compareCategories(
  txs: AnTx[],
  w: { cur: DateRange; prev: DateRange },
  trendMonths: string[],
  m: Money,
): CompareRow[] {
  const rows = new Map<string, CompareRow>();
  const idx = new Map(trendMonths.map((mo, i) => [mo, i]));
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) rows.set(id, (r = { categoryId: id, cur: 0, prev: 0, change: null, trend: trendMonths.map(() => 0) }));
    return r;
  };
  for (const tx of txs) {
    if (tx.type !== 'expense') continue;
    const id = tx.categoryId ?? '';
    const v = inMain(tx, m);
    if (within(tx.date, w.cur)) row(id).cur += v;
    else if (within(tx.date, w.prev)) row(id).prev += v;
    const i = idx.get(monthOf(tx.date));
    if (i !== undefined) row(id).trend[i]! += v;
  }
  return [...rows.values()]
    .filter((r) => r.cur > 0 || r.prev > 0)
    .map((r) => ({ ...r, change: changePercent(r.cur, r.prev) }))
    .sort((a, b) => b.cur - a.cur || b.prev - a.prev);
}

export type PlanStatus = 'ok' | 'fast' | 'over';

export interface PlanRow {
  categoryId: string;
  spent: Minor;
  plan: Minor;
  status: PlanStatus;
}

/** Share of the budget month that has passed, 0..1. */
export function monthShare(month: string, today: string): number {
  const r = monthRange(month);
  if (today < r.from) return 0;
  if (today > r.to) return 1;
  return daysBetween(r.from, today) / daysBetween(r.from, r.to);
}

/** Expense categories with a plan: spent so far and whether they run ahead of the plan. */
export function planFact(spent: Map<string, Minor>, limits: Map<string, Minor>, share: number, expenseIds?: Set<string>): PlanRow[] {
  const out: PlanRow[] = [];
  for (const [id, plan] of limits) {
    // Savings deposits («a:») and expected income are plans too, but not spending limits.
    if (id.startsWith('a:') || plan <= 0 || (expenseIds && !expenseIds.has(id))) continue;
    const s = spent.get(id) ?? 0;
    const status: PlanStatus = s > plan ? 'over' : share < 1 && s > plan * share * 1.1 ? 'fast' : 'ok';
    out.push({ categoryId: id, spent: s, plan, status });
  }
  return out.sort((a, b) => b.plan - a.plan);
}

export interface CapitalPoint {
  month: string;
  assets: Minor;
  debts: Minor;
}

/** Change of an account's balance made by one operation (same rule as the account balance). */
export function accountMovement(tx: Pick<AnTx, 'type' | 'accountId' | 'toAccountId' | 'amount' | 'accountAmount' | 'toAmount'>, accountId: string): Minor {
  let v = 0;
  if (tx.accountId === accountId) {
    const a = tx.accountAmount ?? tx.amount;
    v += tx.type === 'income' || tx.type === 'debt_in' || tx.type === 'adjust_in' ? a : -a;
  }
  if (tx.type === 'transfer' && tx.toAccountId === accountId) v += tx.toAmount ?? tx.amount;
  return v;
}

/**
 * Account balances at the end of each month, rebuilt backwards from today's balances and
 * converted at today's rates. Positive balances are assets, negative ones (credits) debts.
 */
export interface CapitalDebt {
  id: string;
  direction: DebtDirection;
  /** Unpaid remainder today, in the debt's currency. */
  remaining: Minor;
  currency: CurrencyCode;
  /** ISO date the debt was recorded; it does not count before that. */
  since: string;
}

/**
 * Change of a personal debt's remainder made by one of its operations:
 * lending (debt_out) or borrowing (debt_in) raises it, the money coming back lowers it.
 */
function debtMovement(tx: Pick<AnTx, 'type' | 'amount'>, direction: DebtDirection): Minor {
  const raises = direction === 'owed_to_me' ? tx.type === 'debt_out' : tx.type === 'debt_in';
  return raises ? tx.amount : -tx.amount;
}

/**
 * Account balances at the end of each month, rebuilt backwards from today's balances and
 * converted at today's rates. Positive balances are assets, negative ones (credits) debts.
 * Personal debts counted in «Мои финансы» are added the same way («мне должны» to assets,
 * «я должна» to debts), so the last point equals the capital shown in the KPI.
 */
export function capitalHistory(
  accounts: { id: string; currency: CurrencyCode; balance: Minor }[],
  txs: AnTx[],
  months: string[],
  m: Money,
  personalDebts: CapitalDebt[] = [],
): CapitalPoint[] {
  const ends = months.map((mo) => monthRange(mo).to);
  return months.map((month, i) => {
    const end = ends[i]!;
    let assets = 0;
    let debts = 0;
    for (const a of accounts) {
      let bal = a.balance;
      for (const tx of txs) if (tx.date > end) bal -= accountMovement(tx, a.id);
      const v = convert(m.rates, bal, a.currency, m.main) ?? 0;
      if (v >= 0) assets += v;
      else debts -= v;
    }
    for (const d of personalDebts) {
      if (d.since > end) continue;
      let left = d.remaining;
      for (const tx of txs) if (tx.debtId === d.id && tx.date > end) left -= debtMovement(tx, d.direction);
      if (left <= 0) continue;
      const v = convert(m.rates, left, d.currency, m.main) ?? 0;
      if (d.direction === 'owed_to_me') assets += v;
      else debts += v;
    }
    return { month, assets, debts };
  });
}

/**
 * Drops the months before the first operation: before it the history only repeats the starting
 * balances. Keeps at least the last point.
 */
export function capitalSince(points: CapitalPoint[], firstDate: string | null): CapitalPoint[] {
  if (!firstDate) return points.slice(-1);
  const first = firstDate.slice(0, 7);
  const out = points.filter((p) => p.month >= first);
  return out.length > 0 ? out : points.slice(-1);
}

/** Expenses (or, with type 'income', income) per day: ISO date → sum in the main currency. */
export function dailyExpenses(txs: AnTx[], m: Money, r: DateRange, type: 'expense' | 'income' = 'expense'): Map<string, Minor> {
  const map = new Map<string, Minor>();
  for (const tx of txs) if (tx.type === type && within(tx.date, r)) map.set(tx.date, (map.get(tx.date) ?? 0) + inMain(tx, m));
  return map;
}

/** Short amount for chart axes: 950, 12к, 1,2 млн. */
export function compact(minor: Minor): string {
  const v = Math.abs(minor / 100);
  const sign = minor < 0 ? '−' : '';
  if (v >= 1_000_000) return `${sign}${(v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1).replace('.', ',')} млн`;
  if (v >= 1000) return `${sign}${Math.round(v / 1000)}к`;
  return `${sign}${Math.round(v)}`;
}

/** Nice upper bound for an axis and its ticks. */
export function niceTicks(max: number, count = 3): number[] {
  if (max <= 0) return [0];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw)!;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}
