import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme';
import type { IconName } from './IconBadge';
import { ThemedText } from './ThemedText';

/** Placeholder for a screen or section without data: icon in a tinted circle, title, hint and an optional action. */
export function EmptyState({
  icon,
  title,
  text,
  action,
  onAction,
  compact = false,
}: {
  icon: string;
  title: string;
  text?: string;
  action?: string;
  onAction?: () => void;
  compact?: boolean;
}) {
  const theme = useTheme();
  const circle = compact ? 56 : 80;
  return (
    <View style={{ alignItems: 'center', paddingVertical: compact ? theme.spacing.lg : 40, paddingHorizontal: theme.spacing.xl, gap: theme.spacing.sm }}>
      <View
        style={{
          width: circle,
          height: circle,
          borderRadius: circle / 2,
          backgroundColor: theme.colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: theme.spacing.xs,
        }}
      >
        <MaterialCommunityIcons name={icon as IconName} size={compact ? 28 : 38} color={theme.colors.primary} />
      </View>
      <ThemedText style={{ fontSize: compact ? theme.fontSize.md : theme.fontSize.lg, fontWeight: '600', textAlign: 'center' }}>{title}</ThemedText>
      {text ? (
        <ThemedText variant="caption" style={{ textAlign: 'center', lineHeight: 19 }}>
          {text}
        </ThemedText>
      ) : null}
      {action && onAction ? (
        <Pressable
          onPress={onAction}
          style={{
            marginTop: theme.spacing.sm,
            height: 44,
            paddingHorizontal: 20,
            borderRadius: 22,
            backgroundColor: theme.colors.primary,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <MaterialCommunityIcons name="plus" size={18} color="#FFFFFF" />
          <ThemedText style={{ color: '#FFFFFF', fontWeight: '600' }}>{action}</ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}
