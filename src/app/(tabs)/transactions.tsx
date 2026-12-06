import { AddButton, Screen } from '@/components';
import { TransactionsFeed } from '@/features/transactions/TransactionsFeed';

export default function TransactionsScreen() {
  return (
    <Screen scroll={false}>
      <Screen>
        <TransactionsFeed />
      </Screen>
      <AddButton href="/transaction/new" />
    </Screen>
  );
}
