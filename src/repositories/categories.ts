import { and, asc, eq, isNull } from 'drizzle-orm';

import { db } from '@/db/client';
import { categories, type Category, type NewCategory } from '@/db/schema';
import { newId, nowIso } from '@/domain/id';
import type { CategoryKind } from '@/domain/types';

export const categoriesRepository = {
  /** Top-level categories of one kind (subcategories excluded). */
  listTopLevel(kind: CategoryKind): Promise<Category[]> {
    return db
      .select()
      .from(categories)
      .where(
        and(
          eq(categories.kind, kind),
          isNull(categories.parentId),
          eq(categories.deleted, false),
          eq(categories.archived, false),
        ),
      )
      .orderBy(asc(categories.sortOrder));
  },

  listSubcategories(parentId: string): Promise<Category[]> {
    return db
      .select()
      .from(categories)
      .where(and(eq(categories.parentId, parentId), eq(categories.deleted, false)))
      .orderBy(asc(categories.sortOrder));
  },

  async get(id: string): Promise<Category | undefined> {
    const [row] = await db.select().from(categories).where(eq(categories.id, id));
    return row;
  },

  async create(data: Omit<NewCategory, 'id'>): Promise<string> {
    const id = newId();
    await db.insert(categories).values({ ...data, id });
    return id;
  },

  async update(id: string, data: Partial<Omit<NewCategory, 'id'>>): Promise<void> {
    await db.update(categories).set({ ...data, updatedAt: nowIso() }).where(eq(categories.id, id));
  },

  async remove(id: string): Promise<void> {
    await db.update(categories).set({ deleted: true, updatedAt: nowIso() }).where(eq(categories.id, id));
  },
};
