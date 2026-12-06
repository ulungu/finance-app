import { BASE_CURRENCY, type CurrencyCode } from '@/domain/currency';
import { settingsRepository } from '@/repositories/settings';
import { useDbQuery } from './useDbQuery';

export function useMainCurrency(): CurrencyCode {
  const { data } = useDbQuery(() => settingsRepository.get('mainCurrency'));
  return data ?? BASE_CURRENCY;
}
