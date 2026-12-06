import { useMemo } from 'react';

import { sumInCurrency } from '@/domain/accounts';
import type { CurrencyCode } from '@/domain/currency';
import type { Minor } from '@/domain/money';
import type { CategoryKind } from '@/domain/types';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { categoriesRepository } from '@/repositories/categories';
import { useFilters } from '@/state/FiltersProvider';

/** Totals per category (in the main currency) for the selected period and account. */
export function useCategoryTotals(kind: CategoryKind) {
  const { period, accountId } = useFilters();
  const main = useMainCurrency();
  const rates = useRates();
  const { data } = useDbQuery(
    () => categoriesRepository.totals(kind, period, accountId),
    [kind, period, accountId],
  );

  return useMemo(() => {
    const byCategory = new Map<string, Minor>();
    const missing = new Set<CurrencyCode>();
    for (const row of data ?? []) {
      const { total, missingRates } = sumInCurrency([{ amount: row.total, currency: row.currency }], main, rates);
      missingRates.forEach((c) => missing.add(c));
      byCategory.set(row.categoryId, (byCategory.get(row.categoryId) ?? 0) + total);
    }
    const total = [...byCategory.values()].reduce((a, v) => a + v, 0);
    return { byCategory, total, main, missingRates: [...missing], loaded: data !== undefined };
  }, [data, main, rates]);
}
