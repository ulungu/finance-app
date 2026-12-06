import { toIsoDate } from '@/domain/period';
import type { RateTable } from '@/domain/rates';
import { ratesRepository } from '@/repositories/rates';
import { useDbQuery } from './useDbQuery';

/** Latest known rates (cached in SQLite). */
export function useRates(): RateTable {
  const { data } = useDbQuery(() => ratesRepository.tableOn(toIsoDate(new Date())));
  return data ?? {};
}
