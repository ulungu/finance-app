import type { CurrencyCode } from './currency';
import { toMajor, type Minor } from './money';
import { crossRate, type RateTable } from './rates';
import { buildTransaction, type DraftError, type TransactionRecord } from './transactionDraft';
import type { EntryType } from './types';

/** A saved expense, income or transfer. */
export interface EntryTx {
  type: EntryType;
  date: string;
  accountId: string;
  categoryId: string | null;
  subcategoryId: string | null;
  amount: Minor;
  currency: CurrencyCode;
  toAccountId: string | null;
  toAmount: Minor | null;
  rate: number | null;
  note: string | null;
}

/** What the operation sheet changes at once. A new category brings its kind, so an expense can become an income. */
export type EntryPatch =
  | { amount: Minor }
  | { accountId: string }
  | { toAccountId: string }
  | { type: 'expense' | 'income'; categoryId: string }
  | { subcategoryId: string | null };

/**
 * The saved operation with one thing changed, checked by the same rules as the entry form.
 * A transfer keeps its own rate and credited amount while the pair of currencies stays the same;
 * for another pair the official rate is used.
 */
export function patchTransaction(
  tx: EntryTx,
  patch: EntryPatch,
  currencyOf: (accountId: string) => CurrencyCode | null,
  rates: RateTable,
): { record?: TransactionRecord; error?: DraftError } {
  const next: EntryTx = { ...tx, ...patch };
  if ('categoryId' in patch && patch.categoryId !== tx.categoryId) next.subcategoryId = null;

  const from = next.accountId === tx.accountId ? tx.currency : currencyOf(next.accountId);
  const toOf = (id: string | null) => (id ? currencyOf(id) : null);
  const to = toOf(next.toAccountId);
  const samePair = from === tx.currency && to === toOf(tx.toAccountId);

  return buildTransaction({
    type: next.type,
    date: next.date,
    accountId: next.accountId,
    accountCurrency: from,
    categoryId: next.categoryId,
    subcategoryId: next.subcategoryId,
    toAccountId: next.toAccountId,
    toAccountCurrency: to,
    amountMajor: toMajor(next.amount),
    note: next.note ?? '',
    rate: samePair ? tx.rate : from && to ? crossRate(rates, from, to) : null,
    creditedOverride: samePair && next.amount === tx.amount ? tx.toAmount : null,
  });
}
