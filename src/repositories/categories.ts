import { and, asc, eq, gte, inArray, isNull, lte, or, sql, type SQL } from 'drizzle-orm';

import { db } from '@/db/client';
import { categories, transactions, type Category, type NewCategory } from '@/db/schema';
import type { BreakdownRow } from '@/domain/categoryBreakdown';
import type { CurrencyCode } from '@/domain/currency';
import { newId, nowIso } from '@/domain/id';
import type { Minor } from '@/domain/money';
import type { Period } from '@/domain/period';
import type { CategoryKind } from '@/domain/types';

export interface CategoryCurrencyTotal {
  categoryId: string;
  currency: CurrencyCode;
  total: Minor;
}

export interface SubcategoryDraft {
  /** Existing subcategory id, or undefined for a new one. */
  id?: string;
  name: string;
  icon: string;
}

export const categoriesRepository = {
  /** Top-level categories of one kind (subcategories excluded). */
  listTopLevel(kind: CategoryKind, opts: { includeArchived?: boolean } = {}): Promise<Category[]> {
    const parts: SQL[] = [eq(categories.kind, kind), isNull(categories.parentId), eq(categories.deleted, false)];
    if (!opts.includeArchived) parts.push(eq(categories.archived, false));
    return db
      .select()
      .from(categories)
      .where(and(...parts))
      .orderBy(asc(categories.sortOrder), asc(categories.createdAt));
  },

  /** Every non-deleted category and subcategory (archived included) — for lookups by id. */
  listAll(): Promise<Category[]> {
    return db.select().from(categories).where(eq(categories.deleted, false));
  },

  listSubcategories(parentId: string): Promise<Category[]> {
    return db
      .select()
      .from(categories)
      .where(and(eq(categories.parentId, parentId), eq(categories.deleted, false)))
      .orderBy(asc(categories.sortOrder), asc(categories.createdAt));
  },

  async get(id: string): Promise<Category | undefined> {
    const [row] = await db.select().from(categories).where(eq(categories.id, id));
    return row;
  },

  /**
   * Sums of expense or income operations per top-level category and currency for a period.
   * Conversion to the main currency happens in the UI layer with the current rates.
   */
  async totals(kind: CategoryKind, period: Period, accountId: string | null): Promise<CategoryCurrencyTotal[]> {
    const parts: SQL[] = [eq(transactions.deleted, false), eq(transactions.type, kind)];
    if (period.from) parts.push(gte(transactions.date, period.from));
    if (period.to) parts.push(lte(transactions.date, period.to));
    if (accountId) parts.push(eq(transactions.accountId, accountId));
    const rows = await db
      .select({
        categoryId: transactions.categoryId,
        currency: transactions.currency,
        total: sql<number>`sum(${transactions.amount})`,
      })
      .from(transactions)
      .where(and(...parts))
      .groupBy(transactions.categoryId, transactions.currency);
    return rows
      .filter((r): r is typeof r & { categoryId: string } => r.categoryId != null)
      .map((r) => ({ categoryId: r.categoryId, currency: r.currency, total: Number(r.total) || 0 }));
  },

  /** Operations of one category for a period, grouped by subcategory and currency. */
  async breakdown(category: Pick<Category, 'id' | 'kind'>, period: Period, accountId: string | null): Promise<BreakdownRow[]> {
    const parts: SQL[] = [
      eq(transactions.deleted, false),
      eq(transactions.type, category.kind),
      eq(transactions.categoryId, category.id),
    ];
    if (period.from) parts.push(gte(transactions.date, period.from));
    if (period.to) parts.push(lte(transactions.date, period.to));
    if (accountId) parts.push(eq(transactions.accountId, accountId));
    const rows = await db
      .select({
        subcategoryId: transactions.subcategoryId,
        currency: transactions.currency,
        total: sql<number>`sum(${transactions.amount})`,
        count: sql<number>`count(*)`,
      })
      .from(transactions)
      .where(and(...parts))
      .groupBy(transactions.subcategoryId, transactions.currency);
    return rows.map((r) => ({ ...r, total: Number(r.total) || 0, count: Number(r.count) || 0 }));
  },

  async hasTransactions(id: string): Promise<boolean> {
    const subs = await this.listSubcategories(id);
    const ids = [id, ...subs.map((s) => s.id)];
    const [row] = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(
        and(
          eq(transactions.deleted, false),
          or(inArray(transactions.categoryId, ids), inArray(transactions.subcategoryId, ids)),
        ),
      )
      .limit(1);
    return row !== undefined;
  },

  /**
   * Creates or updates a category together with its subcategories atomically.
   * Note: expo-sqlite transactions in Drizzle are synchronous — use .run()/.all()/.get(), never await inside.
   */
  async save(
    id: string | null,
    data: Omit<NewCategory, 'id' | 'parentId'>,
    subs: SubcategoryDraft[],
  ): Promise<string> {
    return db.transaction((tx) => {
      let categoryId = id;
      if (categoryId) {
        tx.update(categories).set({ ...data, updatedAt: nowIso() }).where(eq(categories.id, categoryId)).run();
      } else {
        categoryId = newId();
        const last = tx
          .select({ max: sql<number>`coalesce(max(${categories.sortOrder}), -1)` })
          .from(categories)
          .where(and(eq(categories.kind, data.kind), isNull(categories.parentId)))
          .get();
        tx.insert(categories).values({ sortOrder: (last?.max ?? -1) + 1, ...data, id: categoryId }).run();
      }

      const existing = tx
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.parentId, categoryId), eq(categories.deleted, false)))
        .all();
      const keep = new Set(subs.map((s) => s.id).filter(Boolean));
      for (const e of existing) {
        if (!keep.has(e.id)) {
          tx.update(categories).set({ deleted: true, updatedAt: nowIso() }).where(eq(categories.id, e.id)).run();
        }
      }
      for (const [i, s] of subs.entries()) {
        const values = { name: s.name, icon: s.icon, color: data.color ?? '#4B57C8', kind: data.kind, sortOrder: i };
        if (s.id) {
          tx.update(categories).set({ ...values, updatedAt: nowIso() }).where(eq(categories.id, s.id)).run();
        } else {
          tx.insert(categories).values({ ...values, id: newId(), parentId: categoryId }).run();
        }
      }
      return categoryId;
    });
  },

  async update(id: string, data: Partial<Omit<NewCategory, 'id'>>): Promise<void> {
    await db.update(categories).set({ ...data, updatedAt: nowIso() }).where(eq(categories.id, id));
  },

  /** Deletes a category with its subcategories, or archives it if operations reference it. */
  async remove(id: string): Promise<'deleted' | 'archived'> {
    if (await this.hasTransactions(id)) {
      await this.update(id, { archived: true });
      return 'archived';
    }
    await db
      .update(categories)
      .set({ deleted: true, updatedAt: nowIso() })
      .where(or(eq(categories.id, id), eq(categories.parentId, id)));
    return 'deleted';
  },
};
