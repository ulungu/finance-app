import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { ThemedText } from './ThemedText';

/** White panel, radius 20 (prototype `.card`). */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.lg,
          paddingVertical: 6,
          marginBottom: theme.spacing.md,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Group header inside a card: title on the left, amount on the right (prototype `.gh`). */
export function CardHeader({ title, right, rightColor }: { title: string; right?: string; rightColor?: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.md,
        paddingBottom: 6,
      }}
    >
      <ThemedText style={{ fontWeight: '600' }}>{title}</ThemedText>
      {right != null && <ThemedText style={{ fontWeight: '600', color: rightColor ?? theme.colors.income }}>{right}</ThemedText>}
    </View>
  );
}
