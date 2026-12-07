/** Minimal Google Sheets v4 + Drive v3 client over fetch, authorised with the signed-in user's token. */
import type { Cell } from '@/services/backup/cells';
import { googleAuth } from './googleAuth';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
/** Marks our spreadsheets so a new phone can find them (Drive appProperties). */
const APP_PROPERTY = { fintrack: 'backup' };

export class GoogleApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(url: string, init: RequestInit = {}, retry = true): Promise<T> {
  const token = await googleAuth.accessToken();
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  if (res.status === 401 && retry) {
    await googleAuth.invalidate(token);
    return call<T>(url, init, false);
  }
  if (!res.ok) {
    let message = `${res.status}`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      message = body.error?.message ?? message;
    } catch {
      // keep the status code
    }
    throw new GoogleApiError(res.status, message);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export interface SheetProps {
  sheetId: number;
  title: string;
}

export interface RemoteFile {
  id: string;
  name: string;
  modifiedTime: string;
}

const q = (s: string) => encodeURIComponent(s);
const a1 = (title: string) => `'${title.replace(/'/g, "''")}'`;

export const sheetsClient = {
  async create(title: string, sheetTitles: string[]): Promise<{ id: string; sheets: SheetProps[] }> {
    const res = await call<{ spreadsheetId: string; sheets: { properties: SheetProps }[] }>(SHEETS, {
      method: 'POST',
      body: JSON.stringify({
        properties: { title, locale: 'ru_RU' },
        sheets: sheetTitles.map((t) => ({ properties: { title: t, gridProperties: { frozenRowCount: 1 } } })),
      }),
    });
    await call(`${DRIVE}/${res.spreadsheetId}`, { method: 'PATCH', body: JSON.stringify({ appProperties: APP_PROPERTY }) });
    return { id: res.spreadsheetId, sheets: res.sheets.map((s) => s.properties) };
  },

  /** Our backup spreadsheets, newest first. With drive.file only files this app created are visible. */
  async findBackups(): Promise<RemoteFile[]> {
    const query = "appProperties has { key='fintrack' and value='backup' } and trashed=false";
    const res = await call<{ files: RemoteFile[] }>(
      `${DRIVE}?q=${q(query)}&orderBy=modifiedTime desc&fields=${q('files(id,name,modifiedTime)')}`,
    );
    return res.files;
  },

  /** Sheet list, or null when the file is gone or no longer accessible. */
  async sheets(id: string): Promise<SheetProps[] | null> {
    try {
      const res = await call<{ sheets: { properties: SheetProps }[] }>(`${SHEETS}/${id}?fields=${q('sheets.properties(sheetId,title)')}`);
      return res.sheets.map((s) => s.properties);
    } catch (e) {
      if (e instanceof GoogleApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  },

  async batchUpdate(id: string, requests: object[]): Promise<{ replies: { addSheet?: { properties: SheetProps } }[] }> {
    return call(`${SHEETS}/${id}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests }) });
  },

  async clear(id: string, titles: string[]): Promise<void> {
    await call(`${SHEETS}/${id}/values:batchClear`, { method: 'POST', body: JSON.stringify({ ranges: titles.map(a1) }) });
  },

  /** Writes rows starting at `startRow` (1-based), RAW so Google does not «guess» types. */
  async write(id: string, title: string, startRow: number, rows: Cell[][]): Promise<void> {
    await call(`${SHEETS}/${id}/values:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: [{ range: `${a1(title)}!A${startRow}`, majorDimension: 'ROWS', values: rows.map((r) => r.map((c) => c ?? '')) }],
      }),
    });
  },

  /** All values of the given sheets, unformatted (numbers as numbers, dates as serial numbers). */
  async read(id: string, titles: string[]): Promise<Record<string, Cell[][]>> {
    const ranges = titles.map((t) => `ranges=${q(a1(t))}`).join('&');
    const res = await call<{ valueRanges: { range: string; values?: Cell[][] }[] }>(
      `${SHEETS}/${id}/values:batchGet?${ranges}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
    );
    const out: Record<string, Cell[][]> = {};
    res.valueRanges.forEach((vr, i) => {
      out[titles[i]!] = vr.values ?? [];
    });
    return out;
  },
};
