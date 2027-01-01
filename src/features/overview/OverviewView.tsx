import { useState } from 'react';
import { View } from 'react-native';

import { PeriodSwitcher } from '@/components';
import type { Category } from '@/db/schema';
import { monthOf, toIsoDate } from '@/domain/period';
import { CategoryActionsSheet } from '@/features/categories/CategoryActionsSheet';
import { fmt, t } from '@/i18n';
import { useFilters } from '@/state/FiltersProvider';
import { BudgetSummary } from '../budget/BudgetSummary';
import { monthName } from '../budget/BudgetView';
import { AppCharts } from './AppCharts';
import { useAnalytics } from './useAnalytics';

/** «Обзор» of the app: the period, its figures and charts, the month's budget. */
export function OverviewView() {
  const { period } = useFilters();
  const a = useAnalytics();
  const [details, setDetails] = useState<Category | null>(null);
  // Budgets are monthly: the month the selected period starts in (the current one for «всё время»).
  const month = monthOf(period.from ?? toIsoDate(new Date()));

  return (
    <View>
      <PeriodSwitcher />
      {a && (
        <AppCharts
          a={a}
          budget={<BudgetSummary month={month} title={fmt(t.budget.summaryTitle, { month: monthName(month) })} />}
          onCategory={(id) => setDetails(a.categoryById.get(id) ?? null)}
        />
      )}
      {a && details && (
        <CategoryActionsSheet category={details} periodTotal={details.kind === 'income' ? a.income : a.expense} actions="quick" onClose={() => setDetails(null)} />
      )}
    </View>
  );
}
