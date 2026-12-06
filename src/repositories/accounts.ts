import { and, asc, eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { accounts, type Account, type NewAccount } from '@/db/schema';
import { newId, nowIso } from '@/domain/id';

export const accountsRepository = {
  list(opts: { includeArchived?: boolean } = {}): Promise<Account[]> {
    const where = opts.includeArchived
      ? eq(accounts.deleted, false)
      : and(eq(accounts.deleted, false), eq(accounts.archived, false));
    return db.select().from(accounts).where(where).orderBy(asc(accounts.sortOrder), asc(accounts.name));
  },

  async get(id: string): Promise<Account | undefined> {
    const [row] = await db.select().from(accounts).where(eq(accounts.id, id));
    return row;
  },

  async create(data: Omit<NewAccount, 'id'>): Promise<string> {
    const id = newId();
    await db.insert(accounts).values({ ...data, id });
    return id;
  },

  async update(id: string, data: Partial<Omit<NewAccount, 'id'>>): Promise<void> {
    await db.update(accounts).set({ ...data, updatedAt: nowIso() }).where(eq(accounts.id, id));
  },

  /** Soft delete: the row stays for sync, but disappears from the app. */
  async remove(id: string): Promise<void> {
    await db.update(accounts).set({ deleted: true, updatedAt: nowIso() }).where(eq(accounts.id, id));
  },
};
