import { useLocalSearchParams } from 'expo-router';

import { WebModalFrame } from '@/components';
import type { CategoryKind } from '@/domain/types';
import { CategoryForm } from '@/features/categories/CategoryForm';
import { t } from '@/i18n';

/** Create (id = "new", optional `kind`) or edit a category. Wide web: a compact window over the page. */
export default function EditCategoryScreen() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind?: CategoryKind }>();
  return (
    <WebModalFrame title={id === 'new' ? t.categories.form.newTitle : t.categories.form.editTitle} width={560}>
      <CategoryForm key={id} id={id} initialKind={kind === 'income' ? 'income' : 'expense'} />
    </WebModalFrame>
  );
}
