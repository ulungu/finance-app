import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PinPad, ThemedText } from '@/components';
import { settingsRepository } from '@/repositories/settings';
import { fmt, t } from '@/i18n';
import { useBiometricUnlock } from '@/features/security/useBiometricUnlock';
import { PIN_LENGTH, pinService, waitText } from '@/services/security/pinService';
import { useTheme } from '@/theme';

/** After this long in the background the app asks for the PIN again. */
const RELOCK_AFTER_MS = 60_000;

/** Shown in place of a hidden amount. */
export const HIDDEN_AMOUNT = '••••';

interface LockContextValue {
  enabled: boolean;
  /** Re-reads whether a PIN is set (after it was turned on/off in settings). */
  refresh: () => Promise<void>;
  /**
   * The lock next to the avatar: closed hides every amount on «Счета» and the incomes everywhere else.
   * Remembered on this device (not synced), so the app opens the way it was left.
   */
  amountsHidden: boolean;
  hideAmounts: () => void;
  /** Opens the amounts: asks for the PIN first when one is set. */
  showAmounts: () => void;
}

const LockContext = createContext<LockContextValue | null>(null);

function LockScreen({ onUnlock, onCancel, hint = t.security.lockHint }: { onUnlock: () => void; onCancel?: () => void; hint?: string }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>();
  // The system dialog gets a title of its own when the lock opens the amounts, not the app.
  const onBiometric = useBiometricUnlock(onUnlock, { reason: onCancel ? t.security.showAmounts : undefined });

  return (
    <Modal visible animationType={onCancel ? 'fade' : 'none'} statusBarTranslucent onRequestClose={() => onCancel?.()}>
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
          hint={hint}
          error={error}
          onBiometric={onBiometric}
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
        {onCancel && (
          <Pressable onPress={onCancel} hitSlop={8} accessibilityRole="button" style={{ marginTop: theme.spacing.md, padding: theme.spacing.sm }}>
            <ThemedText style={{ fontSize: 16, fontWeight: '500', color: theme.colors.primary }}>{t.common.cancel}</ThemedText>
          </Pressable>
        )}
      </View>
    </Modal>
  );
}

/** Shows the PIN screen on start and after the app was in the background for a while. */
export function LockProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [locked, setLocked] = useState(true);
  const backgroundAt = useRef<number | null>(null);
  const [amountsHidden, setAmountsHidden] = useState(false);
  const [hiddenLoaded, setHiddenLoaded] = useState(false);
  const [askPin, setAskPin] = useState(false);

  const setHidden = useCallback((hidden: boolean) => {
    setAmountsHidden(hidden);
    void settingsRepository.set('amountsHidden', hidden);
  }, []);
  const hideAmounts = useCallback(() => setHidden(true), [setHidden]);
  const showAmounts = useCallback(() => {
    if (enabled) setAskPin(true);
    else setHidden(false);
  }, [enabled, setHidden]);

  // Called from settings, where the user is already inside the app: never lock right away.
  const refresh = useCallback(async () => {
    setLocked(false);
    setEnabled(await pinService.isEnabled());
  }, []);

  useEffect(() => {
    void settingsRepository
      .get('amountsHidden')
      .then((h) => setAmountsHidden(h ?? false))
      .finally(() => setHiddenLoaded(true));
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

  const value = useMemo(
    () => ({ enabled: Boolean(enabled), refresh, amountsHidden, hideAmounts, showAmounts }),
    [enabled, refresh, amountsHidden, hideAmounts, showAmounts],
  );

  // Nothing is shown until we know whether a PIN is set and whether the amounts lock is closed,
  // so data never flashes before the lock screen or before the dots.
  if (enabled === null || !hiddenLoaded) return null;

  return (
    <LockContext.Provider value={value}>
      {children}
      {enabled && locked && <LockScreen onUnlock={() => setLocked(false)} />}
      {askPin && !locked && (
        <LockScreen
          hint={t.security.showAmountsHint}
          onUnlock={() => {
            setAskPin(false);
            setHidden(false);
          }}
          onCancel={() => setAskPin(false)}
        />
      )}
    </LockContext.Provider>
  );
}

export function useLock(): LockContextValue {
  const ctx = useContext(LockContext);
  if (!ctx) throw new Error('useLock must be used inside LockProvider');
  return ctx;
}

/** `text`, or dots while the lock is closed. `hide` = false keeps it (e.g. an expense on another tab). */
export function useMoneyMask(): { hidden: boolean; mask: (text: string, hide?: boolean) => string } {
  const { amountsHidden } = useLock();
  return useMemo(
    () => ({ hidden: amountsHidden, mask: (text: string, hide = true) => (amountsHidden && hide ? HIDDEN_AMOUNT : text) }),
    [amountsHidden],
  );
}
