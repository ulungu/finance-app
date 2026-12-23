import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { settings } from '@/db/schema';
import type { CurrencyCode } from '@/domain/currency';
import type { NumberFormat } from '@/domain/money';
import type { PinFailures } from '@/domain/pinLockout';
import type { AccountInterestMap, InterestHandled } from '@/domain/interest';
import type { RegularHandled, RegularPayment } from '@/domain/regular';
import type { StartScreen, ThemePreference } from '@/domain/types';

/** Bank the last loaded rates came from: АПБ, or ПРБ when the АПБ page could not be read. */
export type RatesProvider = 'apb' | 'prb';

/** Typed map of all known settings keys. */
export interface SettingsMap {
  mainCurrency: CurrencyCode;
  theme: ThemePreference;
  ratesUpdatedAt: string | null;
  ratesProvider: RatesProvider | null;
  lastBackupAt: string | null;
  /** "salt:sha256(salt + pin)", null when the PIN lock is off. */
  pin: string | null;
  /** Wrong PIN attempts in a row and the pause after them (device-bound, never synced or exported). */
  pinFailures: PinFailures;
  /** The lock next to the avatar is closed: amounts on «Счета» and incomes elsewhere show as dots (device-bound). */
  amountsHidden: boolean;
  /** Charts folded in the app's «Обзор», by chart id (device-bound). */
  overviewFolded: string[];
  /** Spreadsheet the backups go to (device-bound, not exported). */
  backupSpreadsheetId: string | null;
  /** Day of month (1–28) the "month" period and budget start on. */
  monthStartDay: number;
  /** Tab opened when the app starts. */
  startScreen: StartScreen;
  numberFormat: NumberFormat;
  /** Monthly payments shown in «Календарь» (synced). */
  regularPayments: RegularPayment[];
  /** Payment id → last month whose draft was confirmed or skipped (synced). */
  regularHandled: RegularHandled;
  /** Optional interest on savings accounts, by account id (synced). */
  accountInterest: AccountInterestMap;
  /** Account id → last interest payout date written or skipped (synced). */
  interestHandled: InterestHandled;
}

export const settingsRepository = {
  async get<K extends keyof SettingsMap>(key: K): Promise<SettingsMap[K] | undefined> {
    const [row] = await db.select().from(settings).where(eq(settings.key, key));
    return row ? (JSON.parse(row.value) as SettingsMap[K]) : undefined;
  },

  async set<K extends keyof SettingsMap>(key: K, value: SettingsMap[K]): Promise<void> {
    const json = JSON.stringify(value);
    // No upsert here: SQLite lets an upsert's ON CONFLICT override the sync triggers'
    // INSERT OR REPLACE into sync_outbox, which then fails with a UNIQUE error.
    const [row] = await db.select({ key: settings.key }).from(settings).where(eq(settings.key, key));
    if (row) await db.update(settings).set({ value: json }).where(eq(settings.key, key));
    else await db.insert(settings).values({ key, value: json });
  },
};
