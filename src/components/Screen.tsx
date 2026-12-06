import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

/** Base screen container with themed background. */
export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const theme = useTheme();
  const style = { backgroundColor: theme.colors.background };
  if (!scroll) return <View style={[styles.fill, style]}>{children}</View>;
  return (
    <ScrollView style={[styles.fill, style]} contentContainerStyle={{ padding: theme.spacing.lg }}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
