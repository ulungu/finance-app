import { useLocalSearchParams } from 'expo-router';

import { Placeholder, Screen } from '@/components';

/** Create (id = "new") or edit a category. */
export default function EditCategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <Placeholder title={id === 'new' ? 'Создание' : 'Редактирование'} note={`category: ${id}`} />
    </Screen>
  );
}
