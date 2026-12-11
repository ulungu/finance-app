import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { t } from '@/i18n';
import { biometricService } from '@/services/security/biometricService';

/**
 * For a PIN screen: when the phone has a fingerprint enrolled, asks for it right away each time `active`
 * turns true and returns the handler for the fingerprint key on the pad (undefined = no fingerprint, only the PIN).
 */
export function useBiometricUnlock(
  onUnlock: () => void,
  { active = true, reason = t.security.biometricPrompt }: { active?: boolean; reason?: string } = {},
): (() => void) | undefined {
  const [available, setAvailable] = useState(false);
  const busy = useRef(false);
  const alive = useRef(true);
  const unlockRef = useRef(onUnlock);
  unlockRef.current = onUnlock;

  const ask = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    void biometricService.authenticate(reason, t.security.biometricUsePin).then((ok) => {
      busy.current = false;
      if (ok && alive.current) unlockRef.current();
    });
  }, [reason]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sub: { remove: () => void } | undefined;
    void biometricService.isAvailable().then((ok) => {
      if (!ok || cancelled) return;
      setAvailable(true);
      // The dialog can only open over a visible app: right after a return from the background wait for it.
      const start = () => {
        timer = setTimeout(ask, 250);
      };
      if (AppState.currentState === 'active') start();
      else
        sub = AppState.addEventListener('change', (s) => {
          if (s !== 'active') return;
          sub?.remove();
          sub = undefined;
          start();
        });
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      sub?.remove();
    };
  }, [active, ask]);

  return available ? ask : undefined;
}
