import { useLocalSearchParams } from 'expo-router';

import { WebModalFrame } from '@/components';
import { DebtDetails } from '@/features/debts/DebtDetails';
import { DebtForm } from '@/features/debts/DebtForm';
import { t } from '@/i18n';

/** id = "new" creates a debt, otherwise shows the debt with repayment and history. Wide web: a compact window. */
export default function DebtScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <WebModalFrame title={id === 'new' ? t.debts.form.newTitle : t.debts.form.title}>
      {id === 'new' ? <DebtForm /> : <DebtDetails key={id} id={id} />}
    </WebModalFrame>
  );
}
