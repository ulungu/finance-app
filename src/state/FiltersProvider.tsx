import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { periodContaining, type Period } from '@/domain/period';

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
  const value = useMemo(() => ({ accountId, setAccountId, period, setPeriod }), [accountId, period]);
  return <FiltersContext.Provider value={value}>{children}</FiltersContext.Provider>;
}

export function useFilters(): FiltersValue {
  const ctx = useContext(FiltersContext);
  if (!ctx) throw new Error('useFilters must be used inside FiltersProvider');
  return ctx;
}
