import { Screen } from '@/components';
import { BudgetView } from '@/features/budget/BudgetView';
import { useIsWide } from '@/hooks/useIsWide';

export default function BudgetScreen() {
  const wide = useIsWide();
  return (
    <Screen wideMaxWidth={wide ? 1240 : undefined}>
      <BudgetView />
    </Screen>
  );
}
