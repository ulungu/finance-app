import { Tabs } from 'expo-router';

import { TabBar, TopBar, WebTopBar } from '@/components';
import { useIsWide } from '@/hooks/useIsWide';
import { t } from '@/i18n';
import { useTheme } from '@/theme';

const TABS = [
  { name: 'accounts', title: t.tabs.accounts },
  { name: 'categories', title: t.tabs.categories },
  { name: 'transactions', title: t.tabs.transactions },
  { name: 'budget', title: t.tabs.budget },
  { name: 'overview', title: t.tabs.overview },
];

/**
 * Five sections. Phone: balance header on top, floating rounded tab bar at the bottom (style Б).
 * Wide web window: one desktop header with the sections as pills, no bottom bar.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const wide = useIsWide();
  return (
    <Tabs
      tabBar={(props) => (wide ? null : <TabBar {...props} />)}
      screenOptions={{
        header: ({ options, route, navigation }) =>
          wide ? (
            <WebTopBar tabs={TABS} active={route.name} onTab={(name) => navigation.navigate(name)} />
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
}
