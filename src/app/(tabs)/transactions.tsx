import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { AddButton } from '@/components';
import { SelectionBar } from '@/features/transactions/SelectionBar';
import { TransactionsFeed } from '@/features/transactions/TransactionsFeed';
import { OperationsDesk } from '@/features/transactions/OperationsDesk';
import type { Selection } from '@/features/transactions/TransactionRow';
import { InterestDrafts } from '@/features/accounts/InterestDrafts';
import { RegularDrafts } from '@/features/calendar/RegularDrafts';
import { useIsWide } from '@/hooks/useIsWide';
import { useFeedFilter } from '@/state/feedFilter';
import { useTheme } from '@/theme';

/**
 * Операции: the magnifier in the period row opens search and filters; long press selects several operations.
 * On a wide web window the feed takes the whole width; new operations open from «+ Операция» in the header.
 */
export default function TransactionsScreen() {
  const theme = useTheme();
  const wide = useIsWide();
  // Shared, so «Операции» in the category sheet opens the feed already filtered.
  const [filter, setFilter] = useFeedFilter();
  const [filterOpen, setFilterOpen] = useState(false);
  const [ids, setIds] = useState<Set<string>>(() => new Set());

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
        <ScrollView contentContainerStyle={{ paddingHorizontal: 32, paddingTop: 24, paddingBottom: 48, width: '100%', maxWidth: 1240, alignSelf: 'center' }}>
          <OperationsDesk
            top={
              <>
                <RegularDrafts />
                <InterestDrafts />
              </>
            }
          />
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <TransactionsFeed filterOpen={filterOpen} setFilterOpen={setFilterOpen} selection={selection} filter={filter} onFilterChange={setFilter} header={<InterestDrafts />} />
      {selection.active ? <SelectionBar ids={ids} onDone={() => setIds(new Set())} /> : <AddButton href="/transaction/new" bottom={16} />}
    </View>
  );
}
