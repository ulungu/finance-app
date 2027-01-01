/**
 * Import of a 1Money backup for the UI, in three steps:
 *   read(bytes)            → what is in the file (for the summary and the list of problems);
 *   loadExisting()         → what the app has, for planImport(data, existing, options) after every choice;
 *   save(data, options)    → writes it. Nothing is written before this.
 */
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { KNOWN_CURRENCIES, parseSnapshot, type ImportData } from '@/domain/import1money';
import { planImport, type ExistingData, type ImportOptions, type ImportPlan } from '@/domain/import1moneyPlan';
import { backupRepository } from '@/repositories/backup';
import { import1moneyRepository } from '@/repositories/import1money';
import { settingsRepository } from '@/repositories/settings';
import { readBackup } from './reader';

export { Import1MoneyError } from './reader';
export { pickFile, type PickedFile } from './pickFile';

/** The data as it was before the import, in case the person changes their mind. */
async function saveCopy(): Promise<void> {
  const json = JSON.stringify(await backupRepository.loadSnapshot());
  const name = `before-import-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  if (Platform.OS !== 'web') {
    new File(Paths.document, name).write(json);
    return;
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const import1moneyService = {
  /** Throws Import1MoneyError when the file is not a 1Money backup or holds no data. */
  async read(bytes: Uint8Array): Promise<ImportData> {
    return parseSnapshot(await readBackup(bytes));
  },

  /** Starting options: history is added to what the app has, known currency codes are filled in. */
  async defaultOptions(): Promise<ImportOptions> {
    return {
      mode: 'merge',
      currencies: { ...KNOWN_CURRENCIES },
      mainCurrency: (await settingsRepository.get('mainCurrency')) ?? 'PRB',
    };
  },

  /** What the app has now: the screen compares the file with it after every choice (planImport). */
  loadExisting: (): Promise<ExistingData> => import1moneyRepository.loadExisting(),

  /** The plan is made again from the current data: a sync may have changed it since the preview. */
  async save(data: ImportData, options: ImportOptions): Promise<ImportPlan> {
    const plan = planImport(data, await import1moneyRepository.loadExisting(), options);
    await saveCopy();
    import1moneyRepository.apply(plan);
    return plan;
  },
};
