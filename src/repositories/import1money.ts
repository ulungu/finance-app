import { eq, inArray } from 'drizzle-orm';

import { accounts, budgets, categories, db, settings, transactions } from '@/db';
import type { ExistingData, ImportPlan } from '@/domain/import1moneyPlan';
import type { RegularPayment } from '@/domain/regular';

/** Rows per INSERT, well below SQLite's bound-parameter limit. */
const CHUNK = 100;

function chunks<T>(rows: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK) out.push(rows.slice(i, i + CHUNK));
  return out;
}

export const import1moneyRepository = {
  /** What the app has now, deleted rows included. */
  async loadExisting(): Promise<ExistingData> {
    const [a, c, t, b] = await Promise.all([
      db.select().from(accounts),
      db.select().from(categories),
      db.select().from(transactions),
      db.select().from(budgets),
    ]);
    return { accounts: a, categories: c, transactions: t, budgets: b };
  },

  /**
   * Writes the plan in one SQLite transaction: any error leaves the data as it was.
   * Rows are only marked deleted, never erased, so the ordinary sync carries the change to the cloud.
   */
  apply(plan: ImportPlan): void {
    const at = new Date().toISOString();
    db.transaction((tx) => {
      const removal = { deleted: true, updatedAt: at };
      for (const ids of chunks(plan.remove.transactions)) tx.update(transactions).set(removal).where(inArray(transactions.id, ids)).run();
      for (const ids of chunks(plan.remove.budgets)) tx.update(budgets).set(removal).where(inArray(budgets.id, ids)).run();
      for (const ids of chunks(plan.remove.categories)) tx.update(categories).set(removal).where(inArray(categories.id, ids)).run();
      for (const ids of chunks(plan.remove.accounts)) tx.update(accounts).set(removal).where(inArray(accounts.id, ids)).run();

      const write = <R extends { id: string }>(
        rows: R[],
        known: Set<string>,
        update: (row: R) => void,
        insert: (part: R[]) => void,
      ) => {
        for (const row of rows) if (known.has(row.id)) update(row);
        for (const part of chunks(rows.filter((r) => !known.has(r.id)))) insert(part);
      };
      const idsOf = (rows: { id: string }[]) => new Set(rows.map((r) => r.id));

      write(
        plan.accounts,
        idsOf(tx.select({ id: accounts.id }).from(accounts).all()),
        (r) => tx.update(accounts).set({ ...r, updatedAt: at }).where(eq(accounts.id, r.id)).run(),
        (part) => tx.insert(accounts).values(part.map((r) => ({ ...r, createdAt: at, updatedAt: at }))).run(),
      );
      write(
        plan.categories,
        idsOf(tx.select({ id: categories.id }).from(categories).all()),
        (r) => tx.update(categories).set({ ...r, updatedAt: at }).where(eq(categories.id, r.id)).run(),
        (part) => tx.insert(categories).values(part.map((r) => ({ ...r, createdAt: at, updatedAt: at }))).run(),
      );
      write(
        plan.transactions,
        idsOf(tx.select({ id: transactions.id }).from(transactions).all()),
        (r) => tx.update(transactions).set({ ...r, updatedAt: at }).where(eq(transactions.id, r.id)).run(),
        (part) => tx.insert(transactions).values(part.map((r) => ({ ...r, updatedAt: at }))).run(),
      );
      write(
        plan.budgets,
        idsOf(tx.select({ id: budgets.id }).from(budgets).all()),
        (r) => tx.update(budgets).set({ ...r, updatedAt: at }).where(eq(budgets.id, r.id)).run(),
        (part) => tx.insert(budgets).values(part.map((r) => ({ ...r, createdAt: at, updatedAt: at }))).run(),
      );

      // Regular payments on an account that is gone are switched off; a category that is gone is cleared.
      if (plan.remove.accounts.length || plan.remove.categories.length) {
        const row = tx.select().from(settings).where(eq(settings.key, 'regularPayments')).get();
        if (row) {
          const list = JSON.parse(row.value) as RegularPayment[];
          const next = list.map((p) => ({
            ...p,
            active: p.active && !plan.remove.accounts.includes(p.accountId),
            categoryId: p.categoryId && plan.remove.categories.includes(p.categoryId) ? null : p.categoryId,
          }));
          const value = JSON.stringify(next);
          if (value !== row.value) tx.update(settings).set({ value }).where(eq(settings.key, 'regularPayments')).run();
        }
      }
    });
  },
};
