/**
 * Reads a 1Money backup (.bin): an ordinary SQLite database opened in memory, never written to disk.
 * One file holds many snapshots of the same data; every table refers to its snapshot by `_b_i`,
 * so exactly one snapshot, the newest, is read.
 */
import { deserializeDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import type { RawBudget, RawDest, RawOperation, RawSnapshot } from '@/domain/import1money';

/** damaged: a database that cannot be read to the end, e.g. a file that was not downloaded completely. */
export type ReadFailure = 'not_1money' | 'empty' | 'damaged';

/** The file cannot be imported at all. */
export class Import1MoneyError extends Error {
  constructor(readonly reason: ReadFailure) {
    super(`1Money backup: ${reason}`);
  }
}

const MAGIC = 'SQLite format 3\0';

export function isSqlite(bytes: Uint8Array): boolean {
  return bytes.length > 100 && [...MAGIC].every((ch, i) => bytes[i] === ch.charCodeAt(0));
}

async function open(bytes: Uint8Array): Promise<SQLiteDatabase> {
  if (!isSqlite(bytes)) throw new Import1MoneyError('not_1money');
  const copy = bytes.slice();
  // A database in WAL mode cannot be opened from memory: mark it as an ordinary one.
  copy[18] = 1;
  copy[19] = 1;
  try {
    return await deserializeDatabaseAsync(copy);
  } catch {
    throw new Import1MoneyError('damaged');
  }
}

const TABLES = ['ba', 'de', 'tr', 'bu', 'bs', 'pa'];

export async function readBackup(bytes: Uint8Array): Promise<RawSnapshot> {
  const db = await open(bytes);
  try {
    const tables = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'");
    const names = new Set(tables.map((t) => t.name));
    if (!TABLES.every((t) => names.has(t))) throw new Import1MoneyError('not_1money');

    const snapshot = await db.getFirstAsync<{ id: number; at: string }>(
      `SELECT _id AS id, CAST(_da AS TEXT) AS at FROM ba
       WHERE EXISTS (SELECT 1 FROM de WHERE de._b_i = ba._id AND de._a_m_b IS NOT NULL)
       ORDER BY _da DESC, _id DESC LIMIT 1`,
    );
    if (!snapshot) throw new Import1MoneyError('empty');

    const dests = await db.getAllAsync<RawDest>(
      `SELECT CAST(d._id AS TEXT) AS id, d._ty AS type, CAST(d._c_i AS TEXT) AS currency, d._co AS color,
              d._na AS name, d._de AS description, d._ar AS archived,
              CAST(d._a_m_b AS TEXT) AS balance, CAST(d._a_m_l AS TEXT) AS "limit", CAST(d._a_m_g AS TEXT) AS goal,
              d._a_i_i_b AS inTotal, d._a_o AS accountOrder, CAST(d._pi AS TEXT) AS parentId,
              (SELECT min(b._or) FROM bu b WHERE b._b_i = d._b_i AND b._id = d._id) AS categoryOrder
       FROM de d WHERE d._b_i = ?`,
      snapshot.id,
    );
    const operations = await db.getAllAsync<RawOperation>(
      `SELECT CAST(_id AS TEXT) AS id, _ty AS type, CAST(_da AS TEXT) AS at, _sch AS scheduled,
              CAST(_a_i AS TEXT) AS accountId, CAST(_d_i AS TEXT) AS destId,
              CAST(_a_m AS TEXT) AS amount, CAST(_d_m AS TEXT) AS destAmount, _co AS note
       FROM tr WHERE _b_i = ? ORDER BY _da, _id`,
      snapshot.id,
    );
    const budgets = await db.getAllAsync<RawBudget>(
      `SELECT _bid AS period, CAST(_id AS TEXT) AS destId, CAST(_mo AS TEXT) AS amount
       FROM bs WHERE _b_i = ? AND _mo IS NOT NULL ORDER BY _bid`,
      snapshot.id,
    );
    const period = await db.getFirstAsync<{ type: number }>('SELECT _b_p AS type FROM pa WHERE _b_i = ?', snapshot.id);
    return {
      exportedAt: new Date(Number(snapshot.at)).toISOString(),
      dests,
      operations,
      budgets,
      budgetPeriodType: period?.type ?? null,
    };
  } catch (e) {
    throw e instanceof Import1MoneyError ? e : new Import1MoneyError('damaged');
  } finally {
    await db.closeAsync().catch(() => undefined);
  }
}
