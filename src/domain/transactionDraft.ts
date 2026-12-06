import type { CurrencyCode } from './currency';
import { toMinor, type Minor } from './money';
import { convertWithRate } from './rates';
import type { TransactionType } from './types';

/** What the entry screen holds while the user is typing. */
export interface TransactionDraft {
  type: TransactionType;
  date: string;
  accountId: string | null;
  accountCurrency: CurrencyCode | null;
  categoryId: string | null;
  subcategoryId: string | null;
  toAccountId: string | null;
  toAccountCurrency: CurrencyCode | null;
  /** Evaluated amount in major units (from the calculator). */
  amountMajor: number;
  note: string;
  /** Transfer between different currencies: rate (1 from = rate to) and/or credited amount override. */
  rate: number | null;
  creditedOverride: Minor | null;
}

export type DraftError = 'amount' | 'account' | 'category' | 'sameAccount' | 'rate';

/** Record ready to be written to the `transactions` table (without id). */
export interface TransactionRecord {
  type: TransactionType;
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

export function isCrossCurrency(d: Pick<TransactionDraft, 'type' | 'accountCurrency' | 'toAccountCurrency'>): boolean {
  return d.type === 'transfer' && !!d.accountCurrency && !!d.toAccountCurrency && d.accountCurrency !== d.toAccountCurrency;
}

/** Amount that will arrive on the destination account of a transfer. */
export function creditedAmount(d: TransactionDraft): Minor | null {
  const amount = toMinor(d.amountMajor);
  if (!isCrossCurrency(d)) return amount;
  if (d.creditedOverride != null) return d.creditedOverride;
  return d.rate != null ? convertWithRate(amount, d.rate) : null;
}

export function buildTransaction(d: TransactionDraft): { record?: TransactionRecord; error?: DraftError } {
  const amount = toMinor(d.amountMajor);
  if (!(amount > 0)) return { error: 'amount' };
  if (!d.accountId || !d.accountCurrency) return { error: 'account' };
  const note = d.note.trim() || null;

  if (d.type === 'transfer') {
    if (!d.toAccountId || !d.toAccountCurrency) return { error: 'account' };
    if (d.toAccountId === d.accountId) return { error: 'sameAccount' };
    const cross = isCrossCurrency(d);
    const toAmount = creditedAmount(d);
    if (toAmount == null || !(toAmount > 0)) return { error: 'rate' };
    return {
      record: {
        type: 'transfer',
        date: d.date,
        accountId: d.accountId,
        categoryId: null,
        subcategoryId: null,
        amount,
        currency: d.accountCurrency,
        toAccountId: d.toAccountId,
        toAmount,
        // Store the effective rate actually used (credited / debited), rounded to 6 digits.
        rate: cross ? Math.round((toAmount / amount) * 1e6) / 1e6 : null,
        note,
      },
    };
  }

  if (!d.categoryId) return { error: 'category' };
  return {
    record: {
      type: d.type,
      date: d.date,
      accountId: d.accountId,
      categoryId: d.categoryId,
      subcategoryId: d.subcategoryId,
      amount,
      currency: d.accountCurrency,
      toAccountId: null,
      toAmount: null,
      rate: null,
      note,
    },
  };
}
