import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

/** Base screen container with themed background. Cards sit 12px from the screen edges, as in the prototype. */
export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const theme = useTheme();
  const style = { backgroundColor: theme.colors.background };
  if (!scroll) return <View style={[styles.fill, style]}>{children}</View>;
  return (
    <ScrollView
      style={[styles.fill, style]}
      contentContainerStyle={{ paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: 100 }}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
