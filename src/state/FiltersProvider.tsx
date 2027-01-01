import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { periodContaining, toIsoDate, type Period } from '@/domain/period';
import { usePrefs } from './PrefsProvider';
import { useSync } from './SyncProvider';

/**
 * Global filters from the shared header: selected account ("Все счета" = null) and period.
 * Shared by Categories, Transactions, Budget and Overview.
 */
interface FiltersValue {
  accountId: string | null;
  setAccountId: (id: string | null) => void;
  period: Period;
  setPeriod: (p: Period) => void;
}

const FiltersContext = createContext<FiltersValue | null>(null);

export function FiltersProvider({ children }: { children: ReactNode }) {
  const [accountId, setAccountId] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>(() => periodContaining('month'));
  // When the month start day changes, rebuild a "month" period around the same date.
  const { monthStartDay } = usePrefs();
  const [seenStart, setSeenStart] = useState(monthStartDay);
  if (seenStart !== monthStartDay) {
    setSeenStart(monthStartDay);
    if (period.kind === 'month' && period.from && period.to) {
      // Keep today's month if it was on screen, otherwise the month the old period started in.
      const today = toIsoDate(new Date());
      const [y, m, d] = (today >= period.from && today <= period.to ? today : period.from).split('-').map(Number) as [number, number, number];
      setPeriod(periodContaining('month', new Date(y, m - 1, d)));
    }
  }
  // Another e-mail's data on the device: the chosen account is not in it.
  const { dataVersion } = useSync();
  const [seenData, setSeenData] = useState(dataVersion);
  if (seenData !== dataVersion) {
    setSeenData(dataVersion);
    setAccountId(null);
  }
  const value = useMemo(() => ({ accountId, setAccountId, period, setPeriod }), [accountId, period]);
  return <FiltersContext.Provider value={value}>{children}</FiltersContext.Provider>;
}

export function useFilters(): FiltersValue {
  const ctx = useContext(FiltersContext);
  if (!ctx) throw new Error('useFilters must be used inside FiltersProvider');
  return ctx;
}
