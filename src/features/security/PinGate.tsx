import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { PinPad } from '@/components';
import { fmt, t } from '@/i18n';
import { PIN_LENGTH, pinService, waitText } from '@/services/security/pinService';
import { PIN_GRACE_MS, useLock } from '@/state/LockProvider';
import { useTheme } from '@/theme';

/**
 * Asks for the PIN each time the screen is opened, when a PIN is set. Without a PIN the content shows as before.
 * A PIN entered in the last minute (on the lock screen or here) counts, so switching tabs back and forth does not ask again.
 */
export function PinGate({ hint, children }: { hint: string; children: ReactNode }) {
  const theme = useTheme();
  const lock = useLock();
  const [openedAt, setOpenedAt] = useState(() => Date.now());
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>();

  useFocusEffect(
    useCallback(() => {
      setOpenedAt(Date.now());
      setValue('');
      setError(undefined);
    }, []),
  );

  const open = !lock.enabled || (lock.lastUnlockAt != null && lock.lastUnlockAt >= openedAt - PIN_GRACE_MS);
  if (open) return <>{children}</>;

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 24, backgroundColor: theme.colors.background }}>
      <PinPad
        title={t.security.enterPin}
        hint={hint}
        error={error}
        value={value}
        length={PIN_LENGTH}
        onChange={(v) => {
          setValue(v);
          setError(undefined);
        }}
        onComplete={(pin) => {
          void pinService.verify(pin).then(({ ok, waitMs }) => {
            setValue('');
            if (ok) return lock.markUnlocked();
            setError(waitMs > 0 ? fmt(t.security.tooManyAttempts, { time: waitText(waitMs) }) : t.security.wrongPin);
          });
        }}
      />
    </View>
  );
}
