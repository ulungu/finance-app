import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';

import { WebModalFrame } from '@/components';
import type { EntryType } from '@/domain/types';
import { TransactionEditor } from '@/features/transactions/TransactionEditor';
import { useIsWide } from '@/hooks/useIsWide';
import { t } from '@/i18n';

/**
 * Ввод операции. Params: `type` (expense|income|transfer), `categoryId`, `accountId`,
 * or `id` to edit an existing operation. Wide web: the compact window, as «+ Операция».
 */
export default function NewTransactionScreen() {
  const p = useLocalSearchParams<{ type?: string; categoryId?: string; accountId?: string; id?: string }>();
  const wide = useIsWide();
  // Opened by a direct link there is no history to go back to: fall back to the operations list.
  const close = () => (router.canGoBack() ? router.back() : router.replace('/transactions'));
  const type: EntryType = p.type === 'income' || p.type === 'transfer' ? p.type : 'expense';
  const editor = (
    <TransactionEditor
      key={p.id ?? 'new'}
      id={p.id}
      initialType={type}
      initialCategoryId={p.categoryId}
      initialAccountId={p.accountId}
      inline={wide}
      onSaved={close}
      onClose={wide ? close : undefined}
    />
  );
  if (!wide) return editor;
  return (
    <WebModalFrame title={p.id ? t.transaction.edit : t.transaction.new} width={440}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18 }}>{editor}</ScrollView>
    </WebModalFrame>
  );
}
