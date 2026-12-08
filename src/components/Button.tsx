import { Pressable } from 'react-native';

import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

type Kind = 'primary' | 'danger' | 'plain' | 'soft';

/** Pill button, 50 high (style Б «Сохранить расход»). */
export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
}: {
  title: string;
  onPress: () => void;
  kind?: Kind;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const bg = {
    primary: theme.colors.primary,
    danger: theme.colors.expenseSoft,
    plain: theme.colors.surface,
    soft: theme.colors.primarySoft,
  }[kind];
  const fg = {
    primary: theme.colors.onPrimary,
    danger: theme.colors.expense,
    plain: theme.colors.text,
    soft: theme.colors.primaryInk,
  }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={{
        backgroundColor: bg,
        opacity: disabled ? 0.5 : 1,
        borderRadius: 25,
        minHeight: 50,
        paddingHorizontal: theme.spacing.lg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <ThemedText style={{ color: fg, fontWeight: '600', fontSize: 16 }}>{title}</ThemedText>
    </Pressable>
  );
}
