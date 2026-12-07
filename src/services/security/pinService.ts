import * as Crypto from 'expo-crypto';

import { settingsRepository } from '@/repositories/settings';

export const PIN_LENGTH = 4;

async function hash(salt: string, pin: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}${pin}`);
}

/** The PIN itself is never stored: only a salted SHA-256 hash in the settings table. */
export const pinService = {
  async isEnabled(): Promise<boolean> {
    return Boolean(await settingsRepository.get('pin'));
  },

  async set(pin: string): Promise<void> {
    const salt = Crypto.randomUUID();
    await settingsRepository.set('pin', `${salt}:${await hash(salt, pin)}`);
  },

  async verify(pin: string): Promise<boolean> {
    const stored = await settingsRepository.get('pin');
    if (!stored) return true;
    const [salt, expected] = stored.split(':');
    return Boolean(salt && expected) && (await hash(salt!, pin)) === expected;
  },

  async disable(): Promise<void> {
    await settingsRepository.set('pin', null);
  },
};
