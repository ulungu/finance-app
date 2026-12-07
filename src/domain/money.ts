import { CURRENCY_INFO, type CurrencyCode } from './currency';

/**
 * Money is always stored as an integer number of minor units (kopecks/cents).
 * Never store or sum floating point amounts.
 */
export type Minor = number;

export function toMinor(major: number): Minor {
  return Math.round(major * 100);
}

export function toMajor(minor: Minor): number {
  return minor / 100;
}

/** Parses user input like "1 234,5" or "1234.50" into minor units. Returns null if invalid. */
export function parseAmount(input: string): Minor | null {
  const normalized = input.replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d{0,2})?$/.test(normalized)) return null;
  return toMinor(Number(normalized));
}

const formatter = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatMoney(minor: Minor, currency?: CurrencyCode): string {
  const value = formatter.format(toMajor(minor));
  return currency ? `${value} ${CURRENCY_INFO[currency].symbol}` : value;
}

const wholeFormatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });

/** Rounded to whole units, for compact places such as category tiles. */
export function formatMoneyWhole(minor: Minor, currency?: CurrencyCode): string {
  const value = wholeFormatter.format(Math.round(toMajor(minor)));
  return currency ? `${value} ${CURRENCY_INFO[currency].symbol}` : value;
}
