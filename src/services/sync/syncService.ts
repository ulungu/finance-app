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

import { decideLink } from '@/domain/accountSwitch';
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
  /** The data on this device was entered under another account. */
  foreign: boolean;
  /** What to do without asking, or null when the person must choose (see domain/accountSwitch). */
  suggested: LinkMode | null;
}

/** Sign-out or a change of account would lose changes that are not in the cloud. */
export class UnsentChangesError extends Error {
  constructor(public readonly count: number) {
    super(`${count} unsent changes`);
  }
}

export type SyncOutcome =
  /** `switched`: the device held another account's data before. */
  | { kind: 'done'; pushed: number; pulled: number; at: string; switched?: boolean }
  | { kind: 'needsLink'; info: LinkInfo }
  | { kind: 'signedOut' };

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

/** The session changed to another account in the middle of a sync: nothing more may go up or come down. */
class AccountChangedError extends Error {}

async function assertUser(uid: string): Promise<void> {
  if ((await signedInUserId()) !== uid) throw new AccountChangedError('The account has changed');
}

/** Sends queued changes of the account `uid`. Returns the number of rows sent. */
async function pushOutbox(uid: string): Promise<number> {
  let sent = 0;
  for (;;) {
    await assertUser(uid);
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
async function pushEverything(uid: string): Promise<number> {
  let sent = 0;
  for (const table of SYNC_TABLE_NAMES) {
    const rows = await syncRepository.allRows(table);
    await assertUser(uid);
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

async function pull(uid: string, full: boolean): Promise<number> {
  const last = full ? undefined : await syncRepository.getState('lastPullAt');
  const since = last ? new Date(new Date(last).getTime() - PULL_OVERLAP_MS).toISOString() : null;
  const { serverTime, changes, count } = await fetchChanges(since);
  await assertUser(uid);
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

/** The account whose data is on this device, if known. */
async function dataOwner(): Promise<string | undefined> {
  return (await syncRepository.getState('linkedUserId')) ?? (await syncRepository.getState('ownerUserId'));
}

/** Looks at both sides before the first sync of this account on this device. */
async function inspectLink(uid: string): Promise<LinkInfo> {
  const ownerId = await dataOwner();
  const [cloud, cloudCategories, phone, unsent] = await Promise.all([
    cloudHasData(),
    cloudHasRows(['categories']),
    syncRepository.hasUserData(),
    syncRepository.pendingOwnCount(),
  ]);
  const owner = !ownerId ? 'unknown' : ownerId === uid ? 'same' : 'other';
  const suggested = decideLink({
    web: Platform.OS === 'web',
    owner,
    unsent: unsent > 0,
    cloudHasData: cloud,
    cloudHasCategories: cloudCategories,
    deviceHasData: phone,
  });
  return { cloudHasData: cloud, phoneHasData: phone, foreign: owner === 'other', suggested };
}

/**
 * Another account signed in over a linked one («Сменить почту»), and everything of the old one is in its cloud:
 * its data can be replaced without asking.
 */
async function isCleanSwitch(uid: string): Promise<boolean> {
  const linked = await syncRepository.getState('linkedUserId');
  if (!linked || linked === uid || (await syncRepository.getState('replaceCloudPending'))) return false;
  return (await syncRepository.pendingOwnCount()) === 0;
}

/** First sync of the account on this device. `clean`: see isCleanSwitch; null = a change was made meanwhile. */
async function linkAs(uid: string, mode: LinkMode, clean = false): Promise<SyncOutcome | null> {
  const owner = await dataOwner();
  let pushed = 0;
  let pulled = 0;
  if (mode === 'cloud') {
    const { serverTime, changes, count } = await fetchChanges(null);
    await assertUser(uid);
    if (clean && !(await isCleanSwitch(uid))) return null;
    if (!clean && Platform.OS !== 'web') {
      const current = await backupRepository.loadSnapshot();
      const file = new File(Paths.document, `before-cloud-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      file.write(JSON.stringify(current));
    }
    syncRepository.replaceWithCloud(changes, { keepTheme: Platform.OS !== 'web' });
    await syncRepository.setState('lastPullAt', serverTime);
    // A new account with an empty cloud starts with the starter categories.
    await syncRepository.seedIfEmpty();
    syncRepository.mergeDuplicateCategories();
    pulled = count;
  } else {
    // Everything goes up, so the queue is done with, but only after it has gone: an empty queue means «all sent»,
    // and another account's sent data may be replaced without asking. Rows edited meanwhile stay queued.
    const queued = await syncRepository.outboxBatch(Number.MAX_SAFE_INTEGER);
    if (mode === 'phone') {
      const deletedAt = new Date(Date.now() - 1).toISOString();
      await rpc('sync_mark_all_deleted', { deleted_at: deletedAt });
      syncRepository.touchAll(new Date().toISOString());
    }
    pushed = await pushEverything(uid);
    syncRepository.ack(queued);
    pulled = await pull(uid, true);
  }

  const at = new Date().toISOString();
  await syncRepository.clearStateKey('replaceCloudPending');
  await syncRepository.setState('linkedUserId', uid);
  await syncRepository.clearStateKey('ownerUserId');
  await syncRepository.setState('lastSyncAt', at);
  return { kind: 'done', pushed, pulled, at, switched: Boolean(owner) && owner !== uid };
}

/** Syncs; on the first sync of an account links by itself where nobody's data can suffer, otherwise asks. */
async function syncOnce(): Promise<SyncOutcome> {
  const uid = await signedInUserId();
  if (!uid) return { kind: 'signedOut' };
  if ((await syncRepository.getState('linkedUserId')) !== uid) {
    const switched = (await isCleanSwitch(uid)) ? await linkAs(uid, 'cloud', true) : null;
    if (switched) return switched;
    const info = await inspectLink(uid);
    return (info.suggested && (await linkAs(uid, info.suggested))) || { kind: 'needsLink', info };
  }
  if (await syncRepository.getState('replaceCloudPending')) {
    const replaced = await linkAs(uid, 'phone');
    if (replaced) return replaced;
  }
  const pushed = await pushOutbox(uid);
  const pulled = await pull(uid, false);
  const at = new Date().toISOString();
  await syncRepository.setState('lastSyncAt', at);
  return { kind: 'done', pushed, pulled, at };
}

let running: Promise<SyncOutcome> | null = null;

function start(action: () => Promise<SyncOutcome>): Promise<SyncOutcome> {
  const mine = (async () => {
    try {
      return await action();
    } catch (e) {
      // Another account signed in while this sync ran: start over for it.
      if (e instanceof AccountChangedError) return await syncOnce();
      throw e;
    } finally {
      running = null;
    }
  })();
  return (running = mine);
}

export const syncService = {
  /** Whether the data on this phone is already linked to the signed-in account. */
  async isLinked(): Promise<boolean> {
    const uid = await signedInUserId();
    return uid !== null && (await syncRepository.getState('linkedUserId')) === uid;
  },

  /** First sync of the signed-in account with the person's choice. */
  async link(mode: LinkMode): Promise<SyncOutcome> {
    await running?.catch(() => undefined);
    return start(async () => {
      const uid = await signedInUserId();
      if (!uid) return { kind: 'signedOut' };
      return (await linkAs(uid, mode)) ?? syncOnce();
    });
  },

  /** Makes sure everything on this device is in the cloud; throws UnsentChangesError when it is not. */
  async flush(): Promise<void> {
    if (!(await syncService.isLinked())) {
      if (await syncRepository.hasUserData()) throw new UnsentChangesError(await syncRepository.pendingOwnCount());
      return;
    }
    // A pull may queue changes of its own (merged categories), so one pass is not always enough.
    for (let i = 0; i < 4; i++) {
      const left = await syncRepository.pendingOwnCount();
      if (left === 0 && !(await syncRepository.getState('replaceCloudPending'))) return;
      const ok = await syncService.syncNow().then(() => true, () => false);
      if (!ok || i === 3) throw new UnsentChangesError(left);
    }
  },

  /** Push, then pull. Concurrent calls share one run. Throws on network or server errors. */
  syncNow: (): Promise<SyncOutcome> => running ?? start(syncOnce),

  /** Called after a restore from the backup: the cloud will be replaced by the restored data on the next sync. */
  async markRestored(): Promise<void> {
    await syncRepository.setState('replaceCloudPending', '1');
  },

  /** Sign-out with «Оставить»: data and queued changes stay, with a note whose they are. */
  async unlink(): Promise<void> {
    // A restored copy that has not replaced the cloud yet: the next sign-in must ask, not merge.
    const restored = await syncRepository.getState('replaceCloudPending');
    const owner = restored ? undefined : await dataOwner();
    await syncRepository.clearState();
    if (owner) await syncRepository.setState('ownerUserId', owner);
  },

  /** Sign-out with «Стереть» (always on the web, the computer may be shared): as after the installation. */
  async eraseLocalData(): Promise<void> {
    const web = Platform.OS === 'web';
    syncRepository.replaceWithCloud({}, { keepTheme: !web });
    await syncRepository.clearState();
    // Web: the page reloads and seeds on start.
    if (!web) await syncRepository.seedIfEmpty();
  },

  pendingCount: () => syncRepository.pendingCount(),
  lastSyncAt: () => syncRepository.getState('lastSyncAt'),
};
