import { useMemo } from 'react';

import type { Account, Category, Debt, Transaction } from '@/db/schema';
import { useDbQuery } from '@/hooks';
import { accountsRepository } from '@/repositories/accounts';
import { categoriesRepository } from '@/repositories/categories';
import { debtsRepository } from '@/repositories/debts';
import { transactionsRepository } from '@/repositories/transactions';
import { useFilters } from '@/state/FiltersProvider';

/** Operations of the selected period/account plus lookup maps for accounts and categories. */
export function useFeedData() {
  const { period, accountId } = useFilters();
  const { data: txs } = useDbQuery(() => transactionsRepository.list({ period, accountId }), [period, accountId]);
  const { data: accounts } = useDbQuery(() => accountsRepository.list({ includeArchived: true }));
  const { data: categories } = useDbQuery(() => categoriesRepository.listAll());
  const { data: debts } = useDbQuery(() => debtsRepository.list());

  return useMemo(
    () => ({
      txs: txs as Transaction[] | undefined,
      accounts: accounts ?? [],
      categories: categories ?? [],
      accountById: new Map<string, Account>((accounts ?? []).map((a) => [a.id, a])),
      categoryById: new Map<string, Category>((categories ?? []).map((c) => [c.id, c])),
      debtById: new Map<string, Debt>((debts ?? []).map((d) => [d.id, d])),
    }),
    [txs, accounts, categories, debts],
  );
}
