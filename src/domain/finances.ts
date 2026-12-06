import { CURRENCIES, type CurrencyCode } from './currency';
import type { Minor } from './money';
import { convert, type RateTable } from './rates';
import type { DebtDirection } from './types';

export interface FinanceRow {
  currency: CurrencyCode;
  assets: Minor;
  debts: Minor;
}

export interface FinancesSummary {
  rows: FinanceRow[];
  /** Totals converted to the main currency. */
  assets: Minor;
  debts: Minor;
  net: Minor;
  missingRates: CurrencyCode[];
}

/**
 * «Мои финансы»: per currency, positive account balances are assets and negative ones are debts.
 * Personal debts add to assets («мне должны») or debts («я должна») by their unpaid remainder.
 */
export function computeFinances(
  accounts: { balance: Minor; currency: CurrencyCode }[],
  personalDebts: { direction: DebtDirection; remaining: Minor; currency: CurrencyCode }[],
  main: CurrencyCode,
  rates: RateTable,
): FinancesSummary {
  const map = new Map<CurrencyCode, FinanceRow>();
  const row = (c: CurrencyCode) => {
    let r = map.get(c);
    if (!r) map.set(c, (r = { currency: c, assets: 0, debts: 0 }));
    return r;
  };
  for (const a of accounts) {
    if (a.balance >= 0) row(a.currency).assets += a.balance;
    else row(a.currency).debts += -a.balance;
  }
  for (const d of personalDebts) {
    if (d.remaining <= 0) continue;
    if (d.direction === 'owed_to_me') row(d.currency).assets += d.remaining;
    else row(d.currency).debts += d.remaining;
  }

  const rows = CURRENCIES.map((c) => map.get(c)).filter(
    (r): r is FinanceRow => !!r && (r.assets !== 0 || r.debts !== 0),
  );
  let assets = 0;
  let debts = 0;
  const missing = new Set<CurrencyCode>();
  for (const r of rows) {
    const a = convert(rates, r.assets, r.currency, main);
    const d = convert(rates, r.debts, r.currency, main);
    if (a == null || d == null) {
      missing.add(r.currency);
      continue;
    }
    assets += a;
    debts += d;
  }
  return { rows, assets, debts, net: assets - debts, missingRates: [...missing] };
}
