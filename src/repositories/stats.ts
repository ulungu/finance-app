import { eq, sql } from 'drizzle-orm';

import { accounts, categories, db, debts, transactions } from '@/db';

/** Row counts for the «Данные» screen (deleted rows excluded). */
export async function dataStats() {
  const count = sql<number>`count(*)`;
  const [a] = await db.select({ n: count }).from(accounts).where(eq(accounts.deleted, false));
  const [c] = await db.select({ n: count }).from(categories).where(eq(categories.deleted, false));
  const [tx] = await db.select({ n: count }).from(transactions).where(eq(transactions.deleted, false));
  const [d] = await db.select({ n: count }).from(debts).where(eq(debts.deleted, false));
  return { accounts: a?.n ?? 0, categories: c?.n ?? 0, operations: tx?.n ?? 0, debts: d?.n ?? 0 };
}
