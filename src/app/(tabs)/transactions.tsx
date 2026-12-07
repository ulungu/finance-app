import { useNavigation } from 'expo-router';
import { useCallback, useLayoutEffect, useMemo, useState } from 'react';

import { AddButton, HeaderIconButton, Screen } from '@/components';
import { SelectionBar } from '@/features/transactions/SelectionBar';
import { TransactionsFeed } from '@/features/transactions/TransactionsFeed';
import type { Selection } from '@/features/transactions/TransactionRow';

/** Операции: the header magnifier opens search and filters; long press selects several operations. */
export default function TransactionsScreen() {
  const navigation = useNavigation();
  const [filterOpen, setFilterOpen] = useState(false);
  const [ids, setIds] = useState<Set<string>>(() => new Set());

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => <HeaderIconButton icon="magnify" onPress={() => setFilterOpen(true)} />,
    });
  }, [navigation]);

  const toggle = useCallback((id: string) => {
    setIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const selection: Selection = useMemo(() => ({ active: ids.size > 0, ids, toggle }), [ids, toggle]);

  return (
    <Screen scroll={false}>
      <Screen>
        <TransactionsFeed filterOpen={filterOpen} setFilterOpen={setFilterOpen} selection={selection} />
      </Screen>
      {selection.active ? <SelectionBar ids={ids} onDone={() => setIds(new Set())} /> : <AddButton href="/transaction/new" />}
    </Screen>
  );
}
