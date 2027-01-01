/**
 * Supabase account and sync state for the UI (small status in the side menu and on the avatar, sign-in screen).
 *
 * Sync is automatic, there is no button: every change is first saved on the device and queued (sync_outbox),
 * and the queue goes out on start, when the app comes back to the screen, right after a local change,
 * when the network returns (web: the `online` event; phone: a short retry while something waits),
 * and every few minutes while open.
 *
 * First sign-in of an account: where the data on the device may belong to someone else, `linkChoice` is set and the UI
 * must ask the person and call `link('merge' | 'cloud' | 'phone')` or `cancelLink()`. Otherwise linking happens by itself
 * (rules: domain/accountSwitch). Changing the account: `prepareSwitch()`, then sign in with the new one.
 */
import { addDatabaseChangeListener } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { EMPTY_FILTER } from '@/domain/feed';
import { cloudAuth, type CloudUser } from '@/services/supabase/auth';
import { syncService, type LinkInfo, type LinkMode, type SyncOutcome } from '@/services/sync/syncService';
import { setFeedFilter } from '@/state/feedFilter';
import { useGoogle } from '@/state/GoogleProvider';

/** Short pause after a change, so a burst of edits goes out in one request. */
const AFTER_CHANGE_MS = 800;
const PERIODIC_MS = 5 * 60_000;
/** While changes wait (no network) or the last sync failed, retry this often. */
const RETRY_MS = 15_000;

/** What a sign-out does with the data on this device. */
export type SignOutMode = 'keep' | 'erase';

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'error';

interface SyncContextValue {
  /** False when the Supabase keys are not in .env.local: sync is hidden, the app works on the phone only. */
  configured: boolean;
  /** False until the saved session has been read (web: also until a Google return has been finished). */
  authReady: boolean;
  user: CloudUser | null;
  status: SyncStatus;
  /** Last error text (server), cleared by the next successful sync. Network trouble shows as `offline` instead. */
  error: string | null;
  /** No connection: queued changes wait and go out by themselves when the network is back. */
  offline: boolean;
  lastSyncAt: string | null;
  /** Changes made on the phone and not yet in the cloud. */
  pending: number;
  /** Changes each time the data on this device is replaced by another account's or erased. */
  dataVersion: number;
  /** Set when the first sync needs the person's choice. */
  linkChoice: LinkInfo | null;
  signInWithGoogle: () => Promise<CloudUser | null>;
  signInWithEmail: (email: string, password: string) => Promise<CloudUser>;
  /** Null result: confirm the address from the letter, then sign in. */
  signUpWithEmail: (email: string, password: string) => Promise<CloudUser | null>;
  /** `erase` sends the last changes first and throws UnsentChangesError, erasing nothing, if that fails. */
  signOut: (mode: SignOutMode) => Promise<void>;
  /** Before another account signs in: sends the last changes, throws UnsentChangesError if that fails. */
  prepareSwitch: () => Promise<void>;
  syncNow: () => Promise<void>;
  link: (mode: LinkMode) => Promise<void>;
  /** Instead of a choice: signs the new account out again, the data on the device stays as it is. */
  cancelLink: () => Promise<void>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** fetch failures look like this on Android (RN), Chrome, Firefox and Safari. */
const NETWORK_ERROR = /network request failed|failed to fetch|networkerror|load failed|network error|timed? ?out|aborted/i;

function browserOffline(): boolean {
  return Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const configured = cloudAuth.isConfigured();
  const [user, setUser] = useState<CloudUser | null>(null);
  const [authReady, setAuthReady] = useState(!configured);
  const [status, setStatus] = useState<SyncStatus>(configured ? 'idle' : 'off');
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(browserOffline);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const [linkChoice, setLinkChoice] = useState<LinkInfo | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const { disconnect: disconnectGoogle } = useGoogle();
  const userRef = useRef<CloudUser | null>(null);

  const refreshCounters = useCallback(async () => {
    setPending(await syncService.pendingCount());
    setLastSyncAt((await syncService.lastSyncAt()) ?? null);
  }, []);

  /** The data on the device is another account's now: the sheet copy and the filters belonged to the old one. */
  const ownerChanged = useCallback(async () => {
    setFeedFilter(EMPTY_FILTER);
    setDataVersion((v) => v + 1);
    await disconnectGoogle();
  }, [disconnectGoogle]);

  const run = useCallback(
    async (action: () => Promise<SyncOutcome>) => {
      if (!configured || !userRef.current) return;
      setStatus('syncing');
      try {
        let outcome = await action();
        // The run was shared with one that began before this account signed in.
        if (outcome.kind === 'done' && !(await syncService.isLinked())) outcome = await syncService.syncNow();
        if (outcome.kind === 'needsLink') setLinkChoice(outcome.info);
        if (outcome.kind === 'done') {
          setLinkChoice(null);
          setError(null);
          if (outcome.switched) await ownerChanged();
        }
        setOffline(false);
        setStatus('idle');
      } catch (e) {
        const text = message(e);
        if (browserOffline() || NETWORK_ERROR.test(text)) {
          setOffline(true);
          setError(null);
          setStatus('idle');
        } else {
          setError(text);
          setStatus('error');
        }
      }
      await refreshCounters();
    },
    [configured, refreshCounters, ownerChanged],
  );

  const syncNow = useCallback(() => run(() => syncService.syncNow()), [run]);
  const link = useCallback((mode: LinkMode) => run(() => syncService.link(mode)), [run]);

  // Session: restore on start, follow sign-in / sign-out.
  useEffect(() => {
    if (!configured) return;
    void cloudAuth.currentUser().then((u) => {
      void refreshCounters();
      userRef.current = u;
      setUser(u);
      setAuthReady(true);
      if (u) void syncNow();
    });
    return cloudAuth.onChange((u) => {
      const changed = u?.id !== userRef.current?.id;
      userRef.current = u;
      setUser(u);
      if (changed && u) void syncNow();
    });
  }, [configured, refreshCounters, syncNow]);

  // Triggers: back to the screen, local changes (outbox writes), periodic.
  useEffect(() => {
    if (!configured) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') void syncNow();
    });
    const dbSub = addDatabaseChangeListener((e) => {
      if (e.tableName !== 'sync_outbox') return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        void refreshCounters();
        void syncNow();
      }, AFTER_CHANGE_MS);
    });
    const interval = setInterval(() => void syncNow(), PERIODIC_MS);
    // Web: the browser says when the connection comes back or drops.
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    const onOnline = () => {
      setOffline(false);
      void syncNow();
    };
    const onOffline = () => setOffline(true);
    if (web) {
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
    }
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      appState.remove();
      dbSub.remove();
      if (web) {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      }
    };
  }, [configured, refreshCounters, syncNow]);

  // Offline: as soon as the network is back, the queued changes go out (within RETRY_MS).
  const waiting = Boolean(user) && (status === 'error' || offline || pending > 0);
  useEffect(() => {
    if (!waiting) return;
    const retry = setInterval(() => void syncNow(), RETRY_MS);
    return () => clearInterval(retry);
  }, [waiting, syncNow]);

  const signOut = useCallback(async (mode: SignOutMode) => {
    if (mode === 'erase') await syncService.flush();
    await cloudAuth.signOut();
    if (mode === 'erase') {
      await syncService.eraseLocalData();
      await ownerChanged();
      // Start clean: the page reloads to the sign-in screen with starter categories seeded again.
      if (Platform.OS === 'web') return window.location.assign('/');
    } else await syncService.unlink();
    setLinkChoice(null);
    setError(null);
    await refreshCounters();
  }, [refreshCounters, ownerChanged]);

  const cancelLink = useCallback(async () => {
    await cloudAuth.signOut();
    setLinkChoice(null);
    setError(null);
  }, []);

  const value = useMemo<SyncContextValue>(
    () => ({
      configured,
      authReady,
      user,
      status,
      error,
      offline,
      lastSyncAt,
      pending,
      dataVersion,
      linkChoice,
      signInWithGoogle: cloudAuth.signInWithGoogle,
      signInWithEmail: cloudAuth.signInWithEmail,
      signUpWithEmail: cloudAuth.signUpWithEmail,
      signOut,
      prepareSwitch: syncService.flush,
      syncNow,
      link,
      cancelLink,
    }),
    [configured, authReady, user, status, error, offline, lastSyncAt, pending, dataVersion, linkChoice, signOut, syncNow, link, cancelLink],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used inside SyncProvider');
  return ctx;
}
