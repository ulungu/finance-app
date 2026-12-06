import { useLocalSearchParams } from 'expo-router';

import { Placeholder, Screen } from '@/components';

/** Create (id = "new") or edit a debt. */
export default function EditDebtScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <Placeholder title={id === 'new' ? 'Создание' : 'Редактирование'} note={`debt: ${id}`} />
    </Screen>
  );
}
