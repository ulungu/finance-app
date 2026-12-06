import { useLocalSearchParams } from 'expo-router';

import { AccountForm } from '@/features/accounts/AccountForm';

/** Create (id = "new") or edit an account. */
export default function EditAccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AccountForm key={id} id={id} />;
}
