/**
 * Which local tables are synced with Supabase and how a row is converted between
 * the phone (Drizzle objects, camelCase) and the cloud (JSON with snake_case column names,
 * see supabase/migrations). Pure functions: no database access here.
 */
import { getTableColumns } from 'drizzle-orm';

import { accounts, budgets, categories, debts, rates, settings, transactions } from '@/db/schema';

/** Order matters for readability of the cloud only (there are no foreign keys): parents first. */
export const SYNC_TABLES = {
  settings,
  rates,
  accounts,
  categories,
  debts,
  transactions,
  budgets,
} as const;

export type SyncTableName = keyof typeof SYNC_TABLES;
export const SYNC_TABLE_NAMES = Object.keys(SYNC_TABLES) as SyncTableName[];

/** Tables with a soft-delete flag (the cloud never removes rows). */
export const SOFT_DELETE_TABLES = ['accounts', 'categories', 'debts', 'transactions', 'budgets'] as const;

/** Settings that follow the user to other devices. Must match the trigger list in drizzle/0002_sync.sql. */
export const SYNCED_SETTINGS = ['mainCurrency', 'theme', 'monthStartDay', 'startScreen', 'numberFormat', 'regularPayments', 'regularHandled', 'accountInterest', 'interestHandled'] as const;
// Keep in step with the key list of the sync_settings_* triggers (drizzle/0005_interest_settings.sql).

export type CloudRow = Record<string, unknown>;
export type LocalRow = Record<string, unknown>;

/** Key of a row in the outbox: id, "date|currency" for rates, the key for settings. */
export function rowKeyOf(table: SyncTableName, row: LocalRow): string {
  if (table === 'rates') return `${String(row.date)}|${String(row.currency)}`;
  if (table === 'settings') return String(row.key);
  return String(row.id);
}

/** Cloud timestamps come as "2026-12-08T10:00:00+00:00"; locally they are compared as ISO strings with "Z". */
export function toIsoZ(value: unknown): string {
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) throw new Error(`Bad timestamp from the cloud: ${String(value)}`);
  return d.toISOString();
}

const TIMESTAMP_COLUMNS = new Set(['created_at', 'updated_at']);

/** Phone row → cloud row. */
export function toCloud(table: SyncTableName, row: LocalRow): CloudRow {
  const out: CloudRow = {};
  for (const [prop, col] of Object.entries(getTableColumns(SYNC_TABLES[table]))) {
    let v = row[prop];
    if (v === undefined) continue;
    if (table === 'settings' && col.name === 'value') v = JSON.parse(String(v));
    out[col.name] = v;
  }
  return out;
}

/** Cloud row → phone row. Unknown cloud columns (server_updated_at, future ones) are dropped. */
export function toLocal(table: SyncTableName, row: CloudRow): LocalRow {
  const out: LocalRow = {};
  for (const [prop, col] of Object.entries(getTableColumns(SYNC_TABLES[table]))) {
    if (!(col.name in row)) continue;
    let v = row[col.name];
    if (v !== null && TIMESTAMP_COLUMNS.has(col.name)) v = toIsoZ(v);
    else if (table === 'settings' && col.name === 'value') v = JSON.stringify(v);
    else if (v !== null && col.dataType === 'boolean') v = Boolean(v);
    else if (v !== null && col.dataType === 'number') v = Number(v);
    out[prop] = v;
  }
  return out;
}
