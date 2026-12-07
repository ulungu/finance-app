import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopBar } from '@/components';
import { t } from '@/i18n';
import { fontFamilyFor, useTheme } from '@/theme';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

function tabIcon(name: IconName) {
  return function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <TabIconView name={name} color={typeof color === 'string' ? color : undefined} focused={focused} />;
  };
}

/** Active tab icon sits in a tinted pill, as in the prototype. */
function TabIconView({ name, color, focused }: { name: IconName; color?: string; focused: boolean }) {
  const theme = useTheme();
  // The tab bar gives the icon a box of its own size, so padding would squeeze the glyph out:
  // the pill is drawn behind the icon, overflowing that box instead.
  return (
    <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
      {focused && (
        <View
          style={{
            position: 'absolute',
            left: -17,
            right: -17,
            top: -5,
            bottom: -5,
            borderRadius: 16,
            backgroundColor: theme.colors.primarySoft,
          }}
        />
      )}
      <MaterialCommunityIcons name={name} color={focused ? theme.colors.primary : color} size={22} />
    </View>
  );
}

export default function TabsLayout() {
  const theme = useTheme();
  // Edge-to-edge: the bar must grow by the system navigation area, or the icons get squeezed out
  // and the tabs end up under the phone's back/home buttons.
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        header: ({ options }) => <TopBar right={options.headerRight?.({ tintColor: theme.colors.text, canGoBack: false })} />,
        sceneStyle: { backgroundColor: theme.colors.background },
        tabBarStyle: { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border, minHeight: 60 + insets.bottom, paddingTop: 6, paddingBottom: insets.bottom + 6 },
        tabBarActiveTintColor: theme.colors.text,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarLabelStyle: { fontFamily: fontFamilyFor('500'), fontSize: theme.fontSize.xs, marginTop: 2 },
      }}
    >
      <Tabs.Screen name="accounts" options={{ title: t.tabs.accounts, tabBarIcon: tabIcon('wallet-outline') }} />
      <Tabs.Screen name="categories" options={{ title: t.tabs.categories, tabBarIcon: tabIcon('shape-outline') }} />
      <Tabs.Screen name="transactions" options={{ title: t.tabs.transactions, tabBarIcon: tabIcon('format-list-bulleted') }} />
      <Tabs.Screen name="budget" options={{ title: t.tabs.budget, tabBarIcon: tabIcon('chart-donut') }} />
      <Tabs.Screen name="overview" options={{ title: t.tabs.overview, tabBarIcon: tabIcon('chart-bar') }} />
    </Tabs>
  );
}
