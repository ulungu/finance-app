import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Link, Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, type ColorValue } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

function tabIcon(name: IconName) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <MaterialCommunityIcons name={name} color={typeof color === 'string' ? color : undefined} size={size} />;
  };
}

export default function TabsLayout() {
  const theme = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.surface },
        headerTintColor: theme.colors.text,
        tabBarStyle: { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border },
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textMuted,
        // TODO: replace with the shared header ("Все счета" + total balance, account picker).
        headerRight: () => (
          <Link href="/settings" asChild>
            <Pressable style={{ paddingHorizontal: theme.spacing.lg }}>
              <MaterialCommunityIcons name="cog-outline" size={22} color={theme.colors.text} />
            </Pressable>
          </Link>
        ),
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
