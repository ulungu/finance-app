/** Rules for editing several operations at once (multi-select in «Операции»). */
import type { CurrencyCode } from './currency';
import type { CategoryKind, TransactionType } from './types';

export interface BulkTx {
  id: string;
  type: TransactionType;
  accountId: string;
  toAccountId: string | null;
  currency: CurrencyCode;
}

/** Debt operations belong to their debt and are edited there, so they cannot be selected. */
export function isSelectable(tx: Pick<BulkTx, 'type'>): boolean {
  return tx.type !== 'debt_in' && tx.type !== 'debt_out';
}

/**
 * Amounts are in the account currency, so operations can move only to an account in the same currency.
 * Returns that currency, or null when the selection mixes currencies.
 */
export function commonCurrency(list: BulkTx[]): CurrencyCode | null {
  const set = new Set(list.map((t) => t.currency));
  return set.size === 1 ? [...set][0]! : null;
}

/** Operations that can move to `accountId` (a transfer cannot go to its own destination). */
export function movableTo(list: BulkTx[], accountId: string): BulkTx[] {
  return list.filter((t) => t.toAccountId !== accountId && t.accountId !== accountId);
}

/** Category can be changed only when every selected operation is an expense, or every one an income. */
export function commonCategoryKind(list: BulkTx[]): CategoryKind | null {
  if (list.length && list.every((t) => t.type === 'expense')) return 'expense';
  if (list.length && list.every((t) => t.type === 'income')) return 'income';
  return null;
}
