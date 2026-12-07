import { and, asc, desc, eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { debts, transactions, type Debt, type NewDebt, type Transaction } from '@/db/schema';
import { debtOperationType, remaining } from '@/domain/debts';
import { newId, nowIso } from '@/domain/id';
import type { Minor } from '@/domain/money';

export interface NewDebtInput extends Omit<NewDebt, 'id' | 'repaidAmount' | 'closed'> {
  /** Account the money moved from/to; null = do not touch any account balance. */
  accountId: string | null;
  date: string;
}

// Note: expo-sqlite transactions in Drizzle are synchronous — .run()/.get()/.all(), no await inside.
export const debtsRepository = {
  list(opts: { closed?: boolean } = {}): Promise<Debt[]> {
    const parts = [eq(debts.deleted, false)];
    if (opts.closed !== undefined) parts.push(eq(debts.closed, opts.closed));
    return db.select().from(debts).where(and(...parts)).orderBy(asc(debts.dueDate), desc(debts.createdAt));
  },

  async get(id: string): Promise<Debt | undefined> {
    const [row] = await db.select().from(debts).where(eq(debts.id, id));
    return row;
  },

  /** Operations linked to the debt (issue and return), newest first. */
  operations(debtId: string): Promise<Transaction[]> {
    return db
      .select()
      .from(transactions)
      .where(and(eq(transactions.debtId, debtId), eq(transactions.deleted, false)))
      .orderBy(desc(transactions.date), desc(transactions.createdAt));
  },

  /** Records a debt and, if an account is given, the money movement on that account. */
  async create(input: NewDebtInput): Promise<string> {
    const { accountId, date, ...data } = input;
    const id = newId();
    db.transaction((tx) => {
      tx.insert(debts).values({ ...data, id }).run();
      if (accountId) {
        tx.insert(transactions)
          .values({
            id: newId(),
            type: debtOperationType(data.direction, 'create'),
            date,
            accountId,
            amount: data.amount,
            currency: data.currency,
            note: data.comment ?? null,
            debtId: id,
          })
          .run();
      }
    });
    return id;
  },

  /** «Долг вернули»: closes the debt and, if an account is given, records the money coming back / going out. */
  async markRepaid(debtId: string, accountId: string | null, date: string): Promise<void> {
    db.transaction((tx) => {
      const d = tx.select().from(debts).where(eq(debts.id, debtId)).get();
      if (!d || d.closed) return;
      const left = remaining(d);
      tx.update(debts)
        .set({ repaidAmount: d.amount, closed: true, updatedAt: nowIso() })
        .where(eq(debts.id, debtId))
        .run();
      if (accountId && left > 0) {
        tx.insert(transactions)
          .values({
            id: newId(),
            type: debtOperationType(d.direction, 'repay'),
            date,
            accountId,
            amount: left,
            currency: d.currency,
            debtId,
          })
          .run();
      }
    });
  },

  /**
   * Changes the amount of an open debt (e.g. part was returned) and the amount of the operation
   * that issued it, so the account balance stays consistent.
   */
  async changeAmount(debtId: string, amount: Minor): Promise<void> {
    db.transaction((tx) => {
      const d = tx.select().from(debts).where(eq(debts.id, debtId)).get();
      if (!d || d.closed) return;
      tx.update(debts).set({ amount, updatedAt: nowIso() }).where(eq(debts.id, debtId)).run();
      tx.update(transactions)
        .set({ amount, updatedAt: nowIso() })
        .where(and(eq(transactions.debtId, debtId), eq(transactions.type, debtOperationType(d.direction, 'create'))))
        .run();
    });
  },

  async update(id: string, data: Partial<Pick<NewDebt, 'person' | 'dueDate' | 'comment' | 'includeInFinances'>>): Promise<void> {
    await db.update(debts).set({ ...data, updatedAt: nowIso() }).where(eq(debts.id, id));
  },

  /** Deletes the debt together with its operations, so account balances return to what they were. */
  async remove(id: string): Promise<void> {
    db.transaction((tx) => {
      tx.update(debts).set({ deleted: true, updatedAt: nowIso() }).where(eq(debts.id, id)).run();
      tx.update(transactions).set({ deleted: true, updatedAt: nowIso() }).where(eq(transactions.debtId, id)).run();
    });
  },
};
