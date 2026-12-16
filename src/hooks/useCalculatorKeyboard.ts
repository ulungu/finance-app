import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import type { CalcKey } from '@/domain/calculator';

/** Physical key → calculator key. Both "," and "." are the decimal separator. */
export function calcKeyFor(key: string): CalcKey | null {
  if (/^[0-9]$/.test(key)) return key as CalcKey;
  switch (key) {
    case ',':
    case '.':
      return ',';
    case '+':
      return '+';
    case '-':
    case '−':
      return '−';
    case '*':
    case '×':
      return '×';
    case '/':
    case '÷':
      return '÷';
    case '%':
      return '%';
    case 'Backspace':
      return '⌫';
    default:
      return null;
  }
}

/** True when the keystroke is meant for a real text field (note, rate, search), not for the calculator. */
function typingInField(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
}

/**
 * Web: lets the physical keyboard drive an on-screen calculator keypad while it is shown.
 * Digits, , . + - * / % Backspace go to `onKey`; Enter calls `onEnter`, Esc calls `onEscape`.
 * Keys typed into a text input (e.g. the note field) are left alone. No-op on the phone.
 */
export function useCalculatorKeyboard(handlers: {
  onKey: (k: CalcKey) => void;
  onEnter?: () => void;
  onEscape?: () => void;
  /** A letter or a space typed outside a text field (the entry window filters categories with it). */
  onLetter?: (ch: string) => void;
  /** Backspace outside a text field; return true when it was used (then the amount is left alone). */
  onBackspace?: () => boolean;
  disabled?: boolean;
}): void {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });
  const disabled = Boolean(handlers.disabled);

  useEffect(() => {
    if (Platform.OS !== 'web' || disabled || typeof window === 'undefined') return;
    const listener = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const h = ref.current;
      if (e.key === 'Escape') {
        if (!h.onEscape) return;
        e.preventDefault();
        h.onEscape();
        return;
      }
      if (typingInField(e.target)) return;
      if (e.key === 'Enter') {
        if (!h.onEnter) return;
        e.preventDefault();
        h.onEnter();
        return;
      }
      if (h.onLetter && e.key.length === 1 && /[\p{L} ]/u.test(e.key)) {
        e.preventDefault();
        h.onLetter(e.key);
        return;
      }
      if (e.key === 'Backspace' && h.onBackspace?.()) {
        e.preventDefault();
        return;
      }
      const k = calcKeyFor(e.key);
      if (!k) return;
      e.preventDefault();
      h.onKey(k);
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [disabled]);
}
