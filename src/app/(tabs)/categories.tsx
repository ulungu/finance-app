import { useState } from 'react';

import { Screen } from '@/components';
import { CategoriesView } from '@/features/categories/CategoriesView';

/** Категории: the pencil in the period row switches edit mode (a check mark ends it). */
export default function CategoriesScreen() {
  const [editing, setEditing] = useState(false);
  return (
    <Screen>
      <CategoriesView editing={editing} onToggleEdit={() => setEditing((v) => !v)} />
    </Screen>
  );
}
