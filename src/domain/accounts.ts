import type { AccountType } from './types';
import type { Minor } from './money';
import type { CurrencyCode } from './currency';
import { convert, type RateTable } from './rates';

/** Order and titles of the account groups on the «Счета» screen. */
export const ACCOUNT_GROUPS: { type: AccountType; title: string }[] = [
  { type: 'regular', title: 'Счета' },
  { type: 'savings', title: 'Сбережения' },
  { type: 'debt', title: 'Кредиты и рассрочки' },
];

export const DEFAULT_ACCOUNT_LOOK: Record<AccountType, { icon: string; color: string }> = {
  regular: { icon: 'credit-card-outline', color: '#5562C9' },
  savings: { icon: 'piggy-bank-outline', color: '#E05A8A' },
  debt: { icon: 'bank-outline', color: '#D98A1F' },
};

/** Net movement of operations on an account, as aggregated by the repository. */
export interface AccountTotals {
  /** income − expenses − outgoing transfers, in the account currency */
  ownMovement: Minor;
  /** sum of incoming transfers, in the account currency */
  incoming: Minor;
}

export function accountBalance(initialBalance: Minor, totals?: AccountTotals): Minor {
  return initialBalance + (totals?.ownMovement ?? 0) + (totals?.incoming ?? 0);
}

/**
 * When the user edits "Остаток на счёте" we keep history intact and shift the opening balance instead:
 * new initial = desired − (current − initial).
 */
export function initialForDesiredBalance(desired: Minor, currentBalance: Minor, currentInitial: Minor): Minor {
  return desired - (currentBalance - currentInitial);
}

export interface SumResult {
  total: Minor;
  /** Currencies that could not be converted because no rate is known yet. */
  missingRates: CurrencyCode[];
}

/** Sums amounts in different currencies into `target` currency. */
export function sumInCurrency(
  items: { amount: Minor; currency: CurrencyCode }[],
  target: CurrencyCode,
  rates: RateTable,
): SumResult {
  let total = 0;
  const missing = new Set<CurrencyCode>();
  for (const it of items) {
    const v = convert(rates, it.amount, it.currency, target);
    if (v == null) missing.add(it.currency);
    else total += v;
  }
  return { total, missingRates: [...missing] };
}

/** Progress of a savings account towards its goal, 0..100 (null when there is no goal). */
export function goalProgress(balance: Minor, goal: Minor | null): number | null {
  if (!goal || goal <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((balance / goal) * 100)));
}
