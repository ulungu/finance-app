import { useSyncExternalStore } from 'react';

/** Whether the command palette (Ctrl+K, «Найти или записать») is open. */
let open = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function openPalette(): void {
  open = true;
  emit();
}

export function closePalette(): void {
  open = false;
  emit();
}

export function usePaletteOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
    () => open,
  );
}
