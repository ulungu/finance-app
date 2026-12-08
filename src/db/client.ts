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

// On a phone the database opens at once. On the web the SQLite worker loads asynchronously,
// so the database is opened by prepareDatabase() before anything renders (see DatabaseProvider).
if (Platform.OS !== 'web') real = openNow();

/** Waits until the database can be used (web: the SQLite worker has loaded). */
export async function prepareDatabase(): Promise<void> {
  if (real) return;
  await openDatabaseAsync(DATABASE_NAME);
  real = openNow();
}

/** The app database. On the web it may only be touched after prepareDatabase() has resolved. */
export const db: Db = new Proxy({} as Db, {
  get(_target, key) {
    if (!real) throw new Error('Database is not ready yet');
    const value = (real as unknown as Record<PropertyKey, unknown>)[key];
    return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(real) : value;
  },
});
