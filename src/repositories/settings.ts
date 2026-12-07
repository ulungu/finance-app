import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { settings } from '@/db/schema';
import type { CurrencyCode } from '@/domain/currency';
import type { ThemePreference } from '@/domain/types';

/** Typed map of all known settings keys. */
export interface SettingsMap {
  mainCurrency: CurrencyCode;
  theme: ThemePreference;
  ratesUpdatedAt: string | null;
  lastBackupAt: string | null;
  /** "salt:sha256(salt + pin)", null when the PIN lock is off. */
  pin: string | null;
  /** Spreadsheet the backups go to (device-bound, not exported). */
  backupSpreadsheetId: string | null;
}

export const settingsRepository = {
  async get<K extends keyof SettingsMap>(key: K): Promise<SettingsMap[K] | undefined> {
    const [row] = await db.select().from(settings).where(eq(settings.key, key));
    return row ? (JSON.parse(row.value) as SettingsMap[K]) : undefined;
  },

  async set<K extends keyof SettingsMap>(key: K, value: SettingsMap[K]): Promise<void> {
    const json = JSON.stringify(value);
    await db
      .insert(settings)
      .values({ key, value: json })
      .onConflictDoUpdate({ target: settings.key, set: { value: json } });
  },
};
