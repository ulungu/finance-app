import { Platform } from 'react-native';

import { Screen } from '@/components';
import { OverviewView } from '@/features/overview/OverviewView';
import { OverviewDashboard } from '@/features/overview/dashboard/OverviewDashboard';
import { useIsWide } from '@/hooks/useIsWide';

/** App: the compact overview. Website (any width, phone browser too): the analytics dashboard, as on a laptop. */
export default function OverviewScreen() {
  const wide = useIsWide();
  return <Screen wideMaxWidth={wide ? 1240 : undefined}>{Platform.OS === 'web' ? <OverviewDashboard /> : <OverviewView />}</Screen>;
}
