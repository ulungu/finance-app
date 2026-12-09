import { isCurrencyCode, type CurrencyCode } from '@/domain/currency';

/**
 * Reads rates from the АПБ (Агропромбанк) "Курсы валют" page.
 *
 * Source: https://www.agroprombank.com/eshche/poleznoe/kursy-valyut/
 * The bank has no data file or API, so we read the page itself. Tables on the page (checked 2026-12-09):
 *   «Текущие коммерческие курсы валют на 09.12.2026»   USD/RUP Доллар США/Рубль ПМР 16.1000 16.5000 (buy, sell)
 *   «Текущие коммерческие курсы валют для списания комиссий на …» (same numbers, skipped)
 *   «Курсы валют «APB Online» на …»                    also USD/MDL, EUR/USD … — only rows priced in RUP are used
 *   «Курс потребительских кредитов на …», «Официальные курсы валют» (not used)
 * The page is turned into plain text first, so the parser does not depend on the exact markup.
 */
export type ApbTable = 'commercial' | 'online';

export interface ApbRate {
  currency: CurrencyCode;
  buy: number;
  sell: number;
}

export interface ApbRates {
  date: string; // YYYY-MM-DD
  rates: ApbRate[];
}

const HEADINGS: Record<ApbTable, RegExp> = {
  commercial: /Текущие\s+коммерческие\s+курсы\s+валют\s+на\s+(\d{2})\.(\d{2})\.(\d{4})/i,
  online: /Курсы\s+валют\s+.{0,3}APB\s+Online.{0,3}\s+на\s+(\d{2})\.(\d{2})\.(\d{4})/i,
};

/** Any table heading: the current table ends where the next one starts. */
const NEXT_HEADING = /Текущие\s+коммерческие|Курсы\s+валют\s+.{0,3}APB|Курс\s+потребительских|Официальные\s+курсы/i;

const ROW = /\b([A-Z]{3})\s*\/\s*RUP\b\D*?(\d+[.,]\d+)\s+(\d+[.,]\d+)/g;

const ENTITIES: Record<string, string> = { nbsp: ' ', laquo: '«', raquo: '»', quot: '"', amp: '&', lt: '<', gt: '>' };

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#\d+|[a-z]+);/gi, (m, e: string) =>
      e.startsWith('#') ? String.fromCharCode(Number(e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m),
    )
    .replace(/\s+/g, ' ');
}

const num = (s: string) => Number(s.replace(',', '.'));

export function parseApbPage(html: string, table: ApbTable): ApbRates | null {
  const text = htmlToText(html);
  const head = HEADINGS[table].exec(text);
  if (!head) return null;
  const [, dd, mm, yyyy] = head;
  const rest = text.slice(head.index + head[0].length);
  const end = rest.search(NEXT_HEADING);
  const section = end >= 0 ? rest.slice(0, end) : rest;

  const rates: ApbRate[] = [];
  for (const m of section.matchAll(ROW)) {
    const [, code, buyS, sellS] = m;
    if (!code || !isCurrencyCode(code) || code === 'PRB') continue;
    const buy = num(buyS!);
    const sell = num(sellS!);
    if (!(buy > 0) || !(sell > 0)) continue;
    if (rates.some((r) => r.currency === code)) continue;
    rates.push({ currency: code, buy, sell });
  }
  return rates.length > 0 ? { date: `${yyyy}-${mm}-${dd}`, rates } : null;
}
