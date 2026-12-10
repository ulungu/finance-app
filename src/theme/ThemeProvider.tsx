import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';

import type { ThemePreference } from '@/domain/types';
import { darkColors, lightColors, type ColorPalette } from './colors';
import { catColor } from './palette';
import { fontSize, fontWeight, radius, spacing } from './tokens';

export interface Theme {
  dark: boolean;
  colors: ColorPalette;
  spacing: typeof spacing;
  radius: typeof radius;
  fontSize: typeof fontSize;
  fontWeight: typeof fontWeight;
  /** Display colour of a stored category/account colour (style Б palette, lighter in the dark theme). */
  cat: (color: string | null | undefined) => string;
}

interface ThemeContextValue {
  theme: Theme;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  // Saved preference is applied from the root layout once the database is ready.
  const [preference, setPreference] = useState<ThemePreference>('system');
  const dark = preference === 'system' ? system === 'dark' : preference === 'dark';

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: {
        dark,
        colors: dark ? darkColors : lightColors,
        spacing,
        radius,
        fontSize,
        fontWeight,
        cat: (c: string | null | undefined) => catColor(c, dark),
      },
      preference,
      setPreference,
    }),
    [dark, preference],
  );

  useEffect(() => {
    if (Platform.OS === 'web') applyWebInputStyle(dark ? darkColors : lightColors);
  }, [dark]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Web only: text fields are drawn by our own rounded frames, so the browser's focus outline and
 * grey selection box would look like a second border inside them. Focus is shown by the frame.
 */
function applyWebInputStyle(c: ColorPalette): void {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('app-input-style');
  if (!el) {
    el = document.createElement('style');
    el.id = 'app-input-style';
    document.head.appendChild(el);
  }
  el.textContent = [
    'input, textarea { outline: none !important; box-shadow: none !important; caret-color: ' + c.primary + '; }',
    'input:focus, textarea:focus, input:focus-visible, textarea:focus-visible { outline: none !important; }',
    '::selection { background: ' + c.primarySoft + '; color: ' + c.text + '; }',
    'input:-webkit-autofill { -webkit-text-fill-color: ' + c.text + '; transition: background-color 9999s; }',
  ].join('\n');
}

export function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useThemeContext must be used inside ThemeProvider');
  return ctx;
}

export function useTheme(): Theme {
  return useThemeContext().theme;
}
