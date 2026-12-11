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
  const normalized = input.replace(/[\s ]/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d{0,2})?$/.test(normalized)) return null;
  return toMinor(Number(normalized));
}

/** How amounts are written: digit grouping and decimal separator. */
export type NumberFormat = 'space_comma' | 'comma_dot' | 'plain_comma';
export const NUMBER_FORMATS: NumberFormat[] = ['space_comma', 'comma_dot', 'plain_comma'];

const SEPARATORS: Record<NumberFormat, { group: string; decimal: string }> = {
  space_comma: { group: '\u00A0', decimal: ',' },
  comma_dot: { group: ',', decimal: '.' },
  plain_comma: { group: '', decimal: ',' },
};

let numberFormat: NumberFormat = 'space_comma';

/** Applied from the saved setting at start and whenever the user changes it. */
export function setNumberFormat(f: NumberFormat): void {
  numberFormat = f;
}

/** Formats a major-unit number with up to `maxFraction` decimals (trailing zeros dropped). */
export function formatNumber(value: number, maxFraction = 2, format: NumberFormat = numberFormat): string {
  const { group, decimal } = SEPARATORS[format];
  const scale = 10 ** maxFraction;
  const rounded = Math.round(Math.abs(value) * scale);
  const int = Math.floor(rounded / scale);
  let frac = maxFraction > 0 ? String(rounded % scale).padStart(maxFraction, '0').replace(/0+$/, '') : '';
  // Money shows kopecks as two digits: 1 310,30, not 1 310,3 (whole amounts stay without them).
  if (maxFraction === 2 && frac.length === 1) frac += '0';
  const intText = String(int).replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const sign = value < 0 && rounded > 0 ? '-' : '';
  return sign + intText + (frac ? decimal + frac : '');
}

/**
 * A number as the user is typing it on the keypad ("1234," / "1234,5" / "0,05"): digits grouped,
 * but the decimal separator and the typed decimals are shown as they are, even with nothing after
 * the separator yet. `typed` uses "," as the separator (calculator format).
 */
export function formatTyped(typed: string, format: NumberFormat = numberFormat): string {
  const { group, decimal } = SEPARATORS[format];
  const [intPart = '', frac] = typed.split(',');
  const intText = (intPart || '0').replace(/\B(?=(\d{3})+(?!\d))/g, group);
  return frac === undefined ? intText : intText + decimal + frac;
}

export function formatMoney(minor: Minor, currency?: CurrencyCode): string {
  const value = formatNumber(toMajor(minor));
  return currency ? `${value} ${CURRENCY_INFO[currency].symbol}` : value;
}

/** Rounded to whole units, for compact places such as category tiles. */
export function formatMoneyWhole(minor: Minor, currency?: CurrencyCode): string {
  const value = formatNumber(toMajor(minor), 0);
  return currency ? `${value} ${CURRENCY_INFO[currency].symbol}` : value;
}
