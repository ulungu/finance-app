import { and, desc, eq, lte } from 'drizzle-orm';

import { db } from '@/db/client';
import { rates } from '@/db/schema';
import { CURRENCIES, type CurrencyCode } from '@/domain/currency';
import { nowIso } from '@/domain/id';
import type { Rate } from '@/db/schema';
import type { RateTable } from '@/domain/rates';
import type { RateSource } from '@/domain/types';

export const ratesRepository = {
  /** Latest known rate for each currency on or before `date` (falls back to older cached rates). */
  async tableOn(date: string): Promise<RateTable> {
    const table: RateTable = {};
    for (const currency of CURRENCIES) {
      if (currency === 'PRB') continue;
      const [row] = await db
        .select()
        .from(rates)
        .where(and(eq(rates.currency, currency), lte(rates.date, date)))
        .orderBy(desc(rates.date))
        .limit(1);
      if (row) table[currency] = row.rateToPrb;
    }
    return table;
  },

  /** Most recent stored rate row for each currency (any date). */
  async latest(): Promise<Partial<Record<CurrencyCode, Rate>>> {
    const out: Partial<Record<CurrencyCode, Rate>> = {};
    for (const currency of CURRENCIES) {
      if (currency === 'PRB') continue;
      const [row] = await db.select().from(rates).where(eq(rates.currency, currency)).orderBy(desc(rates.date)).limit(1);
      if (row) out[currency] = row;
    }
    return out;
  },

  async save(date: string, currency: CurrencyCode, rateToPrb: number, source: RateSource): Promise<void> {
    // No upsert: see settingsRepository.set (sync triggers and ON CONFLICT do not mix).
    const where = and(eq(rates.date, date), eq(rates.currency, currency));
    const [row] = await db.select({ date: rates.date }).from(rates).where(where);
    if (row) await db.update(rates).set({ rateToPrb, source, updatedAt: nowIso() }).where(where);
    else await db.insert(rates).values({ date, currency, rateToPrb, source });
  },
};
