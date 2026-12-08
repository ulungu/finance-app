/**
 * Backup to / restore from the Google Sheet (format v1). Orchestrates: database snapshot ↔ sheet values ↔ Google API.
 */
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';

import journal from '../../../drizzle/meta/_journal.json';
import type { CurrencyCode } from '@/domain/currency';
import { newId } from '@/domain/id';
import type { RateTable } from '@/domain/rates';
import { backupRepository } from '@/repositories/backup';
import { ratesRepository } from '@/repositories/rates';
import { syncService } from '@/services/sync/syncService';
import { settingsRepository } from '@/repositories/settings';
import { sheetsClient, type SheetProps } from '@/services/google/sheetsClient';
import { normHeader, parseNumber, type Cell } from './cells';
import { SHEETS, type Column, type SheetKey, type Snapshot } from './format';
import { readWorkbook, type ReadResult } from './reader';
import { snapshotToWorkbook, type SheetData, type Workbook } from './writer';

const TITLE = 'Финансы — резервная копия';
const ROWS_PER_REQUEST = 4000;
const DAY_MS = 86_400_000;
const SHEET_ORDER: SheetKey[] = ['info', 'accounts', 'categories', 'transactions', 'debts', 'budgets', 'rates', 'settings'];
const GREY = { red: 0.55, green: 0.55, blue: 0.6 };

/** Thrown when the new copy would have far fewer operations than the one in the sheet. */
export class ShrinkError extends Error {
  constructor(
    readonly before: number,
    readonly after: number,
  ) {
    super(`Operations would drop from ${before} to ${after}`);
  }
}

function schemaVersion(): string {
  const entries = (journal as { entries: { idx: number }[] }).entries;
  return String(entries.at(-1)?.idx ?? 0).padStart(4, '0');
}

async function latestRates(): Promise<RateTable> {
  const latest = await ratesRepository.latest();
  const table: RateTable = { PRB: 1 };
  for (const [c, r] of Object.entries(latest)) if (r) table[c as CurrencyCode] = r.rateToPrb;
  return table;
}

/** Number format, bold header and grey service columns for one data sheet. */
function formatRequests(sheetId: number, data: SheetData, rowCount: number): object[] {
  const requests: object[] = [
    {
      updateSheetProperties: {
        properties: { sheetId, gridProperties: { rowCount: Math.max(rowCount, 2), columnCount: Math.max(data.values[0]?.length ?? 1, 2), frozenRowCount: 1 } },
        fields: 'gridProperties(rowCount,columnCount,frozenRowCount)',
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
        cell: { userEnteredFormat: { textFormat: { bold: true } } },
        fields: 'userEnteredFormat.textFormat.bold',
      },
    },
  ];
  (data.columns ?? []).forEach((col: Column<never>, i) => {
    const range = { sheetId, startRowIndex: 1, startColumnIndex: i, endColumnIndex: i + 1 };
    const pattern = { date: 'dd.mm.yyyy', money: '#,##0.00', rate: '0.000000' }[col.format ?? 'none' as never] as string | undefined;
    if (pattern) {
      requests.push({
        repeatCell: {
          range,
          cell: { userEnteredFormat: { numberFormat: { type: col.format === 'date' ? 'DATE' : 'NUMBER', pattern } } },
          fields: 'userEnteredFormat.numberFormat',
        },
      });
    }
    if (col.service || col.info) {
      requests.push({
        repeatCell: {
          range: { ...range, startRowIndex: 0 },
          cell: { userEnteredFormat: { textFormat: { foregroundColor: GREY, italic: Boolean(col.info) } } },
          fields: 'userEnteredFormat.textFormat(foregroundColor,italic)',
        },
      });
    }
  });
  return requests;
}

/** Makes sure our spreadsheet exists and has all eight sheets; returns its id and sheet ids by title. */
async function ensureSpreadsheet(): Promise<{ id: string; sheets: Map<string, number> }> {
  const titles = SHEET_ORDER.map((k) => SHEETS[k]);
  let id = await settingsRepository.get('backupSpreadsheetId');
  let props: SheetProps[] | null = id ? await sheetsClient.sheets(id) : null;
  if (!props) {
    const found = (await sheetsClient.findBackups())[0];
    if (found) {
      id = found.id;
      props = await sheetsClient.sheets(found.id);
    }
  }
  if (!id || !props) {
    const created = await sheetsClient.create(TITLE, titles);
    id = created.id;
    props = created.sheets;
  }
  const map = new Map(props.map((p) => [p.title, p.sheetId]));
  const missing = titles.filter((t) => !map.has(t));
  if (missing.length) {
    const res = await sheetsClient.batchUpdate(
      id,
      missing.map((title) => ({ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } })),
    );
    res.replies.forEach((r) => r.addSheet && map.set(r.addSheet.properties.title, r.addSheet.properties.sheetId));
  }
  await settingsRepository.set('backupSpreadsheetId', id);
  return { id, sheets: map };
}

async function infoValue(id: string, label: string): Promise<Cell> {
  const { [SHEETS.info]: rows = [] } = await sheetsClient.read(id, [SHEETS.info]);
  return rows.find((r) => normHeader(r[0] ?? '') === normHeader(label))?.[1] ?? null;
}

export interface BackupResult {
  operations: number;
  at: string;
}

export const backupService = {
  /** Writes a full snapshot to the sheet. `force` skips the «much smaller than before» check. */
  async backupNow({ force = false }: { force?: boolean } = {}): Promise<BackupResult> {
    const snapshot = await backupRepository.loadSnapshot();
    const main = (await settingsRepository.get('mainCurrency')) ?? 'PRB';
    const at = new Date().toISOString();
    const wb: Workbook = snapshotToWorkbook(snapshot, {
      appVersion: Constants.expoConfig?.version ?? '1.0.0',
      schemaVersion: schemaVersion(),
      exportedAt: at,
      mainCurrency: main,
      rates: await latestRates(),
    });
    const operations = wb.transactions.values.length - 1;

    const { id, sheets } = await ensureSpreadsheet();

    if (!force) {
      const before = parseNumber(await infoValue(id, `Строк: ${SHEETS.transactions}`));
      if (before !== null && before >= 20 && operations < before / 2) throw new ShrinkError(before, operations);
    }

    // Mark the copy as «being written» so an interrupted upload is visible on restore.
    await sheetsClient.clear(id, [SHEETS.info]);
    await sheetsClient.write(id, SHEETS.info, 1, [['Параметр', 'Значение'], ['Формат', 'fintrack-backup'], ['Состояние', 'записывается…']]);

    const dataKeys = SHEET_ORDER.filter((k) => k !== 'info');
    await sheetsClient.batchUpdate(
      id,
      dataKeys.flatMap((k) => formatRequests(sheets.get(SHEETS[k])!, wb[k], wb[k].values.length)),
    );
    await sheetsClient.clear(id, dataKeys.map((k) => SHEETS[k]));
    for (const k of dataKeys) {
      const rows = wb[k].values;
      for (let i = 0; i < rows.length; i += ROWS_PER_REQUEST) {
        await sheetsClient.write(id, SHEETS[k], i + 1, rows.slice(i, i + ROWS_PER_REQUEST));
      }
    }
    await sheetsClient.clear(id, [SHEETS.info]);
    await sheetsClient.write(id, SHEETS.info, 1, wb.info.values);
    await sheetsClient.batchUpdate(id, [
      {
        updateSheetProperties: {
          properties: { sheetId: sheets.get(SHEETS.info)!, gridProperties: { frozenRowCount: 1 } },
          fields: 'gridProperties.frozenRowCount',
        },
      },
    ]);

    await settingsRepository.set('lastBackupAt', at);
    return { operations, at };
  },

  /** Daily automatic copy: only when signed in, more than a day passed and something changed. */
  async backupIfDue(): Promise<void> {
    const last = await settingsRepository.get('lastBackupAt');
    if (last && Date.now() - Date.parse(last) < DAY_MS) return;
    const changed = await backupRepository.lastChange();
    if (last && (!changed || changed <= last)) return;
    try {
      await this.backupNow();
    } catch {
      // Silent: the next start will try again; «Сделать копию сейчас» shows errors.
    }
  },

  /** The spreadsheet to restore from on this account, if any. */
  async findRemote(): Promise<{ id: string; modifiedTime: string } | null> {
    const saved = await settingsRepository.get('backupSpreadsheetId');
    const files = await sheetsClient.findBackups();
    const file = files.find((f) => f.id === saved) ?? files[0];
    return file ? { id: file.id, modifiedTime: file.modifiedTime } : null;
  },

  /** Reads and validates the copy; nothing is changed on the phone yet. */
  async readRemote(id: string): Promise<ReadResult> {
    const present = new Set(((await sheetsClient.sheets(id)) ?? []).map((s) => s.title));
    const titles = SHEET_ORDER.map((k) => SHEETS[k]).filter((t) => present.has(t));
    if (!titles.length) return { ok: false, fatal: 'Таблица не найдена или к ней нет доступа.' };
    return readWorkbook(await sheetsClient.read(id, titles), { newId });
  },

  /** Replaces all data on the phone. The current data is first saved to a file on the phone. */
  async restore(id: string, snapshot: Snapshot): Promise<void> {
    const current = await backupRepository.loadSnapshot();
    const file = new File(Paths.document, `before-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    file.write(JSON.stringify(current));
    backupRepository.replaceAll(snapshot);
    await syncService.markRestored();
    await settingsRepository.set('backupSpreadsheetId', id);
    await settingsRepository.set('lastBackupAt', new Date().toISOString());
  },
};
