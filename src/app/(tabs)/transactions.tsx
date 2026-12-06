import { AddButton, PeriodSwitcher, Placeholder, Screen } from '@/components';
import { t } from '@/i18n';

export default function TransactionsScreen() {
  return (
    <Screen scroll={false}>
      <Screen>
        <PeriodSwitcher />
        <Placeholder title={t.tabs.transactions} note="Лента по дням, фильтры" />
      </Screen>
      <AddButton href="/transaction/new" />
    </Screen>
  );
}
