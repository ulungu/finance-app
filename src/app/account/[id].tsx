import { useLocalSearchParams } from 'expo-router';

import { WebModalFrame } from '@/components';
import { AccountForm } from '@/features/accounts/AccountForm';
import { t } from '@/i18n';

/** Create (id = "new") or edit an account. Wide web: a compact window over the page. */
export default function EditAccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <WebModalFrame title={id === 'new' ? t.accounts.form.newTitle : t.accounts.form.editTitle}>
      <AccountForm key={id} id={id} />
    </WebModalFrame>
  );
}
