import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useIsWide } from '@/hooks/useIsWide';
import { useTheme } from '@/theme';

/**
 * Base screen container on the sage background. Content sits 14px from the screen edges (style Б);
 * in a wide web window it is centred and limited in width.
 */
export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const theme = useTheme();
  const wide = useIsWide();
  const style = { backgroundColor: theme.colors.background };
  if (!scroll) return <View style={[styles.fill, style]}>{children}</View>;
  return (
    <ScrollView
      style={[styles.fill, style]}
      contentContainerStyle={{
        paddingHorizontal: wide ? 28 : theme.spacing.md,
        paddingTop: 4,
        paddingBottom: 32,
        width: '100%',
        maxWidth: wide ? 760 : undefined,
        alignSelf: 'center',
      }}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
