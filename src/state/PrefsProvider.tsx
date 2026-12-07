import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';

import { NUMBER_FORMATS, setNumberFormat, type NumberFormat } from '@/domain/money';
import { setMonthStartDay } from '@/domain/period';
import { START_SCREENS, type StartScreen } from '@/domain/types';
import { useDbQuery } from '@/hooks/useDbQuery';
import { settingsRepository } from '@/repositories/settings';

/** Display preferences that change how dates and numbers work across the app. */
export interface Prefs {
  monthStartDay: number;
  startScreen: StartScreen;
  numberFormat: NumberFormat;
}

const DEFAULTS: Prefs = { monthStartDay: 1, startScreen: 'transactions', numberFormat: 'space_comma' };

interface PrefsValue extends Prefs {
  setPref: <K extends keyof Prefs>(key: K, value: Prefs[K]) => void;
}

const PrefsContext = createContext<PrefsValue | null>(null);

async function loadPrefs(): Promise<Prefs> {
  const [day, screen, format] = await Promise.all([
    settingsRepository.get('monthStartDay'),
    settingsRepository.get('startScreen'),
    settingsRepository.get('numberFormat'),
  ]);
  return {
    monthStartDay: typeof day === 'number' && day >= 1 && day <= 28 ? Math.round(day) : DEFAULTS.monthStartDay,
    startScreen: START_SCREENS.includes(screen as StartScreen) ? (screen as StartScreen) : DEFAULTS.startScreen,
    numberFormat: NUMBER_FORMATS.includes(format as NumberFormat) ? (format as NumberFormat) : DEFAULTS.numberFormat,
  };
}

function apply(p: Prefs) {
  setMonthStartDay(p.monthStartDay);
  setNumberFormat(p.numberFormat);
}

/**
 * Loads the preferences before the screens render (the period and start tab depend on them),
 * and reloads them after any database change, e.g. a restore from backup.
 */
export function PrefsProvider({ children }: { children: ReactNode }) {
  const { data } = useDbQuery(async () => {
    const p = await loadPrefs();
    apply(p);
    return p;
  });

  const setPref = useCallback(<K extends keyof Prefs>(key: K, value: Prefs[K]) => {
    if (!data) return;
    // Apply at once so the screens re-rendered by the save already use the new value.
    apply({ ...data, [key]: value });
    void settingsRepository.set(key, value as never);
  }, [data]);

  const value = useMemo(() => (data ? { ...data, setPref } : null), [data, setPref]);
  if (!value) return null;
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): PrefsValue {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error('usePrefs must be used inside PrefsProvider');
  return ctx;
}
