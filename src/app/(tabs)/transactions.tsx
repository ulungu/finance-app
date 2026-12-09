import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { AddButton } from '@/components';
import { EMPTY_FILTER, type FeedFilter } from '@/domain/feed';
import { CategoriesPanel } from '@/features/categories/CategoriesPanel';
import { SelectionBar } from '@/features/transactions/SelectionBar';
import { TransactionEditor } from '@/features/transactions/TransactionEditor';
import { TransactionsFeed } from '@/features/transactions/TransactionsFeed';
import type { Selection } from '@/features/transactions/TransactionRow';
import { useIsWide } from '@/hooks/useIsWide';
import { useTheme } from '@/theme';

/**
 * Операции: the magnifier in the period row opens search and filters; long press selects several operations.
 * On a wide web window the entry form stays open on the right (style Б «Веб: операции и ввод»),
 * and from 1200px the expense categories panel is on the left.
 */
export default function TransactionsScreen() {
  const theme = useTheme();
  const wide = useIsWide();
  const { width } = useWindowDimensions();
  const withPanel = wide && width >= 1200;
  const [filter, setFilter] = useState<FeedFilter>(EMPTY_FILTER);
  const panelCategory = filter.categoryIds.length === 1 ? filter.categoryIds[0]! : null;
  const [filterOpen, setFilterOpen] = useState(false);
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  const [formKey, setFormKey] = useState(0);

  const toggle = useCallback((id: string) => {
    setIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const selection: Selection = useMemo(() => ({ active: ids.size > 0, ids, toggle }), [ids, toggle]);

  if (wide) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 28, paddingBottom: 28 }}>
          <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start', width: '100%', maxWidth: 1600, alignSelf: 'center' }}>
            {withPanel && (
              <View style={{ width: 300 }}>
                <CategoriesPanel
                  selectedId={panelCategory}
                  onSelect={(id) => setFilter({ ...filter, categoryIds: id ? [id] : [] })}
                />
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <TransactionsFeed
                filterOpen={filterOpen}
                setFilterOpen={setFilterOpen}
                selection={selection}
                wide
                filter={filter}
                onFilterChange={setFilter}
              />
            </View>
            <View style={{ width: 370 }}>
              <TransactionEditor key={formKey} inline onSaved={() => setFormKey((k) => k + 1)} />
            </View>
          </View>
        </ScrollView>
        {selection.active && <SelectionBar ids={ids} onDone={() => setIds(new Set())} />}
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <TransactionsFeed filterOpen={filterOpen} setFilterOpen={setFilterOpen} selection={selection} />
      {selection.active ? <SelectionBar ids={ids} onDone={() => setIds(new Set())} /> : <AddButton href="/transaction/new" bottom={16} />}
    </View>
  );
}
