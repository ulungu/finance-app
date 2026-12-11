import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseAsync, openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import * as schema from './schema';

export const DATABASE_NAME = 'finance.db';

function make(sqlite: SQLiteDatabase) {
  return drizzle(sqlite, { schema });
}
export type Db = ReturnType<typeof make>;

let real: Db | null = null;

function openNow(): Db {
  const sqlite = openDatabaseSync(DATABASE_NAME, { enableChangeListener: true });
  if (Platform.OS !== 'web') sqlite.execSync('PRAGMA journal_mode = WAL;');
  return make(sqlite);
}

/**
 * Web: the browser lets only one tab hold the database file (OPFS access handle).
 * True when opening failed because another tab of the site still has it open.
 */
export function isDatabaseBusy(e: unknown): boolean {
  const text = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /Access Handle|NoModificationAllowed|createSyncAccessHandle/i.test(text);
}

// On a phone the database opens at once. On the web the SQLite worker loads asynchronously,
// so the database is opened by prepareDatabase() before anything renders (see DatabaseProvider).
if (Platform.OS !== 'web') real = openNow();

/** Waits until the database can be used (web: the SQLite worker has loaded). */
export async function prepareDatabase(): Promise<void> {
  if (real) return;
  // Wait for the worker with a throwaway in-memory database: opening finance.db twice would
  // take a second OPFS access handle on the same file, which the browser refuses.
  const probe = await openDatabaseAsync(':memory:');
  await probe.closeAsync();
  real = openNow();
}

/** The app database. On the web it may only be touched after prepareDatabase() has resolved. */
export const db: Db = new Proxy({} as Db, {
  get(_target, key) {
    if (!real) {
      // Dev tools (fast refresh) inspect module exports before the database is open.
      if (typeof key === 'symbol' || key.startsWith('$$') || key.startsWith('__')) return undefined;
      throw new Error('Database is not ready yet');
    }
    const value = (real as unknown as Record<PropertyKey, unknown>)[key];
    return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(real) : value;
  },
});
