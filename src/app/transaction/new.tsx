import { useLocalSearchParams } from 'expo-router';

import { Placeholder, Screen } from '@/components';
import { t } from '@/i18n';

/** Ввод операции. Params: `type` (expense|income|transfer), `categoryId`, `id` (edit). */
export default function NewTransactionScreen() {
  const { type, categoryId } = useLocalSearchParams<{ type?: string; categoryId?: string; id?: string }>();
  return (
    <Screen>
      <Placeholder
        title={t.transaction.new}
        note={`Калькулятор, ${t.transaction.fromAccount} → ${t.transaction.toCategory}. type=${type ?? 'expense'} category=${categoryId ?? '—'}`}
      />
    </Screen>
  );
}
