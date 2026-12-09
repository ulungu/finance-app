import { Platform } from 'react-native';

import type { CurrencyCode } from '@/domain/currency';
import { toIsoDate } from '@/domain/period';
import { ratesRepository } from '@/repositories/rates';
import { settingsRepository, type RatesProvider } from '@/repositories/settings';
import { parseApbPage, type ApbRate, type ApbTable } from './apbHtml';
import { parsePrbCsv } from './prbCsv';

const APB_URL = 'https://www.agroprombank.com/eshche/poleznoe/kursy-valyut/';
const PRB_CSV_URL = 'https://cbpmr.net/csv.php?vid=val&date=';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Which АПБ rate the app uses: the table and how one number is taken from its buy/sell pair.
 * "mid" is the middle between buy and sell. Chosen: «APB Online», middle.
 */
export const APB_RATE: { table: ApbTable; side: 'buy' | 'sell' | 'mid' } = { table: 'online', side: 'mid' };

/**
 * The bank sites do not allow requests from a browser page (no CORS headers), so on the web
 * rates are only entered by hand. The phone app loads them from the bank.
 */
export const RATES_AUTOLOAD = Platform.OS !== 'web';

interface Loaded {
  provider: RatesProvider;
  rows: { date: string; currency: CurrencyCode; rateToPrb: number }[];
}

function pick(r: ApbRate): number {
  if (APB_RATE.side === 'buy') return r.buy;
  if (APB_RATE.side === 'sell') return r.sell;
  return Math.round(((r.buy + r.sell) / 2) * 10000) / 10000;
}

async function loadApb(): Promise<Loaded | null> {
  const response = await fetch(APB_URL);
  if (!response.ok) return null;
  const parsed = parseApbPage(await response.text(), APB_RATE.table);
  if (!parsed) return null;
  return {
    provider: 'apb',
    rows: parsed.rates.map((r) => ({ date: parsed.date, currency: r.currency, rateToPrb: pick(r) })),
  };
}

async function loadPrb(date: Date): Promise<Loaded | null> {
  const response = await fetch(PRB_CSV_URL + toIsoDate(date));
  if (!response.ok) return null;
  const rows = parsePrbCsv(await response.text());
  return rows.length > 0 ? { provider: 'prb', rows } : null;
}

/**
 * Downloads today's АПБ rates (see APB_RATE) and caches them in SQLite. If the АПБ page cannot be
 * read, the official PRB rates are used instead. On any error the last cached rates stay in use;
 * the user can also enter a rate by hand.
 */
export async function refreshRates(date = new Date()): Promise<{ ok: boolean; count: number }> {
  if (!RATES_AUTOLOAD) return { ok: false, count: 0 };
  let loaded: Loaded | null = null;
  try {
    loaded = await loadApb();
  } catch {
    loaded = null;
  }
  if (!loaded) {
    try {
      loaded = await loadPrb(date);
    } catch {
      loaded = null;
    }
  }
  if (!loaded) return { ok: false, count: 0 };
  for (const r of loaded.rows) {
    await ratesRepository.save(r.date, r.currency, r.rateToPrb, 'bank');
  }
  await settingsRepository.set('ratesProvider', loaded.provider);
  await settingsRepository.set('ratesUpdatedAt', new Date().toISOString());
  return { ok: true, count: loaded.rows.length };
}

/** Refreshes at most once a day; call on app start. */
export async function refreshRatesIfStale(): Promise<void> {
  if (!RATES_AUTOLOAD) return;
  const last = await settingsRepository.get('ratesUpdatedAt');
  // Rates loaded before the switch to АПБ are refreshed right away.
  const provider = await settingsRepository.get('ratesProvider');
  if (last && provider && Date.now() - new Date(last).getTime() < DAY_MS) return;
  await refreshRates();
}

/** Manual override, e.g. from the settings screen. */
export function setManualRate(date: string, currency: CurrencyCode, rateToPrb: number) {
  return ratesRepository.save(date, currency, rateToPrb, 'manual');
}
