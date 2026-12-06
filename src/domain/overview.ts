import type { CurrencyCode } from './currency';
import type { FeedTx } from './feed';
import type { Minor } from './money';
import { addDays, toIsoDate, type Period } from './period';
import { convert, type RateTable } from './rates';

export type OverviewKind = 'expense' | 'income';

export interface Bucket {
  label: string;
  total: Minor;
  parts: { categoryId: string; value: Minor }[];
}

export interface Overview {
  expense: Minor;
  income: Minor;
  balance: Minor;
  /** Share of income left after expenses, 0..100; null when there was no income. */
  keptPercent: number | null;
  byMonth: boolean;
  buckets: Bucket[];
  avgDay: Minor;
  avgWeek: Minor;
  /** Today (daily buckets) or average month (monthly buckets). */
  secondary: Minor;
  top: { categoryId: string; value: Minor; share: number }[];
}

const MONTH_LETTERS = ['Я', 'Ф', 'М', 'А', 'М', 'И', 'И', 'А', 'С', 'О', 'Н', 'Д'];

function daysBetween(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number) as [number, number, number];
  const [y2, m2, d2] = toIso.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000) + 1;
}

/** All Overview numbers for the selected period. `txs` must already be limited to the period/account. */
export function computeOverview(
  txs: FeedTx[],
  kind: OverviewKind,
  period: Period,
  main: CurrencyCode,
  rates: RateTable,
  today = toIsoDate(new Date()),
): Overview {
  const inMain = (tx: FeedTx) => convert(rates, tx.amount, tx.currency, main) ?? 0;
  let expense = 0;
  let income = 0;
  for (const tx of txs) {
    if (tx.type === 'expense') expense += inMain(tx);
    if (tx.type === 'income') income += inMain(tx);
  }
  const balance = income - expense;
  const keptPercent = income > 0 ? Math.max(0, Math.min(100, Math.round((balance / income) * 100))) : null;

  const list = txs.filter((tx) => tx.type === kind);
  const total = kind === 'expense' ? expense : income;

  // Buckets: days, or months for "year" and "all time".
  const byMonth = period.kind === 'year' || period.kind === 'all' || !period.from || !period.to;
  const buckets: Bucket[] = [];
  const add = (b: Bucket, tx: FeedTx) => {
    const v = inMain(tx);
    b.total += v;
    const cid = tx.categoryId ?? '';
    const part = b.parts.find((p) => p.categoryId === cid);
    if (part) part.value += v;
    else b.parts.push({ categoryId: cid, value: v });
  };
  if (byMonth) {
    const year = period.from ? period.from.slice(0, 4) : today.slice(0, 4);
    for (let i = 0; i < 12; i++) buckets.push({ label: MONTH_LETTERS[i]!, total: 0, parts: [] });
    for (const tx of list) if (tx.date.startsWith(year)) add(buckets[Number(tx.date.slice(5, 7)) - 1]!, tx);
  } else {
    const n = daysBetween(period.from!, period.to!);
    const index = new Map<string, Bucket>();
    for (let i = 0; i < n; i++) {
      const date = addDays(period.from!, i);
      const b = { label: String(Number(date.slice(8, 10))), total: 0, parts: [] };
      buckets.push(b);
      index.set(date, b);
    }
    for (const tx of list) {
      const b = index.get(tx.date);
      if (b) add(b, tx);
    }
  }

  // Number of days that have actually passed in the period (at least 1).
  let start = period.from;
  if (!start) start = txs.reduce<string | null>((m, tx) => (!m || tx.date < m ? tx.date : m), null) ?? today;
  const end = period.to && period.to < today ? period.to : today;
  const days = Math.max(1, end >= start ? daysBetween(start, end) : 1);
  const avgDay = Math.round(total / days);
  const avgWeek = Math.round((total / days) * 7);
  const secondary = byMonth
    ? Math.round(total / 12)
    : list.filter((tx) => tx.date === today).reduce((s, tx) => s + inMain(tx), 0);

  const byCategory = new Map<string, Minor>();
  for (const tx of list) {
    const cid = tx.categoryId ?? '';
    byCategory.set(cid, (byCategory.get(cid) ?? 0) + inMain(tx));
  }
  const top = [...byCategory.entries()]
    .map(([categoryId, value]) => ({ categoryId, value, share: total > 0 ? value / total : 0 }))
    .sort((a, b) => b.value - a.value);

  return { expense, income, balance, keptPercent, byMonth, buckets, avgDay, avgWeek, secondary, top };
}
