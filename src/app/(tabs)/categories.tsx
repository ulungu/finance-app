import { Redirect } from 'expo-router';
import { useState } from 'react';

import { Screen } from '@/components';
import { CategoriesView } from '@/features/categories/CategoriesView';
import { useIsWide } from '@/hooks/useIsWide';

/** Категории: the pencil in the period row switches edit mode (a check mark ends it). On a wide web window they live in «Бюджет». */
export default function CategoriesScreen() {
  const wide = useIsWide();
  const [editing, setEditing] = useState(false);
  if (wide) return <Redirect href="/budget" />;
  return (
    <Screen>
      <CategoriesView editing={editing} onToggleEdit={() => setEditing((v) => !v)} />
    </Screen>
  );
}
