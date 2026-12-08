/**
 * Local side of the Supabase sync: the outbox filled by triggers (drizzle/0002_sync.sql),
 * sync bookkeeping in `sync_state`, and writing cloud rows with "newer edit wins".
 */
import { and, count, eq, getTableColumns, inArray, sql, type SQL } from 'drizzle-orm';

import { db } from '@/db/client';
import { accounts, budgets, debts, settings, syncOutbox, syncState, transactions } from '@/db/schema';
import {
  SOFT_DELETE_TABLES,
  SYNC_TABLES,
  SYNCED_SETTINGS,
  type LocalRow,
  type SyncTableName,
} from '@/services/sync/tables';

/** Rows per INSERT: well below SQLite's bound-parameter limit even for the widest table. */
const CHUNK = 100;

function chunks<T>(rows: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

export interface OutboxEntry {
  tbl: SyncTableName;
  rowKey: string;
  version: number;
}

/** Keys in sync_state. "applying" silences the outbox triggers and is managed here only. */
export interface SyncStateMap {
  /** Supabase user the local data is linked to; absent until the first sync of that user finished. */
  linkedUserId: string;
  /** server_time returned by the last successful pull. */
  lastPullAt: string;
  /** Finish time of the last successful sync on this phone. */
  lastSyncAt: string;
  /**
   * "1" after a restore from the Google Sheets backup: the next sync replaces the cloud copy with the phone's
   * (otherwise rows missing from the backup would come back from the cloud).
   */
  replaceCloudPending: string;
}

/** WHERE clause selecting rows of `table` by their outbox keys. */
function whereKeys(table: SyncTableName, keys: string[]): SQL | undefined {
  if (table === 'settings') return inArray(settings.key, keys);
  if (table === 'rates') {
    const t = SYNC_TABLES.rates;
    return inArray(sql<string>`${t.date} || '|' || ${t.currency}`, keys);
  }
  const t = SYNC_TABLES[table];
  return inArray(t.id, keys);
}

function conflictTarget(table: SyncTableName) {
  if (table === 'settings') return settings.key;
  if (table === 'rates') return [SYNC_TABLES.rates.date, SYNC_TABLES.rates.currency];
  return SYNC_TABLES[table].id;
}

const PK_COLUMNS: Record<SyncTableName, string[]> = {
  settings: ['key'],
  rates: ['date', 'currency'],
  accounts: ['id'],
  categories: ['id'],
  debts: ['id'],
  transactions: ['id'],
  budgets: ['id'],
};

export type CloudChanges = Partial<Record<SyncTableName, LocalRow[]>>;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function applyInTx(tx: Tx, changes: CloudChanges): void {
  tx.insert(syncState).values({ key: 'applying', value: '1' }).onConflictDoNothing().run();
  for (const name of Object.keys(SYNC_TABLES) as SyncTableName[]) {
    let rows = changes[name] ?? [];
    if (name === 'settings') {
      rows = rows.filter((r) => (SYNCED_SETTINGS as readonly string[]).includes(String(r.key)));
    }
    if (!rows.length) continue;
    const table = SYNC_TABLES[name];
    const set: Record<string, SQL> = {};
    for (const [prop, col] of Object.entries(getTableColumns(table))) {
      if (!PK_COLUMNS[name].includes(col.name)) set[prop] = sql.raw(`excluded."${col.name}"`);
    }
    for (const part of chunks(rows)) {
      tx.insert(table)
        // Rows were built from the table's own columns by toLocal().
        .values(part as never)
        .onConflictDoUpdate({
          target: conflictTarget(name) as never,
          set,
          setWhere: sql.raw(`excluded."updated_at" > "${name}"."updated_at"`),
        })
        .run();
    }
  }
  tx.delete(syncState).where(eq(syncState.key, 'applying')).run();
}

export const syncRepository = {
  async getState<K extends keyof SyncStateMap>(key: K): Promise<SyncStateMap[K] | undefined> {
    const [row] = await db.select().from(syncState).where(eq(syncState.key, key));
    return row?.value;
  },

  async setState<K extends keyof SyncStateMap>(key: K, value: SyncStateMap[K]): Promise<void> {
    await db.insert(syncState).values({ key, value }).onConflictDoUpdate({ target: syncState.key, set: { value } });
  },

  async clearStateKey(key: keyof SyncStateMap): Promise<void> {
    await db.delete(syncState).where(eq(syncState.key, key));
  },

  async clearState(): Promise<void> {
    await db.delete(syncState);
  },

  async pendingCount(): Promise<number> {
    const [row] = await db.select({ n: count() }).from(syncOutbox);
    return row?.n ?? 0;
  },

  /** Oldest queued changes. */
  async outboxBatch(limit: number): Promise<OutboxEntry[]> {
    const rows = await db.select().from(syncOutbox).orderBy(syncOutbox.version).limit(limit);
    return rows.filter((r): r is OutboxEntry => r.tbl in SYNC_TABLES);
  },

  /** Current rows for the given outbox keys (rows deleted from SQLite outright are simply missing). */
  async loadRows(table: SyncTableName, keys: string[]): Promise<LocalRow[]> {
    const out: LocalRow[] = [];
    for (const part of chunks(keys, 500)) {
      out.push(...((await db.select().from(SYNC_TABLES[table]).where(whereKeys(table, part))) as LocalRow[]));
    }
    return out;
  },

  /** Every row of a table that should be in the cloud (settings: synced keys only). */
  async allRows(table: SyncTableName): Promise<LocalRow[]> {
    if (table === 'settings') {
      return db
        .select()
        .from(settings)
        .where(inArray(settings.key, [...SYNCED_SETTINGS]));
    }
    return (await db.select().from(SYNC_TABLES[table])) as LocalRow[];
  },

  /** Removes sent entries, unless the row changed again meanwhile (its version grew). */
  ack(entries: OutboxEntry[]): void {
    if (!entries.length) return;
    db.transaction((tx) => {
      for (const e of entries) {
        tx.delete(syncOutbox)
          .where(and(eq(syncOutbox.tbl, e.tbl), eq(syncOutbox.rowKey, e.rowKey), eq(syncOutbox.version, e.version)))
          .run();
      }
    });
  },

  clearOutbox(): void {
    db.delete(syncOutbox).run();
  },

  /** True when the user entered anything on this phone (starter categories and settings do not count). */
  async hasUserData(): Promise<boolean> {
    for (const t of [accounts, transactions, debts, budgets]) {
      const [row] = await db.select({ n: count() }).from(t).where(eq(t.deleted, false));
      if ((row?.n ?? 0) > 0) return true;
    }
    return false;
  },

  /**
   * Writes cloud rows into SQLite in one transaction. A row replaces the local one only if its updated_at
   * is newer, so a pull never undoes an edit that has not been pushed yet. Triggers stay silent.
   */
  applyCloud(changes: CloudChanges): void {
    db.transaction((tx) => applyInTx(tx, changes));
  },

  /** Removes all local data before taking the cloud copy (device-bound settings and sync state stay). */
  replaceWithCloud(changes: CloudChanges): void {
    db.transaction((tx) => {
      for (const name of SOFT_DELETE_TABLES) tx.delete(SYNC_TABLES[name]).run();
      tx.delete(SYNC_TABLES.rates).run();
      tx.delete(syncOutbox).run();
      applyInTx(tx, changes);
    });
  },

  /** Gives every row the same fresh updated_at, so it beats rows marked deleted in the cloud at an earlier time. */
  touchAll(at: string): void {
    db.transaction((tx) => {
      tx.insert(syncState).values({ key: 'applying', value: '1' }).onConflictDoNothing().run();
      for (const name of SOFT_DELETE_TABLES) tx.update(SYNC_TABLES[name]).set({ updatedAt: at }).run();
      tx.update(SYNC_TABLES.rates).set({ updatedAt: at }).run();
      tx.update(settings)
        .set({ updatedAt: at })
        .where(inArray(settings.key, [...SYNCED_SETTINGS]))
        .run();
      tx.delete(syncState).where(eq(syncState.key, 'applying')).run();
    });
  },
};
