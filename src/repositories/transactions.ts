import { and, desc, eq, gte, inArray, lte, or, type SQL } from 'drizzle-orm';

import { db } from '@/db/client';
import { transactions, type NewTransaction, type Transaction } from '@/db/schema';
import { newId, nowIso } from '@/domain/id';
import type { Period } from '@/domain/period';
import type { TransactionType } from '@/domain/types';

export interface TransactionFilter {
  period?: Period;
  /** Matches both the source and the destination account of transfers. */
  accountId?: string | null;
  categoryId?: string | null;
  type?: TransactionType | null;
}

function buildWhere(f: TransactionFilter): SQL | undefined {
  const parts: (SQL | undefined)[] = [eq(transactions.deleted, false)];
  if (f.period?.from) parts.push(gte(transactions.date, f.period.from));
  if (f.period?.to) parts.push(lte(transactions.date, f.period.to));
  if (f.accountId) {
    parts.push(or(eq(transactions.accountId, f.accountId), eq(transactions.toAccountId, f.accountId)));
  }
  if (f.categoryId) {
    parts.push(or(eq(transactions.categoryId, f.categoryId), eq(transactions.subcategoryId, f.categoryId)));
  }
  if (f.type) parts.push(eq(transactions.type, f.type));
  return and(...parts);
}

export const transactionsRepository = {
  list(filter: TransactionFilter = {}): Promise<Transaction[]> {
    return db
      .select()
      .from(transactions)
      .where(buildWhere(filter))
      .orderBy(desc(transactions.date), desc(transactions.createdAt));
  },

  async get(id: string): Promise<Transaction | undefined> {
    const [row] = await db.select().from(transactions).where(eq(transactions.id, id));
    return row;
  },

  async create(data: Omit<NewTransaction, 'id'>): Promise<string> {
    const id = newId();
    await db.insert(transactions).values({ ...data, id });
    return id;
  },

  async update(id: string, data: Partial<Omit<NewTransaction, 'id'>>): Promise<void> {
    await db.update(transactions).set({ ...data, updatedAt: nowIso() }).where(eq(transactions.id, id));
  },

  /** Same change for several operations (multi-select). */
  async updateMany(ids: string[], data: Partial<Omit<NewTransaction, 'id'>>): Promise<void> {
    if (!ids.length) return;
    await db.update(transactions).set({ ...data, updatedAt: nowIso() }).where(inArray(transactions.id, ids));
  },

  async removeMany(ids: string[]): Promise<void> {
    if (!ids.length) return;
    await db.update(transactions).set({ deleted: true, updatedAt: nowIso() }).where(inArray(transactions.id, ids));
  },

  /** Undo of a delete: the fresh updated_at makes the restored row win over the deleted copy in the cloud. */
  async restore(id: string): Promise<void> {
    await db.update(transactions).set({ deleted: false, updatedAt: nowIso() }).where(eq(transactions.id, id));
  },

  async remove(id: string): Promise<void> {
    await db.update(transactions).set({ deleted: true, updatedAt: nowIso() }).where(eq(transactions.id, id));
  },
};
