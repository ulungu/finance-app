import { BASE_CURRENCY, type CurrencyCode } from './currency';
import type { Minor } from './money';

/** How many PRB one unit of the currency costs. PRB itself is always 1. */
export type RateTable = Partial<Record<CurrencyCode, number>>;

export function rateToBase(rates: RateTable, currency: CurrencyCode): number | null {
  if (currency === BASE_CURRENCY) return 1;
  return rates[currency] ?? null;
}

/** Cross rate from -> to, computed through PRB (e.g. USD -> EUR). */
export function crossRate(rates: RateTable, from: CurrencyCode, to: CurrencyCode): number | null {
  if (from === to) return 1;
  const a = rateToBase(rates, from);
  const b = rateToBase(rates, to);
  if (a == null || b == null) return null;
  return a / b;
}

/** Converts an amount using a known rate (from -> to). Result is rounded to minor units. */
export function convertWithRate(amount: Minor, rate: number): Minor {
  return Math.round(amount * rate);
}

export function convert(
  rates: RateTable,
  amount: Minor,
  from: CurrencyCode,
  to: CurrencyCode,
): Minor | null {
  const rate = crossRate(rates, from, to);
  return rate == null ? null : convertWithRate(amount, rate);
}
