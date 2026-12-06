import { useLocalSearchParams } from 'expo-router';

import { Placeholder, Screen } from '@/components';

/** Create (id = "new") or edit a account. */
export default function EditAccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <Placeholder title={id === 'new' ? 'Создание' : 'Редактирование'} note={`account: ${id}`} />
    </Screen>
  );
}
