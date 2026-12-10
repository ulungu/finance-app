import { newId } from '@/domain/id';
import { dueDate, type RegularHandled, type RegularPayment } from '@/domain/regular';
import { useDbQuery } from '@/hooks';
import { t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { settingsRepository } from '@/repositories/settings';
import { transactionsRepository } from '@/repositories/transactions';
import { showToast } from '@/state/toast';

/** Regular payments and which months are already handled; both live in synced settings. */
export function useRegular() {
  const { data: payments } = useDbQuery(() => settingsRepository.get('regularPayments'));
  const { data: handled } = useDbQuery(() => settingsRepository.get('regularHandled'));
  return { payments: payments ?? [], handled: handled ?? {}, loaded: payments !== undefined || handled !== undefined };
}

async function list(): Promise<RegularPayment[]> {
  return (await settingsRepository.get('regularPayments')) ?? [];
}

async function markHandled(id: string, month: string): Promise<void> {
  const h: RegularHandled = { ...((await settingsRepository.get('regularHandled')) ?? {}) };
  h[id] = month;
  await settingsRepository.set('regularHandled', h);
}

export const regularActions = {
  async save(p: Omit<RegularPayment, 'id'> & { id?: string }): Promise<void> {
    const all = await list();
    const id = p.id ?? newId();
    const next = all.some((x) => x.id === id) ? all.map((x) => (x.id === id ? { ...p, id } : x)) : [...all, { ...p, id }];
    await settingsRepository.set('regularPayments', next);
  },

  async remove(id: string): Promise<void> {
    await settingsRepository.set('regularPayments', (await list()).filter((x) => x.id !== id));
  },

  async setActive(id: string, active: boolean): Promise<void> {
    await settingsRepository.set('regularPayments', (await list()).map((x) => (x.id === id ? { ...x, active } : x)));
  },

  /** Writes this month's operation for the payment (on its due day) and hides the draft. */
  async confirm(p: RegularPayment, today: string): Promise<void> {
    const month = today.slice(0, 7);
    const account = await accountsRepository.get(p.accountId);
    if (!account) return;
    const id = await transactionsRepository.create({
      type: p.type,
      date: dueDate(p, month),
      accountId: p.accountId,
      categoryId: p.categoryId,
      subcategoryId: null,
      amount: p.amount,
      currency: account.currency,
      toAccountId: null,
      toAmount: null,
      rate: null,
      note: p.name,
    });
    await markHandled(p.id, month);
    showToast(t.transaction.saved[p.type], {
      label: t.transaction.undo,
      run: async () => {
        await transactionsRepository.remove(id);
        const h = { ...((await settingsRepository.get('regularHandled')) ?? {}) };
        delete h[p.id];
        await settingsRepository.set('regularHandled', h);
      },
    });
  },

  /** Hides this month's draft without writing anything. */
  async skip(p: RegularPayment, today: string): Promise<void> {
    await markHandled(p.id, today.slice(0, 7));
  },
};
