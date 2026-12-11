import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Modal, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PinPad } from '@/components';
import { fmt, t } from '@/i18n';
import { PIN_LENGTH, pinService, waitText } from '@/services/security/pinService';
import { useTheme } from '@/theme';

/** After this long in the background the app asks for the PIN again. */
const RELOCK_AFTER_MS = 60_000;

interface LockContextValue {
  enabled: boolean;
  /** Re-reads whether a PIN is set (after it was turned on/off in settings). */
  refresh: () => Promise<void>;
}

const LockContext = createContext<LockContextValue | null>(null);

function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>();

  return (
    <Modal visible animationType="none" statusBarTranslucent onRequestClose={() => {}}>
      <View
        style={{
          flex: 1,
          backgroundColor: theme.colors.background,
          alignItems: 'center',
          justifyContent: 'center',
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        }}
      >
        <PinPad
          title={t.security.enterPin}
          hint={t.security.lockHint}
          error={error}
          value={value}
          length={PIN_LENGTH}
          onChange={(v) => {
            setValue(v);
            setError(undefined);
          }}
          onComplete={(pin) => {
            void pinService.verify(pin).then(({ ok, waitMs }) => {
              if (ok) return onUnlock();
              setError(waitMs > 0 ? fmt(t.security.tooManyAttempts, { time: waitText(waitMs) }) : t.security.wrongPin);
              setValue('');
            });
          }}
        />
      </View>
    </Modal>
  );
}

/** Shows the PIN screen on start and after the app was in the background for a while. */
export function LockProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [locked, setLocked] = useState(true);
  const backgroundAt = useRef<number | null>(null);

  // Called from settings, where the user is already inside the app: never lock right away.
  const refresh = useCallback(async () => {
    setLocked(false);
    setEnabled(await pinService.isEnabled());
  }, []);

  useEffect(() => {
    void pinService.isEnabled().then(setEnabled);
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') backgroundAt.current = Date.now();
      if (state === 'active' && backgroundAt.current != null) {
        if (Date.now() - backgroundAt.current >= RELOCK_AFTER_MS) setLocked(true);
        backgroundAt.current = null;
      }
    });
    return () => sub.remove();
  }, []);

  const value = useMemo(() => ({ enabled: Boolean(enabled), refresh }), [enabled, refresh]);

  // Nothing is shown until we know whether a PIN is set, so data never flashes before the lock screen.
  if (enabled === null) return null;

  return (
    <LockContext.Provider value={value}>
      {children}
      {enabled && locked && <LockScreen onUnlock={() => setLocked(false)} />}
    </LockContext.Provider>
  );
}

export function useLock(): LockContextValue {
  const ctx = useContext(LockContext);
  if (!ctx) throw new Error('useLock must be used inside LockProvider');
  return ctx;
}
