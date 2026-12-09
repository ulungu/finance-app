import { useMemo } from 'react';

import type { Category } from '@/db/schema';
import { computeFinances } from '@/domain/finances';
import {
  capitalHistory,
  categoryTree,
  compareCategories,
  comparisonWindows,
  dailyExpenses,
  monthPace,
  monthShare,
  monthlyFlow,
  monthsEnding,
  planFact,
  sumOf,
  type AnTx,
  type Money,
} from '@/domain/analytics';
import { addDays, monthOf, monthRange, toIsoDate } from '@/domain/period';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { accountsRepository } from '@/repositories/accounts';
import { budgetsRepository } from '@/repositories/budgets';
import { categoriesRepository } from '@/repositories/categories';
import { debtsRepository } from '@/repositories/debts';
import { transactionsRepository } from '@/repositories/transactions';
import { useFilters } from '@/state/FiltersProvider';

/** Days shown in the spending calendar (a year of whole weeks). */
export const CALENDAR_WEEKS = 53;

/** Everything the web «Обзор» dashboard shows, for the selected period and account. */
export function useAnalytics() {
  const { period, accountId } = useFilters();
  const main = useMainCurrency();
  const rates = useRates();
  const today = toIsoDate(new Date());
  const month = monthOf(period.from && period.from <= today ? period.from : today);

  const { data: all } = useDbQuery(() => transactionsRepository.list({}), []);
  const { data: accounts } = useDbQuery(() => accountsRepository.listWithBalances());
  const { data: debts } = useDbQuery(() => debtsRepository.list({ closed: false }));
  const { data: categories } = useDbQuery(() => categoriesRepository.listAll());
  const { data: limits } = useDbQuery(() => budgetsRepository.limitsFor(month), [month]);

  return useMemo(() => {
    if (!all || !accounts || !debts || !categories || !limits) return null;
    const m: Money = { main, rates };
    const allTx = all as AnTx[];
    // Flows follow the account filter of the header; capital always covers every account.
    const txs = accountId ? allTx.filter((tx) => tx.accountId === accountId || tx.toAccountId === accountId) : allTx;
    const range = period.from && period.to ? { from: period.from, to: period.to } : null;
    const inPeriod = range ? txs.filter((tx) => tx.date >= range.from && tx.date <= range.to) : txs;

    const income = sumOf(inPeriod, 'income', m);
    const expense = sumOf(inPeriod, 'expense', m);
    const windows = comparisonWindows(period, today);
    const prev = windows
      ? { income: sumOf(txs, 'income', m, windows.prev), expense: sumOf(txs, 'expense', m, windows.prev), cur: windows.cur }
      : null;
    const curInWindow = windows
      ? { income: sumOf(txs, 'income', m, windows.cur), expense: sumOf(txs, 'expense', m, windows.cur) }
      : null;

    const endMonth = monthOf(period.to && period.to < today ? period.to : today);
    const months12 = monthsEnding(endMonth, 12);
    const flow = monthlyFlow(txs, months12, m);
    // The budget is shared by all accounts, so its pace and plan ignore the account filter.
    const pace = monthPace(allTx, month, today, m);

    const tree = categoryTree(inPeriod, 'expense', m, null);
    const compare = windows ? compareCategories(txs, windows, monthsEnding(endMonth, 6), m) : [];

    const spentByCat = new Map<string, number>();
    for (const n of categoryTree(allTx, 'expense', m, monthRange(month))) spentByCat.set(n.id, n.value);
    const plans = planFact(spentByCat, limits, monthShare(month, today));
    const planTotal = plans.reduce((s, p) => s + p.plan, 0);

    const live = accounts.filter((a) => !a.archived);
    const capital = capitalHistory(live, allTx, months12, m);
    const fin = computeFinances(
      live,
      debts.filter((d) => d.includeInFinances).map((d) => ({ direction: d.direction, remaining: d.amount - d.repaidAmount, currency: d.currency })),
      main,
      rates,
    );

    const calEnd = period.to && period.to < today ? period.to : today;
    const calendar = dailyExpenses(txs, m, { from: addDays(calEnd, -CALENDAR_WEEKS * 7), to: calEnd });

    const categoryById = new Map<string, Category>(categories.map((c) => [c.id, c]));

    return {
      main,
      today,
      month,
      income,
      expense,
      prev,
      curInWindow,
      flow,
      pace,
      planTotal,
      tree,
      compare,
      plans,
      capital,
      net: fin.net,
      calendar,
      calEnd,
      categoryById,
    };
  }, [all, accounts, debts, categories, limits, accountId, period, main, rates, today, month]);
}

export type Analytics = NonNullable<ReturnType<typeof useAnalytics>>;
