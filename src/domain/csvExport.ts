/**
 * CSV for Russian Excel: UTF-8 with BOM, ";" between fields, "," as the decimal separator,
 * dates as dd.mm.yyyy. Pure: the caller resolves names.
 */
import type { Minor } from './money';

export interface ExportRow {
  date: string;
  type: string;
  category: string;
  subcategory: string;
  account: string;
  /** Signed: expenses negative, income positive. */
  amount: Minor;
  currency: string;
  note: string;
}

const BOM = '﻿';

function cell(v: string): string {
  return /[";\r\n]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/**
 * Text typed by the person (note, names). Excel runs a cell that starts with = + - @ as a formula, so a
 * note like «=HYPERLINK(...)» could act when the file is opened: such text gets a leading apostrophe.
 */
export function safeText(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

/** 123456 → "1234,56", −5000 → "-50" (no digit grouping: Excel must read it as a number). */
export function excelNumber(minor: Minor): string {
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  const int = Math.floor(abs / 100);
  const frac = abs % 100;
  return sign + String(int) + (frac ? ',' + String(frac).padStart(2, '0') : '');
}

export function excelDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

export function buildCsv(headers: readonly string[], rows: ExportRow[]): string {
  const lines = [headers.map(cell).join(';')];
  for (const r of rows) {
    lines.push(
      [excelDate(r.date), r.type, safeText(r.category), safeText(r.subcategory), safeText(r.account), excelNumber(r.amount), r.currency, safeText(r.note)]
        .map(cell)
        .join(';'),
    );
  }
  return BOM + lines.join('\r\n') + '\r\n';
}
