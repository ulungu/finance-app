import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { settingsRepository } from '@/repositories/settings';
import { backupService } from '@/services/backup/backupService';
import { googleAuth, type GoogleUser } from '@/services/google/googleAuth';

interface GoogleContextValue {
  /** False in Expo Go: sign-in works only in the app's own build. */
  available: boolean;
  user: GoogleUser | null;
  lastBackupAt: string | null;
  busy: boolean;
  signIn: () => Promise<GoogleUser | null>;
  signOut: () => Promise<void>;
  /** Runs an action that touches the sheet, keeps `busy` and `lastBackupAt` up to date. */
  run: <T>(action: () => Promise<T>) => Promise<T>;
}

const GoogleContext = createContext<GoogleContextValue | null>(null);

/** Google account state; on start restores the session silently and makes the daily copy if due. */
export function GoogleProvider({ children }: { children: ReactNode }) {
  const available = googleAuth.isAvailable();
  const [user, setUser] = useState<GoogleUser | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reloadLast = useCallback(async () => {
    setLastBackupAt((await settingsRepository.get('lastBackupAt')) ?? null);
  }, []);

  useEffect(() => {
    void (async () => {
      await reloadLast();
      if (!available) return;
      const u = await googleAuth.restore();
      setUser(u);
      if (u) {
        await backupService.backupIfDue();
        await reloadLast();
      }
    })();
  }, [available, reloadLast]);

  const signIn = useCallback(async () => {
    const u = await googleAuth.signIn();
    if (u) setUser(u);
    return u;
  }, []);

  const signOut = useCallback(async () => {
    await googleAuth.signOut();
    setUser(null);
  }, []);

  const run = useCallback(
    async <T,>(action: () => Promise<T>) => {
      setBusy(true);
      try {
        return await action();
      } finally {
        setBusy(false);
        await reloadLast();
      }
    },
    [reloadLast],
  );

  const value = useMemo(
    () => ({ available, user, lastBackupAt, busy, signIn, signOut, run }),
    [available, user, lastBackupAt, busy, signIn, signOut, run],
  );
  return <GoogleContext.Provider value={value}>{children}</GoogleContext.Provider>;
}

export function useGoogle(): GoogleContextValue {
  const ctx = useContext(GoogleContext);
  if (!ctx) throw new Error('useGoogle must be used inside GoogleProvider');
  return ctx;
}
