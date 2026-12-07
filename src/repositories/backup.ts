import { inArray, sql } from 'drizzle-orm';

import { accounts, budgets, categories, db, debts, rates, settings, transactions } from '@/db';
import { PORTABLE_SETTINGS, type Snapshot } from '@/services/backup/format';

/** Rows per INSERT, well below SQLite's bound-parameter limit. */
const CHUNK = 200;

function chunks<T>(rows: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK) out.push(rows.slice(i, i + CHUNK));
  return out;
}

export const backupRepository = {
  /** Every row of every table, deleted ones included (the writer decides what goes out). */
  async loadSnapshot(): Promise<Snapshot> {
    const [a, c, t, d, b, r, s] = await Promise.all([
      db.select().from(accounts),
      db.select().from(categories),
      db.select().from(transactions),
      db.select().from(debts),
      db.select().from(budgets),
      db.select().from(rates),
      db.select().from(settings),
    ]);
    return { accounts: a, categories: c, transactions: t, debts: d, budgets: b, rates: r, settings: s };
  },

  /** Latest change time across the data tables, to skip backups when nothing changed. */
  async lastChange(): Promise<string | null> {
    const max = (table: typeof accounts | typeof categories | typeof transactions | typeof debts | typeof budgets) =>
      db.select({ v: sql<string | null>`max(${table.updatedAt})` }).from(table);
    const rows = await Promise.all([max(accounts), max(categories), max(transactions), max(debts), max(budgets)]);
    const values = rows.map((r) => r[0]?.v).filter((v): v is string => Boolean(v));
    return values.sort().at(-1) ?? null;
  },

  /**
   * Full replacement with the restored snapshot, in one SQLite transaction: any error rolls everything back.
   * Device-bound settings (PIN, sheet id, last backup) are kept.
   */
  replaceAll(snap: Snapshot): void {
    db.transaction((tx) => {
      tx.delete(transactions).run();
      tx.delete(budgets).run();
      tx.delete(debts).run();
      tx.delete(categories).run();
      tx.delete(accounts).run();
      tx.delete(rates).run();
      tx.delete(settings).where(inArray(settings.key, Object.keys(PORTABLE_SETTINGS))).run();

      for (const part of chunks(snap.accounts)) tx.insert(accounts).values(part).run();
      // Parents before subcategories.
      const cats = [...snap.categories].sort((x, y) => Number(Boolean(x.parentId)) - Number(Boolean(y.parentId)));
      for (const part of chunks(cats)) tx.insert(categories).values(part).run();
      for (const part of chunks(snap.debts)) tx.insert(debts).values(part).run();
      for (const part of chunks(snap.transactions)) tx.insert(transactions).values(part).run();
      for (const part of chunks(snap.budgets)) tx.insert(budgets).values(part).run();
      for (const part of chunks(snap.rates)) tx.insert(rates).values(part).run();
      for (const part of chunks(snap.settings)) tx.insert(settings).values(part).run();
    });
  },
};
