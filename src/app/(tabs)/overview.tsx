import { PeriodSwitcher, Placeholder, Screen } from '@/components';
import { t } from '@/i18n';

export default function OverviewScreen() {
  return (
    <Screen>
      <PeriodSwitcher />
      <Placeholder title={t.tabs.overview} note="Баланс, диаграмма по дням, топ категорий" />
    </Screen>
  );
}
