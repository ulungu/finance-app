import { and, asc, eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { debts, type Debt, type NewDebt } from '@/db/schema';
import { newId, nowIso } from '@/domain/id';

export const debtsRepository = {
  list(opts: { closed?: boolean } = {}): Promise<Debt[]> {
    const parts = [eq(debts.deleted, false)];
    if (opts.closed !== undefined) parts.push(eq(debts.closed, opts.closed));
    return db.select().from(debts).where(and(...parts)).orderBy(asc(debts.dueDate));
  },

  async get(id: string): Promise<Debt | undefined> {
    const [row] = await db.select().from(debts).where(eq(debts.id, id));
    return row;
  },

  async create(data: Omit<NewDebt, 'id'>): Promise<string> {
    const id = newId();
    await db.insert(debts).values({ ...data, id });
    return id;
  },

  async update(id: string, data: Partial<Omit<NewDebt, 'id'>>): Promise<void> {
    await db.update(debts).set({ ...data, updatedAt: nowIso() }).where(eq(debts.id, id));
  },

  async remove(id: string): Promise<void> {
    await db.update(debts).set({ deleted: true, updatedAt: nowIso() }).where(eq(debts.id, id));
  },
};
