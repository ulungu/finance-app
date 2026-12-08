import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { ThemedText } from './ThemedText';

/** Light panel on the sage background, radius 22 (style Б). */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.card,
          paddingVertical: 6,
          marginBottom: 10,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Group header inside a card: title on the left, amount on the right. */
export function CardHeader({ title, right, rightColor }: { title: string; right?: string; rightColor?: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        paddingHorizontal: theme.spacing.lg,
        paddingTop: 10,
        paddingBottom: 4,
      }}
    >
      <ThemedText style={{ fontSize: 14, fontWeight: '600' }}>{title}</ThemedText>
      {right != null && (
        <ThemedText style={{ fontSize: 14, fontWeight: '600', color: rightColor ?? theme.colors.text }}>{right}</ThemedText>
      )}
    </View>
  );
}
