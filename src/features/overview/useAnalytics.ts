import { useMemo } from 'react';

import type { Account, Category, Transaction } from '@/db/schema';
import { computeFinances } from '@/domain/finances';
import {
  capitalHistory,
  capitalSince,
  categoryTree,
  compareCategories,
  comparisonWindows,
  daysBetween,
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
    // Months before the first operation would only show empty bars.
    const flow = monthlyFlow(txs, months12, m);
    const firstData = flow.findIndex((f) => f.income > 0 || f.expense > 0);
    const flowShown = firstData < 0 ? flow.slice(-1) : flow.slice(firstData);
    // The budget is shared by all accounts, so its pace and plan ignore the account filter.
    const pace = monthPace(allTx, month, today, m);

    const tree = categoryTree(inPeriod, 'expense', m, null);
    const compare = windows ? compareCategories(txs, windows, monthsEnding(endMonth, 6), m) : [];

    const spentByCat = new Map<string, number>();
    for (const n of categoryTree(allTx, 'expense', m, monthRange(month))) spentByCat.set(n.id, n.value);
    const expenseIds = new Set(categories.filter((c) => c.kind === 'expense').map((c) => c.id));
    const plans = planFact(spentByCat, limits, monthShare(month, today), expenseIds);
    const planTotal = plans.reduce((s, p) => s + p.plan, 0);

    const live = accounts.filter((a) => !a.archived);
    const personal = debts
      .filter((d) => d.includeInFinances)
      .map((d) => {
        const linked = allTx.filter((tx) => tx.debtId === d.id).map((tx) => tx.date);
        const since = [d.createdAt.slice(0, 10), ...linked].sort()[0]!;
        return { id: d.id, direction: d.direction, remaining: d.amount - d.repaidAmount, currency: d.currency, since };
      });
    const firstDate = allTx.reduce<string | null>((min, tx) => (min == null || tx.date < min ? tx.date : min), null);
    const capital = capitalSince(capitalHistory(live, allTx, months12, m, personal), firstDate);
    const fin = computeFinances(live, personal, main, rates);

    const calEnd = period.to && period.to < today ? period.to : today;
    const calendar = dailyExpenses(txs, m, { from: addDays(calEnd, -CALENDAR_WEEKS * 7), to: calEnd });

    const categoryById = new Map<string, Category>(categories.map((c) => [c.id, c]));
    const accountById = new Map<string, Account>(accounts.map((a) => [a.id, a]));
    // Newest first, as the repository returns them.
    const recent = (inPeriod as Transaction[]).slice(0, 5);
    // Days of the period that have passed (for «в среднем N в день» and «за те же N дней»).
    const passedTo = range ? (range.to < today ? range.to : today) : today;
    const passedDays = range && passedTo >= range.from ? daysBetween(range.from, passedTo) : 0;

    return {
      main,
      today,
      month,
      income,
      expense,
      prev,
      curInWindow,
      flow: flowShown,
      windows,
      recent,
      accountById,
      passedDays,
      ongoing: !!range && today >= range.from && today < range.to,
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
