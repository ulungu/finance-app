import { and, desc, eq, lte } from 'drizzle-orm';

import { db } from '@/db/client';
import { rates } from '@/db/schema';
import { CURRENCIES, type CurrencyCode } from '@/domain/currency';
import { nowIso } from '@/domain/id';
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

  async save(date: string, currency: CurrencyCode, rateToPrb: number, source: RateSource): Promise<void> {
    await db
      .insert(rates)
      .values({ date, currency, rateToPrb, source })
      .onConflictDoUpdate({
        target: [rates.date, rates.currency],
        set: { rateToPrb, source, updatedAt: nowIso() },
      });
  },
};
