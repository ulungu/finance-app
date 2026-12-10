import { useMemo } from 'react';

import { toIsoDate } from '@/domain/period';
import { parseQuickEntry, quickToDraft, type QuickParse } from '@/domain/quickEntry';
import { buildTransaction } from '@/domain/transactionDraft';
import { useDbQuery, useRates } from '@/hooks';
import { t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { categoriesRepository } from '@/repositories/categories';
import { transactionsRepository } from '@/repositories/transactions';
import { showToast } from '@/state/toast';

/**
 * Quick entry («кофе 120+45 карта вчера»): parses the text against the accounts and categories in the database
 * and saves it through the same buildTransaction → transactionsRepository path as the operation window.
 */
export function useQuickEntry(text: string) {
  const rates = useRates();
  const { data: accounts } = useDbQuery(() => accountsRepository.listWithBalances());
  const { data: categories } = useDbQuery(() => categoriesRepository.listAll());

  const parse: QuickParse | null = useMemo(() => {
    if (!text.trim() || !accounts || !categories) return null;
    return parseQuickEntry(text, { categories, accounts, today: toIsoDate(new Date()) });
  }, [text, accounts, categories]);

  const ready = Boolean(parse && parse.missing.length === 0);

  /** Saves the operation; returns false when something is missing. Shows «Расход сохранён · Отменить». */
  async function save(): Promise<boolean> {
    if (!parse || !accounts) return false;
    const { record } = buildTransaction(quickToDraft(parse, accounts, rates));
    if (!record) return false;
    const id = await transactionsRepository.create(record);
    showToast(t.transaction.saved[record.type as 'expense' | 'income' | 'transfer'], {
      label: t.transaction.undo,
      run: () => transactionsRepository.remove(id),
    });
    return true;
  }

  return {
    parse,
    ready,
    save,
    accountById: new Map((accounts ?? []).map((a) => [a.id, a])),
    categoryById: new Map((categories ?? []).map((c) => [c.id, c])),
  };
}
