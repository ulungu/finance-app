import { Screen } from '@/components';
import { OverviewView } from '@/features/overview/OverviewView';
import { OverviewDashboard } from '@/features/overview/dashboard/OverviewDashboard';
import { useIsWide } from '@/hooks/useIsWide';

/** Phone: the compact overview. Wide web window: the analytics dashboard. */
export default function OverviewScreen() {
  const wide = useIsWide();
  return <Screen wideMaxWidth={wide ? 1240 : undefined}>{wide ? <OverviewDashboard /> : <OverviewView />}</Screen>;
}
