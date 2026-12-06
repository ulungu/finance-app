import { useLocalSearchParams } from 'expo-router';

import { DebtDetails } from '@/features/debts/DebtDetails';
import { DebtForm } from '@/features/debts/DebtForm';

/** id = "new" creates a debt, otherwise shows the debt with repayment and history. */
export default function DebtScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return id === 'new' ? <DebtForm /> : <DebtDetails key={id} id={id} />;
}
