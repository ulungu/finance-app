import { useSyncExternalStore } from 'react';

import type { EntryType } from '@/domain/types';

/** What the desktop «+ Операция» window starts with. */
export interface EntryRequest {
  type?: EntryType;
  categoryId?: string;
  accountId?: string;
  /** Existing operation to edit. */
  id?: string;
  /** «Повторить»: a new operation filled from this one (today's date). */
  copyId?: string;
  /** Changes on every open so the form starts fresh. */
  key: number;
}

let current: EntryRequest | null = null;
let counter = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Opens the operation window on a wide web screen. */
export function openEntry(req: Omit<EntryRequest, 'key'> = {}): void {
  current = { ...req, key: ++counter };
  emit();
}

export function closeEntry(): void {
  current = null;
  emit();
}

export function useEntryRequest(): EntryRequest | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => current,
  );
}
