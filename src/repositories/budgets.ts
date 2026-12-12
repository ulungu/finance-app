import { and, eq, gte, inArray, lte, sql } from 'drizzle-orm';

import { accounts, budgets, db, transactions } from '@/db';
import { effectiveLimits, monthRange, type BudgetTarget } from '@/domain/budget';
import type { CurrencyCode } from '@/domain/currency';
import { newId, nowIso } from '@/domain/id';
import type { Minor } from '@/domain/money';

export interface SavingsInflow {
  accountId: string;
  currency: CurrencyCode;
  total: Minor;
}

export const budgetsRepository = {
  /** Plan in force for a month (YYYY-MM), keyed by `budgetKey`. Amounts are in the main currency. */
  async limitsFor(month: string): Promise<Map<string, Minor>> {
    const rows = await db
      .select({
        month: budgets.month,
        categoryId: budgets.categoryId,
        accountId: budgets.accountId,
        limitAmount: budgets.limitAmount,
        updatedAt: budgets.updatedAt,
      })
      .from(budgets)
      .where(and(eq(budgets.deleted, false), lte(budgets.month, month)));
    return effectiveLimits(rows, month);
  },

  /** Sets the plan from `month` on (0 clears it). */
  async setLimit(month: string, target: BudgetTarget, amount: Minor): Promise<void> {
    const categoryId = 'categoryId' in target ? target.categoryId : null;
    const accountId = 'accountId' in target ? target.accountId : null;
    const match = and(
      eq(budgets.month, month),
      eq(budgets.deleted, false),
      categoryId ? eq(budgets.categoryId, categoryId) : eq(budgets.accountId, accountId!),
    );
    const [existing] = await db.select({ id: budgets.id }).from(budgets).where(match);
    if (existing) {
      await db.update(budgets).set({ limitAmount: amount, updatedAt: nowIso() }).where(eq(budgets.id, existing.id));
    } else {
      await db.insert(budgets).values({ id: newId(), month, categoryId, accountId, limitAmount: amount });
    }
  },

  /** Removes the plan set exactly for `month`, so the month takes the plan of the months before again. */
  async clearLimit(month: string, target: BudgetTarget): Promise<void> {
    const categoryId = 'categoryId' in target ? target.categoryId : null;
    const accountId = 'accountId' in target ? target.accountId : null;
    await db
      .update(budgets)
      .set({ deleted: true, updatedAt: nowIso() })
      .where(
        and(
          eq(budgets.month, month),
          eq(budgets.deleted, false),
          categoryId ? eq(budgets.categoryId, categoryId) : eq(budgets.accountId, accountId!),
        ),
      );
  },

  /** Money transferred into savings accounts during the month, per account in its own currency. */
  async savingsInflow(month: string): Promise<SavingsInflow[]> {
    const { from, to } = monthRange(month);
    const savings = await db
      .select({ id: accounts.id, currency: accounts.currency })
      .from(accounts)
      .where(and(eq(accounts.deleted, false), eq(accounts.type, 'savings')));
    if (savings.length === 0) return [];
    const rows = await db
      .select({
        accountId: transactions.toAccountId,
        total: sql<number>`sum(coalesce(${transactions.toAmount}, ${transactions.amount}))`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.deleted, false),
          eq(transactions.type, 'transfer'),
          inArray(
            transactions.toAccountId,
            savings.map((s) => s.id),
          ),
          gte(transactions.date, from),
          lte(transactions.date, to),
        ),
      )
      .groupBy(transactions.toAccountId);
    const currencyOf = new Map(savings.map((s) => [s.id, s.currency]));
    return rows
      .filter((r): r is typeof r & { accountId: string } => r.accountId != null)
      .map((r) => ({ accountId: r.accountId, currency: currencyOf.get(r.accountId)!, total: Number(r.total) || 0 }));
  },
};
