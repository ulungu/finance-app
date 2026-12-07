import { and, eq, isNotNull } from 'drizzle-orm';

import { budgets, db } from '@/db';
import type { Minor } from '@/domain/money';

export const budgetsRepository = {
  /** Category limits for a month (YYYY-MM), keyed by category id. Budgets are in the main currency. */
  async forMonth(month: string): Promise<Map<string, Minor>> {
    const rows = await db
      .select({ categoryId: budgets.categoryId, limit: budgets.limitAmount })
      .from(budgets)
      .where(and(eq(budgets.month, month), eq(budgets.deleted, false), isNotNull(budgets.categoryId)));
    const map = new Map<string, Minor>();
    for (const r of rows) if (r.categoryId) map.set(r.categoryId, (map.get(r.categoryId) ?? 0) + r.limit);
    return map;
  },
};
