import { View } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

/** Temporary content for screens that are not implemented yet. */
export function Placeholder({ title, note }: { title: string; note?: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radius.lg,
        padding: theme.spacing.xl,
        gap: theme.spacing.sm,
      }}
    >
      <ThemedText variant="title">{title}</ThemedText>
      <ThemedText variant="caption">{note ?? t.common.soon}</ThemedText>
    </View>
  );
}
