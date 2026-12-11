import * as Crypto from 'expo-crypto';

import { NO_FAILURES, registerFailure, waitLeft } from '@/domain/pinLockout';
import { settingsRepository } from '@/repositories/settings';

export const PIN_LENGTH = 4;

async function hash(salt: string, pin: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}${pin}`);
}

/** Result of a PIN check. `waitMs` > 0: too many wrong attempts, the PIN was not checked or a pause has just started. */
export interface PinCheck {
  ok: boolean;
  waitMs: number;
}

/**
 * The PIN itself is never stored: only a salted SHA-256 hash in the settings table.
 * After 5 wrong attempts in a row every next one waits (30 s, 1 min, 2 min, … up to 30 min), and the
 * count survives closing the app, so the 10 000 codes cannot simply be tried one by one.
 */
export const pinService = {
  async isEnabled(): Promise<boolean> {
    return Boolean(await settingsRepository.get('pin'));
  },

  async set(pin: string): Promise<void> {
    const salt = Crypto.randomUUID();
    await settingsRepository.set('pin', `${salt}:${await hash(salt, pin)}`);
    await settingsRepository.set('pinFailures', NO_FAILURES);
  },

  async verify(pin: string): Promise<PinCheck> {
    const stored = await settingsRepository.get('pin');
    if (!stored) return { ok: true, waitMs: 0 };
    const failures = (await settingsRepository.get('pinFailures')) ?? NO_FAILURES;
    const now = Date.now();
    const wait = waitLeft(failures, now);
    if (wait > 0) return { ok: false, waitMs: wait };

    const [salt, expected] = stored.split(':');
    const ok = Boolean(salt && expected) && (await hash(salt!, pin)) === expected;
    if (ok) {
      if (failures.count > 0) await settingsRepository.set('pinFailures', NO_FAILURES);
      return { ok: true, waitMs: 0 };
    }
    const next = registerFailure(failures, now);
    await settingsRepository.set('pinFailures', next);
    return { ok: false, waitMs: waitLeft(next, now) };
  },

  async disable(): Promise<void> {
    await settingsRepository.set('pin', null);
    await settingsRepository.set('pinFailures', NO_FAILURES);
  },
};

/** «30 сек», «2 мин» for the «too many attempts» message. */
export function waitText(ms: number): string {
  const sec = Math.ceil(ms / 1000);
  return sec < 60 ? `${sec} сек` : `${Math.ceil(sec / 60)} мин`;
}
