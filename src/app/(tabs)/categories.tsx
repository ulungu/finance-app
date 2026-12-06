import { useState } from 'react';

import { AddButton, PeriodSwitcher, Placeholder, Screen, SegmentedControl } from '@/components';
import type { CategoryKind } from '@/domain/types';
import { t } from '@/i18n';

export default function CategoriesScreen() {
  const [kind, setKind] = useState<CategoryKind>('expense');
  return (
    <Screen scroll={false}>
      <Screen>
        <PeriodSwitcher />
        <SegmentedControl<CategoryKind>
          value={kind}
          onChange={setKind}
          segments={[
            { value: 'expense', label: t.categories.expense },
            { value: 'income', label: t.categories.income },
          ]}
        />
        <Placeholder title={t.tabs.categories} note="Кольцевая диаграмма и круги категорий" />
      </Screen>
      <AddButton href="/category/new" />
    </Screen>
  );
}
