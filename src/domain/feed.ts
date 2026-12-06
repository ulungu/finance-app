import type { CurrencyCode } from './currency';
import type { Minor } from './money';
import { convert, type RateTable } from './rates';
import { isDebtType, type EntryType, type TransactionType } from './types';

/** Minimal shape of an operation needed for the feed. */
export interface FeedTx {
  id: string;
  type: TransactionType;
  date: string;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  note: string | null;
  amount: Minor;
  currency: CurrencyCode;
}

export interface FeedFilter {
  query: string;
  /** 'debt' matches both debt_in and debt_out. */
  types: (EntryType | 'debt')[];
  accountIds: string[];
  categoryIds: string[];
}

export const EMPTY_FILTER: FeedFilter = { query: '', types: [], accountIds: [], categoryIds: [] };

export function isFilterActive(f: FeedFilter): boolean {
  return !!f.query.trim() || f.types.length > 0 || f.accountIds.length > 0 || f.categoryIds.length > 0;
}

export function matchesFilter(tx: FeedTx, f: FeedFilter): boolean {
  const q = f.query.trim().toLowerCase();
  if (q && !(tx.note ?? '').toLowerCase().includes(q)) return false;
  if (f.types.length && !f.types.includes(isDebtType(tx.type) ? 'debt' : (tx.type as EntryType))) return false;
  if (f.accountIds.length && !f.accountIds.includes(tx.accountId) && !(tx.toAccountId && f.accountIds.includes(tx.toAccountId)))
    return false;
  if (f.categoryIds.length && !(tx.categoryId && f.categoryIds.includes(tx.categoryId))) return false;
  return true;
}

export interface DayGroup<T extends FeedTx> {
  date: string;
  items: T[];
  /** income − expenses of the day in the main currency (transfers and debts excluded). */
  net: Minor;
}

/** Signed value of an operation in the main currency for totals (only income and expenses count). */
export function signedInMain(tx: FeedTx, main: CurrencyCode, rates: RateTable): Minor {
  if (tx.type !== 'income' && tx.type !== 'expense') return 0;
  const v = convert(rates, tx.amount, tx.currency, main) ?? 0;
  return tx.type === 'income' ? v : -v;
}

/** Groups operations (already sorted newest first) by date. */
export function groupByDay<T extends FeedTx>(list: T[], main: CurrencyCode, rates: RateTable): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const tx of list) {
    let g = groups.at(-1);
    if (!g || g.date !== tx.date) {
      g = { date: tx.date, items: [], net: 0 };
      groups.push(g);
    }
    g.items.push(tx);
    g.net += signedInMain(tx, main, rates);
  }
  return groups;
}

export function totals(list: FeedTx[], main: CurrencyCode, rates: RateTable): { expense: Minor; income: Minor } {
  let expense = 0;
  let income = 0;
  for (const tx of list) {
    const v = signedInMain(tx, main, rates);
    if (tx.type === 'expense') expense -= v;
    if (tx.type === 'income') income += v;
  }
  return { expense, income };
}
