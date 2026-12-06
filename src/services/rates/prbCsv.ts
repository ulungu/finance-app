import { isCurrencyCode, type CurrencyCode } from '@/domain/currency';

/**
 * Parses the official PRB (Приднестровский республиканский банк) rates CSV.
 *
 * Source: https://cbpmr.net/csv.php?vid=val&date=YYYY-MM-DD (redirects to kursval.csv).
 * Encoding is windows-1251, but we only read ASCII fields. Line format (checked 2026-12-05):
 *   05.12.2026,"Доллар США",USD,1,16.1000,840
 *   date, name, code, nominal, rate in PRB for `nominal` units, numeric code
 */
export interface ParsedRate {
  date: string; // YYYY-MM-DD
  currency: CurrencyCode;
  rateToPrb: number; // per 1 unit
}

const LINE = /^(\d{2})\.(\d{2})\.(\d{4}),(?:"[^"]*"|[^,]*),([A-Z]{3}),(\d+),(\d+(?:\.\d+)?)/;

export function parsePrbCsv(text: string): ParsedRate[] {
  const result: ParsedRate[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = LINE.exec(raw.trim());
    if (!m) continue;
    const [, dd, mm, yyyy, code, nominal, rate] = m;
    if (!code || !isCurrencyCode(code)) continue;
    const perUnit = Number(rate) / Number(nominal);
    if (!Number.isFinite(perUnit) || perUnit <= 0) continue;
    result.push({ date: `${yyyy}-${mm}-${dd}`, currency: code, rateToPrb: perUnit });
  }
  return result;
}
