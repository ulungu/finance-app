import { and, asc, eq, or, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { accounts, transactions, type Account, type NewAccount } from '@/db/schema';
import { accountBalance, type AccountTotals } from '@/domain/accounts';
import { newId, nowIso } from '@/domain/id';
import type { Minor } from '@/domain/money';
import { toIsoDate } from '@/domain/period';

export interface AccountWithBalance extends Account {
  balance: Minor;
}

/** Per-account totals of all non-deleted operations, computed in SQL. */
async function totalsByAccount(): Promise<Map<string, AccountTotals>> {
  const amountInAccountCcy = sql`coalesce(${transactions.accountAmount}, ${transactions.amount})`;
  const own = await db
    .select({
      accountId: transactions.accountId,
      movement: sql<number>`sum(case when ${transactions.type} in ('income', 'debt_in', 'adjust_in') then ${amountInAccountCcy} else -${amountInAccountCcy} end)`,
    })
    .from(transactions)
    .where(eq(transactions.deleted, false))
    .groupBy(transactions.accountId);
  const incoming = await db
    .select({
      accountId: transactions.toAccountId,
      total: sql<number>`sum(coalesce(${transactions.toAmount}, ${transactions.amount}))`,
    })
    .from(transactions)
    .where(and(eq(transactions.deleted, false), eq(transactions.type, 'transfer')))
    .groupBy(transactions.toAccountId);

  const map = new Map<string, AccountTotals>();
  for (const r of own) map.set(r.accountId, { ownMovement: Number(r.movement) || 0, incoming: 0 });
  for (const r of incoming) {
    if (!r.accountId) continue;
    const t = map.get(r.accountId) ?? { ownMovement: 0, incoming: 0 };
    t.incoming = Number(r.total) || 0;
    map.set(r.accountId, t);
  }
  return map;
}

/** Only one account can be the main one (preselected in new operations, starred in the list). */
async function clearMain(): Promise<void> {
  await db.update(accounts).set({ isMain: false, updatedAt: nowIso() }).where(eq(accounts.isMain, true));
}

export const accountsRepository = {
  list(opts: { includeArchived?: boolean } = {}): Promise<Account[]> {
    const where = opts.includeArchived
      ? eq(accounts.deleted, false)
      : and(eq(accounts.deleted, false), eq(accounts.archived, false));
    return db.select().from(accounts).where(where).orderBy(asc(accounts.sortOrder), asc(accounts.createdAt));
  },

  /** All non-deleted accounts (archived included) with their current balance. */
  async listWithBalances(): Promise<AccountWithBalance[]> {
    const [rows, totals] = await Promise.all([this.list({ includeArchived: true }), totalsByAccount()]);
    return rows.map((a) => ({ ...a, balance: accountBalance(a.initialBalance, totals.get(a.id)) }));
  },

  async get(id: string): Promise<Account | undefined> {
    const [row] = await db.select().from(accounts).where(eq(accounts.id, id));
    return row;
  },

  async getWithBalance(id: string): Promise<AccountWithBalance | undefined> {
    const a = await this.get(id);
    if (!a) return undefined;
    const totals = await totalsByAccount();
    return { ...a, balance: accountBalance(a.initialBalance, totals.get(id)) };
  },

  async hasTransactions(id: string): Promise<boolean> {
    const [row] = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(
        and(
          eq(transactions.deleted, false),
          or(eq(transactions.accountId, id), eq(transactions.toAccountId, id)),
        ),
      )
      .limit(1);
    return row !== undefined;
  },

  async create(data: Omit<NewAccount, 'id'>): Promise<string> {
    const id = newId();
    if (data.isMain) await clearMain();
    const [last] = await db
      .select({ max: sql<number>`coalesce(max(${accounts.sortOrder}), -1)` })
      .from(accounts);
    await db.insert(accounts).values({ sortOrder: (last?.max ?? -1) + 1, ...data, id });
    return id;
  },

  /**
   * Brings the account to the desired balance.
   * Without `record`: the difference is a «Корректировка» operation (not income or expenses anywhere).
   * With `record`: the difference becomes an ordinary expense (balance went down) or income (went up)
   * in the given category, counted like any other operation.
   */
  async adjustBalance(
    account: AccountWithBalance,
    desired: Minor,
    record?: { categoryId: string; note?: string | null },
  ): Promise<void> {
    const delta = desired - account.balance;
    if (delta === 0) return;
    await db.insert(transactions).values({
      id: newId(),
      type: record ? (delta > 0 ? 'income' : 'expense') : delta > 0 ? 'adjust_in' : 'adjust_out',
      date: toIsoDate(new Date()),
      accountId: account.id,
      categoryId: record?.categoryId ?? null,
      amount: Math.abs(delta),
      currency: account.currency,
      note: record?.note ?? null,
    });
  },

  async update(id: string, data: Partial<Omit<NewAccount, 'id'>>): Promise<void> {
    if (data.isMain) await clearMain();
    await db.update(accounts).set({ ...data, updatedAt: nowIso() }).where(eq(accounts.id, id));
  },

  /**
   * Removes an account. If it already has operations, it is archived instead so history stays correct.
   * Returns what actually happened.
   */
  async remove(id: string): Promise<'deleted' | 'archived'> {
    if (await this.hasTransactions(id)) {
      await this.update(id, { archived: true });
      return 'archived';
    }
    await db.update(accounts).set({ deleted: true, updatedAt: nowIso() }).where(eq(accounts.id, id));
    return 'deleted';
  },
};
