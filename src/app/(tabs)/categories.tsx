import { useNavigation } from 'expo-router';
import { useLayoutEffect, useState } from 'react';

import { HeaderIconButton, Screen } from '@/components';
import { CategoriesView } from '@/features/categories/CategoriesView';

/** Категории: the header pencil switches edit mode (a check mark ends it). */
export default function CategoriesScreen() {
  const navigation = useNavigation();
  const [editing, setEditing] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderIconButton icon={editing ? 'check' : 'pencil-outline'} active={editing} onPress={() => setEditing((v) => !v)} />
      ),
    });
  }, [navigation, editing]);

  return (
    <Screen>
      <CategoriesView editing={editing} />
    </Screen>
  );
}
