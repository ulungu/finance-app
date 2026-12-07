/**
 * Cell conversions between database values and Google Sheets values (format v1, section 1.2).
 * Pure functions: shared by the writer, the reader and tests.
 */
import type { Minor } from '@/domain/money';

export type Cell = string | number | boolean | null;

/** Days between the spreadsheet epoch (1899-12-30) and 1970-01-01. */
const EPOCH_OFFSET = 25569;
const DAY_MS = 86_400_000;

export function dateToSerial(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) / DAY_MS + EPOCH_OFFSET;
}

function validIso(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Serial number, "YYYY-MM-DD" or "DD.MM.YYYY" → "YYYY-MM-DD". */
export function parseDate(v: Cell): string | null {
  if (typeof v === 'number' && Number.isFinite(v)) {
    const dt = new Date(Math.round((Math.floor(v) - EPOCH_OFFSET) * DAY_MS));
    return validIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  if (typeof v !== 'string') return null;
  const s = v.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return validIso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (m) return validIso(Number(m[3]), Number(m[2]), Number(m[1]));
  return null;
}

export function moneyToCell(minor: Minor): number {
  return minor / 100;
}

/** Number or text like "1 250,50" / "125.50" → minor units. */
export function parseMoney(v: Cell): Minor | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null;
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\s ]/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

export function parseNumber(v: Cell): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\s ]/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

export function boolToCell(b: boolean): string {
  return b ? 'да' : 'нет';
}

/** да/нет, TRUE/FALSE, 1/0; empty → null (use default). Returns undefined when unreadable. */
export function parseBool(v: Cell): boolean | null | undefined {
  if (v === null || v === '') return null;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v === 1 ? true : v === 0 ? false : undefined;
  const s = v.trim().toLowerCase();
  if (['да', 'true', '1', 'yes'].includes(s)) return true;
  if (['нет', 'false', '0', 'no'].includes(s)) return false;
  return s === '' ? null : undefined;
}

export function text(v: Cell): string {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

/** Header text normalized for lookup: case and extra spaces do not matter. */
export function normHeader(h: Cell): string {
  return text(h).toLowerCase().replace(/^ⓘ\s*/, '').replace(/\s+/g, ' ');
}

/** Small stable hash (FNV-1a, 32 bit) used to notice hand edits of the sheet. */
export function checksum(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `fnv1a:${h.toString(16).padStart(8, '0')}`;
}
