import { useSyncExternalStore } from 'react';

/** A short message at the bottom of the window, optionally with one action («Отменить», «Вернуть»). */
export interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void | Promise<void> };
  /** How long it stays, ms. */
  duration: number;
}

let current: Toast | null = null;
let counter = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showToast(text: string, action?: Toast['action'], duration = 5000): void {
  clearTimeout(timer);
  const id = ++counter;
  current = { id, text, action, duration };
  emit();
  timer = setTimeout(() => {
    if (current?.id === id) hideToast();
  }, duration);
}

export function hideToast(): void {
  clearTimeout(timer);
  current = null;
  emit();
}

export function useToast(): Toast | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => current,
  );
}
