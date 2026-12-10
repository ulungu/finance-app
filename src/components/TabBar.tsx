import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { LineIcon, type LineIconName } from './LineIcon';
import { ThemedText } from './ThemedText';

/** Sections that exist only in the wide web window. */
const PHONE_HIDDEN = new Set(['calendar', 'import']);

export type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Floating rounded bar with five sections; the active one sits in a soft green pill (style Б «Нижнее меню»). */
export function TabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // On «Операции» the feed is a light sheet that runs under the bar, so the bar swaps its colours.
  const onSheet = state.routes[state.index]?.name === 'transactions';
  return (
    <View style={{ backgroundColor: onSheet ? theme.colors.surface : theme.colors.background, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 14 + insets.bottom }}>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          backgroundColor: onSheet ? theme.colors.background : theme.colors.surface,
          borderRadius: 24,
          padding: 6,
        }}
      >
        {state.routes.map((route, i) => {
          if (PHONE_HIDDEN.has(route.name)) return null;
          const focused = state.index === i;
          const options = descriptors[route.key]!.options;
          const color = focused ? theme.colors.primaryInk : theme.colors.textMuted;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={{
                flex: 1,
                minHeight: 54,
                borderRadius: 18,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                backgroundColor: focused ? theme.colors.primarySoft : 'transparent',
              }}
            >
              <LineIcon name={route.name as LineIconName} color={color} />
              <ThemedText numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color }}>
                {String(options.title ?? route.name)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
