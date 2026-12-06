import type { CurrencyCode } from '@/domain/currency';
import { toIsoDate } from '@/domain/period';
import { ratesRepository } from '@/repositories/rates';
import { settingsRepository } from '@/repositories/settings';
import { parsePrbCsv } from './prbCsv';

const PRB_CSV_URL = 'https://cbpmr.net/csv.php?vid=val&date=';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Downloads today's official PRB rates and caches them in SQLite.
 * On any network/parse error the last cached rates stay in use; the user can also enter a rate by hand.
 */
export async function refreshRates(date = new Date()): Promise<{ ok: boolean; count: number }> {
  try {
    const response = await fetch(PRB_CSV_URL + toIsoDate(date));
    if (!response.ok) return { ok: false, count: 0 };
    const parsed = parsePrbCsv(await response.text());
    for (const r of parsed) {
      await ratesRepository.save(r.date, r.currency, r.rateToPrb, 'bank');
    }
    if (parsed.length > 0) await settingsRepository.set('ratesUpdatedAt', new Date().toISOString());
    return { ok: parsed.length > 0, count: parsed.length };
  } catch {
    return { ok: false, count: 0 };
  }
}

/** Refreshes at most once a day; call on app start. */
export async function refreshRatesIfStale(): Promise<void> {
  const last = await settingsRepository.get('ratesUpdatedAt');
  if (last && Date.now() - new Date(last).getTime() < DAY_MS) return;
  await refreshRates();
}

/** Manual override, e.g. from the settings screen. */
export function setManualRate(date: string, currency: CurrencyCode, rateToPrb: number) {
  return ratesRepository.save(date, currency, rateToPrb, 'manual');
}
