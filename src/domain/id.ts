import { randomUUID } from 'expo-crypto';

/**
 * Row ids are UUIDs (not autoincrement) so that rows created on the phone
 * stay unique when backed up to / restored from Google Sheets.
 */
export function newId(): string {
  return randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}
