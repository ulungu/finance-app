import { interestOnPayout, type AccountInterest, type InterestDraft } from '@/domain/interest';
import { addDays } from '@/domain/period';
import { useDbQuery } from '@/hooks';
import { fmt, t } from '@/i18n';
import type { AccountWithBalance } from '@/repositories/accounts';
import { categoriesRepository } from '@/repositories/categories';
import { settingsRepository } from '@/repositories/settings';
import { transactionsRepository } from '@/repositories/transactions';
import { showToast } from '@/state/toast';

/** Interest settings of savings accounts and which payouts are already handled; both live in synced settings. */
export function useInterest() {
  const { data: map } = useDbQuery(() => settingsRepository.get('accountInterest'));
  const { data: handled } = useDbQuery(() => settingsRepository.get('interestHandled'));
  return { map: map ?? {}, handled: handled ?? {} };
}

async function setHandled(accountId: string, date: string | null): Promise<void> {
  const h = { ...((await settingsRepository.get('interestHandled')) ?? {}) };
  if (date) h[accountId] = date;
  else delete h[accountId];
  await settingsRepository.set('interestHandled', h);
}

/** Income category «Проценты»: the existing one, or a new one on the first payout. */
async function interestCategoryId(): Promise<string> {
  const name = t.accounts.interest.category.toLowerCase();
  const found = (await categoriesRepository.listAll()).find(
    (c) => c.kind === 'income' && !c.parentId && !c.deleted && c.name.trim().toLowerCase() === name,
  );
  if (found) return found.id;
  return categoriesRepository.save(null, { kind: 'income', name: t.accounts.interest.category, icon: 'percent-outline', color: '#2E7558' }, []);
}

/** Where the interest of `cfg` is paid: this account, or the chosen one when it is not capitalized. */
export function payoutAccountOf(cfg: AccountInterest, accountId: string): string {
  return cfg.payout === 'monthly' && !cfg.capitalize && cfg.payoutAccountId ? cfg.payoutAccountId : accountId;
}

export const interestActions = {
  /**
   * Saves (or with null removes) the interest settings of an account. When interest is turned on,
   * payouts are offered from today on, so an old opening date does not bring a pile of past drafts.
   */
  async save(accountId: string, cfg: AccountInterest | null, today: string): Promise<void> {
    const map = { ...((await settingsRepository.get('accountInterest')) ?? {}) };
    const wasOn = accountId in map;
    if (!cfg && !wasOn) return;
    if (cfg) map[accountId] = cfg;
    else delete map[accountId];
    await settingsRepository.set('accountInterest', map);
    if (cfg && !wasOn) await setHandled(accountId, addDays(today, -1));
    if (!cfg) await setHandled(accountId, null);
  },

  /** Writes the payout as an income «Проценты» on its date; amount from the current balance. */
  async confirm(draft: InterestDraft, account: AccountWithBalance, cfg: AccountInterest, accounts: AccountWithBalance[]): Promise<void> {
    const amount = interestOnPayout(cfg, account.balance, draft.date);
    const targetId = payoutAccountOf(cfg, account.id);
    const target = accounts.find((a) => a.id === targetId && !a.archived && a.currency === account.currency) ?? account;
    let id: string | null = null;
    if (amount > 0) {
      id = await transactionsRepository.create({
        type: 'income',
        date: draft.date,
        accountId: target.id,
        categoryId: await interestCategoryId(),
        subcategoryId: null,
        amount,
        currency: target.currency,
        toAccountId: null,
        toAmount: null,
        rate: null,
        note: fmt(t.accounts.interest.note, { name: account.name }),
      });
    }
    const before = (await settingsRepository.get('interestHandled'))?.[account.id] ?? null;
    await setHandled(account.id, draft.date);
    showToast(t.transaction.saved.income, {
      label: t.transaction.undo,
      run: async () => {
        if (id) await transactionsRepository.remove(id);
        await setHandled(account.id, before);
      },
    });
  },

  /** Hides this payout without writing anything. */
  async skip(draft: InterestDraft): Promise<void> {
    await setHandled(draft.accountId, draft.date);
  },
};
