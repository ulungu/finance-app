import { PeriodSwitcher, Placeholder, Screen } from '@/components';
import { t } from '@/i18n';

export default function BudgetScreen() {
  return (
    <Screen>
      <PeriodSwitcher />
      <Placeholder title={t.tabs.budget} note="План и факт по категориям (версия 2)" />
    </Screen>
  );
}
