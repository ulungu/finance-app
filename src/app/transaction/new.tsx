import { useLocalSearchParams } from 'expo-router';

import type { TransactionType } from '@/domain/types';
import { TransactionEditor } from '@/features/transactions/TransactionEditor';

/**
 * Ввод операции. Params: `type` (expense|income|transfer), `categoryId`, `accountId`,
 * or `id` to edit an existing operation.
 */
export default function NewTransactionScreen() {
  const p = useLocalSearchParams<{ type?: string; categoryId?: string; accountId?: string; id?: string }>();
  const type: TransactionType = p.type === 'income' || p.type === 'transfer' ? p.type : 'expense';
  return (
    <TransactionEditor
      key={p.id ?? 'new'}
      id={p.id}
      initialType={type}
      initialCategoryId={p.categoryId}
      initialAccountId={p.accountId}
    />
  );
}
