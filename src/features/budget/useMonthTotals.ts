import { useMemo } from 'react';

import { sumInCurrency } from '@/domain/accounts';
import { monthRange } from '@/domain/budget';
import type { Minor } from '@/domain/money';
import type { CategoryKind } from '@/domain/types';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { categoriesRepository } from '@/repositories/categories';

export /** Category totals for a whole month in the main currency (all accounts: the budget is shared). */
function useMonthTotals(kind: CategoryKind, month: string) {
  const main = useMainCurrency();
  const rates = useRates();
  const { data } = useDbQuery(
    () => categoriesRepository.totals(kind, { kind: 'month', ...monthRange(month) }, null),
    [kind, month],
  );
  return useMemo(() => {
    const m = new Map<string, Minor>();
    for (const r of data ?? []) {
      const { total } = sumInCurrency([{ amount: r.total, currency: r.currency }], main, rates);
      m.set(r.categoryId, (m.get(r.categoryId) ?? 0) + total);
    }
    return m;
  }, [data, main, rates]);
}

