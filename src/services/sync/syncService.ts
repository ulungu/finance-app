/**
 * Two-way sync between the phone (SQLite, always the working copy) and Supabase.
 *
 *  push: rows queued in the outbox by triggers → rpc sync_push (the cloud keeps the newer updated_at);
 *  pull: rpc sync_pull(since) → rows written locally if newer (repositories/sync.applyCloud).
 *
 * The first sync of a signed-in user on this phone "links" the local data to the account:
 * see `inspectLink` / `link`. Until then `syncNow` does nothing and reports `needsLink`.
 */
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { backupRepository } from '@/repositories/backup';
import { syncRepository, type CloudChanges, type OutboxEntry } from '@/repositories/sync';
import { requireSupabase } from '@/services/supabase/client';

import { SYNC_TABLE_NAMES, toCloud, toLocal, type CloudRow, type SyncTableName } from './tables';

/** Rows per sync_push call. */
const PUSH_BATCH = 500;
/** A pull re-reads this much before the last server time (a slow concurrent write may land "in the past"). */
const PULL_OVERLAP_MS = 60_000;

export type LinkMode =
  /** Both copies are kept: phone rows go up, cloud rows come down; same rows → the newer edit wins. */
  | 'merge'
  /** The phone takes the cloud copy (its own data is saved to a JSON file first). */
  | 'cloud'
  /** The cloud is replaced by the phone's data (cloud rows are marked deleted, then the phone uploads). */
  | 'phone';

export interface LinkInfo {
  cloudHasData: boolean;
  phoneHasData: boolean;
  /** What to do without asking, or null when both sides have data and the person must choose. */
  suggested: LinkMode | null;
}

export type SyncOutcome =
  { kind: 'done'; pushed: number; pulled: number; at: string } | { kind: 'needsLink' } | { kind: 'signedOut' };

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await requireSupabase().rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

async function signedInUserId(): Promise<string | null> {
  const { data } = await requireSupabase().auth.getSession();
  return data.session?.user.id ?? null;
}

async function pushRows(table: SyncTableName, rows: CloudRow[]): Promise<void> {
  for (let i = 0; i < rows.length; i += PUSH_BATCH) {
    await rpc('sync_push', {
      changes: { [table]: rows.slice(i, i + PUSH_BATCH) },
    });
  }
}

/** Sends queued changes. Returns the number of rows sent. */
async function pushOutbox(): Promise<number> {
  let sent = 0;
  for (;;) {
    const batch = await syncRepository.outboxBatch(PUSH_BATCH);
    if (!batch.length) return sent;

    const byTable = new Map<SyncTableName, OutboxEntry[]>();
    for (const e of batch) byTable.set(e.tbl, [...(byTable.get(e.tbl) ?? []), e]);

    const changes: Partial<Record<SyncTableName, CloudRow[]>> = {};
    for (const [table, entries] of byTable) {
      const rows = await syncRepository.loadRows(
        table,
        entries.map((e) => e.rowKey),
      );
      if (rows.length) changes[table] = rows.map((r) => toCloud(table, r));
    }
    if (Object.keys(changes).length) await rpc('sync_push', { changes });

    syncRepository.ack(batch);
    sent += batch.length;
    if (batch.length < PUSH_BATCH) return sent;
  }
}

/** Sends every row (first link). */
async function pushEverything(): Promise<number> {
  let sent = 0;
  for (const table of SYNC_TABLE_NAMES) {
    const rows = await syncRepository.allRows(table);
    await pushRows(
      table,
      rows.map((r) => toCloud(table, r)),
    );
    sent += rows.length;
  }
  return sent;
}

interface PullResult {
  serverTime: string;
  changes: CloudChanges;
  count: number;
}

async function fetchChanges(since: string | null): Promise<PullResult> {
  const data = await rpc<Record<string, unknown>>('sync_pull', { since });
  const changes: CloudChanges = {};
  let count = 0;
  for (const table of SYNC_TABLE_NAMES) {
    const rows = (data[table] as CloudRow[] | undefined) ?? [];
    changes[table] = rows.map((r) => toLocal(table, r));
    count += rows.length;
  }
  return { serverTime: String(data.server_time), changes, count };
}

async function pull(full: boolean): Promise<number> {
  const last = full ? undefined : await syncRepository.getState('lastPullAt');
  const since = last ? new Date(new Date(last).getTime() - PULL_OVERLAP_MS).toISOString() : null;
  const { serverTime, changes, count } = await fetchChanges(since);
  syncRepository.applyCloud(changes);
  await syncRepository.setState('lastPullAt', serverTime);
  syncRepository.mergeDuplicateCategories();
  return count;
}

/** Whether any of the given cloud tables has live rows. */
async function cloudHasRows(tables: string[]): Promise<boolean> {
  const client = requireSupabase();
  for (const table of tables) {
    const { count, error } = await client.from(table).select('id', { count: 'exact', head: true }).eq('deleted', false);
    if (error) throw new Error(`${table}: ${error.message}`);
    if ((count ?? 0) > 0) return true;
  }
  return false;
}

/** Live rows in the cloud tables that hold the person's own entries (categories do not count). */
const cloudHasData = () => cloudHasRows(['accounts', 'transactions', 'debts', 'budgets']);

let running: Promise<SyncOutcome> | null = null;

export const syncService = {
  /** Whether the data on this phone is already linked to the signed-in account. */
  async isLinked(): Promise<boolean> {
    const uid = await signedInUserId();
    return uid !== null && (await syncRepository.getState('linkedUserId')) === uid;
  },

  /** Looks at both sides before the first sync of this account on this phone. */
  async inspectLink(): Promise<LinkInfo> {
    const [cloud, cloudCategories, phone] = await Promise.all([
      cloudHasData(),
      cloudHasRows(['categories']),
      syncRepository.hasUserData(),
    ]);
    // Only starter categories on the phone: take the cloud copy (even if the cloud has only categories)
    // so they do not appear twice. The web version is a window onto the cloud: it always takes the cloud copy.
    let suggested: LinkMode | null;
    if (cloud && phone && Platform.OS !== 'web') suggested = null;
    else if (cloud || (cloudCategories && (!phone || Platform.OS === 'web'))) suggested = 'cloud';
    else suggested = 'merge';
    return { cloudHasData: cloud, phoneHasData: phone, suggested };
  },

  /** First sync of the signed-in account on this phone. */
  async link(mode: LinkMode): Promise<SyncOutcome> {
    const uid = await signedInUserId();
    if (!uid) return { kind: 'signedOut' };

    let pushed = 0;
    let pulled = 0;
    if (mode === 'cloud') {
      if (Platform.OS !== 'web') {
        const current = await backupRepository.loadSnapshot();
        const file = new File(Paths.document, `before-cloud-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
        file.write(JSON.stringify(current));
      }
      const { serverTime, changes, count } = await fetchChanges(null);
      syncRepository.replaceWithCloud(changes);
      await syncRepository.setState('lastPullAt', serverTime);
      syncRepository.mergeDuplicateCategories();
      pulled = count;
    } else {
      // Rows edited from here on are queued again by the triggers, so nothing is lost.
      syncRepository.clearOutbox();
      if (mode === 'phone') {
        const deletedAt = new Date(Date.now() - 1).toISOString();
        await rpc('sync_mark_all_deleted', { deleted_at: deletedAt });
        syncRepository.touchAll(new Date().toISOString());
      }
      pushed = await pushEverything();
      pulled = await pull(true);
    }

    const at = new Date().toISOString();
    await syncRepository.clearStateKey('replaceCloudPending');
    await syncRepository.setState('linkedUserId', uid);
    await syncRepository.setState('lastSyncAt', at);
    return { kind: 'done', pushed, pulled, at };
  },

  /** Push, then pull. Concurrent calls share one run. Throws on network or server errors. */
  syncNow(): Promise<SyncOutcome> {
    running ??= (async (): Promise<SyncOutcome> => {
      try {
        const uid = await signedInUserId();
        if (!uid) return { kind: 'signedOut' };
        if ((await syncRepository.getState('linkedUserId')) !== uid) return { kind: 'needsLink' };
        if (await syncRepository.getState('replaceCloudPending')) return await syncService.link('phone');
        const pushed = await pushOutbox();
        const pulled = await pull(false);
        const at = new Date().toISOString();
        await syncRepository.setState('lastSyncAt', at);
        return { kind: 'done', pushed, pulled, at };
      } finally {
        running = null;
      }
    })();
    return running;
  },

  /** Called after a restore from the backup: the cloud will be replaced by the restored data on the next sync. */
  async markRestored(): Promise<void> {
    await syncRepository.setState('replaceCloudPending', '1');
  },

  /** Forgets the link (on sign-out). Local data and queued changes stay on the phone. */
  async unlink(): Promise<void> {
    await syncRepository.clearState();
  },

  /** Web sign-out: the browser keeps no copy of the finances (the computer may be shared). */
  forgetLocalData(): void {
    syncRepository.replaceWithCloud({});
  },

  pendingCount: () => syncRepository.pendingCount(),
  lastSyncAt: () => syncRepository.getState('lastSyncAt'),
};
