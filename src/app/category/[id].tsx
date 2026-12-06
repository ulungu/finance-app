import { useLocalSearchParams } from 'expo-router';

import type { CategoryKind } from '@/domain/types';
import { CategoryForm } from '@/features/categories/CategoryForm';

/** Create (id = "new", optional `kind`) or edit a category. */
export default function EditCategoryScreen() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind?: CategoryKind }>();
  return <CategoryForm key={id} id={id} initialKind={kind === 'income' ? 'income' : 'expense'} />;
}
