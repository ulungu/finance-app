/** Supported currencies. PRB (Transnistrian ruble) is the base for all rates. */
export const CURRENCIES = ['PRB', 'USD', 'EUR', 'MDL', 'RUB'] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const BASE_CURRENCY: CurrencyCode = 'PRB';

export interface CurrencyInfo {
  code: CurrencyCode;
  symbol: string;
  name: string;
}

export const CURRENCY_INFO: Record<CurrencyCode, CurrencyInfo> = {
  PRB: { code: 'PRB', symbol: 'руб. ПМР', name: 'Приднестровский рубль' },
  USD: { code: 'USD', symbol: '$', name: 'Доллар США' },
  EUR: { code: 'EUR', symbol: '€', name: 'Евро' },
  MDL: { code: 'MDL', symbol: 'L', name: 'Молдавский лей' },
  RUB: { code: 'RUB', symbol: '₽', name: 'Российский рубль' },
};

export function isCurrencyCode(value: string): value is CurrencyCode {
  return (CURRENCIES as readonly string[]).includes(value);
}
