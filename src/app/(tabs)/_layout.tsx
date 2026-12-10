import { Tabs, useSegments } from 'expo-router';

import { TabBar, TopBar, WebTopBar } from '@/components';
import { SwipeGestures } from '@/components/SwipeGestures';
import { CommandPalette } from '@/features/palette/CommandPalette';
import { EntryModal } from '@/features/transactions/EntryModal';
import { useIsWide } from '@/hooks/useIsWide';
import { t } from '@/i18n';
import { useTheme } from '@/theme';

/** Tabs where a sideways swipe changes the period. */
const PERIOD_TABS = new Set(['categories', 'transactions', 'budget', 'overview']);

const TABS = [
  { name: 'accounts', title: t.tabs.accounts },
  { name: 'categories', title: t.tabs.categories },
  { name: 'transactions', title: t.tabs.transactions },
  { name: 'budget', title: t.tabs.budget },
  { name: 'overview', title: t.tabs.overview },
  // Wide web only: not in the phone's bottom bar (see PHONE_HIDDEN in TabBar).
  { name: 'calendar', title: t.tabs.calendar },
  { name: 'import', title: t.tabs.import },
];

/** Wide web window: four sections; «Категории» live inside «Бюджет» there. */
const WEB_TABS = [
  { name: 'overview', title: t.tabs.overview },
  { name: 'transactions', title: t.tabs.transactions },
  { name: 'budget', title: t.tabs.budget },
  { name: 'calendar', title: t.tabs.calendar },
  { name: 'accounts', title: t.tabs.accounts },
];

/**
 * Five sections. Phone: balance header on top, floating rounded tab bar at the bottom (style Б).
 * Wide web window: one desktop header with the sections as pills, no bottom bar.
 * Phone: swipe from the left edge opens the side menu, a sideways swipe on period screens changes the period.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const wide = useIsWide();
  const segments = useSegments();
  const current = segments[segments.length - 1] ?? '';
  const tabs = (
    <Tabs
      tabBar={(props) => (wide ? null : <TabBar {...props} />)}
      screenOptions={{
        header: ({ options, route, navigation }) =>
          wide ? (
            <WebTopBar tabs={WEB_TABS} active={route.name} onTab={(name) => navigation.navigate(name)} />
          ) : (
            <TopBar right={options.headerRight?.({ tintColor: theme.colors.text, canGoBack: false })} />
          ),
        sceneStyle: { backgroundColor: theme.colors.background },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
      ))}
    </Tabs>
  );
  if (wide)
    return (
      <>
        {tabs}
        <EntryModal />
        <CommandPalette />
      </>
    );
  return <SwipeGestures periodScreen={PERIOD_TABS.has(current)}>{tabs}</SwipeGestures>;
}
