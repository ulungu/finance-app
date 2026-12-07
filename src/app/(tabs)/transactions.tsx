import { useNavigation } from 'expo-router';
import { useLayoutEffect, useState } from 'react';

import { AddButton, HeaderIconButton, Screen } from '@/components';
import { TransactionsFeed } from '@/features/transactions/TransactionsFeed';

/** Операции: the header magnifier opens search and filters. */
export default function TransactionsScreen() {
  const navigation = useNavigation();
  const [filterOpen, setFilterOpen] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => <HeaderIconButton icon="magnify" onPress={() => setFilterOpen(true)} />,
    });
  }, [navigation]);

  return (
    <Screen scroll={false}>
      <Screen>
        <TransactionsFeed filterOpen={filterOpen} setFilterOpen={setFilterOpen} />
      </Screen>
      <AddButton href="/transaction/new" />
    </Screen>
  );
}
