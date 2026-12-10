import { useCallback } from 'react';

import { settingsRepository } from '@/repositories/settings';
import { useThemeContext } from '@/theme';

/** Switches between the light and the dark theme and saves the choice (the same setting as in «Настройки»). */
export function useThemeToggle(): { dark: boolean; toggle: () => void } {
  const { theme, setPreference } = useThemeContext();
  const toggle = useCallback(() => {
    const next = theme.dark ? 'light' : 'dark';
    setPreference(next);
    void settingsRepository.set('theme', next);
  }, [theme.dark, setPreference]);
  return { dark: theme.dark, toggle };
}
