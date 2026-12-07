import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

/** Row with a leading avatar, name/subtitle and a trailing element (prototype `.row`). */
export function ListRow({
  left,
  title,
  subtitle,
  right,
  onPress,
  onLongPress,
  highlighted = false,
}: {
  left?: ReactNode;
  title: string;
  subtitle?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Selected row (multi-select in the feed). */
  highlighted?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{ color: theme.colors.border }}
      style={{
        backgroundColor: highlighted ? theme.colors.primarySoft : undefined,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: 9,
        minHeight: 56,
      }}
    >
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <ThemedText numberOfLines={1} style={{ fontWeight: '500' }}>
          {title}
        </ThemedText>
        {typeof subtitle === 'string' ? (
          <ThemedText variant="caption" numberOfLines={1} style={{ marginTop: 1 }}>
            {subtitle}
          </ThemedText>
        ) : (
          subtitle
        )}
      </View>
      {right}
    </Pressable>
  );
}
