import { Pressable } from 'react-native';

import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

type Kind = 'primary' | 'danger' | 'plain' | 'soft' | 'muted';

/** Pill button, 50 high (style Б «Сохранить расход»); `small` = 38 high, for secondary places. */
export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
  small = false,
}: {
  title: string;
  onPress: () => void;
  kind?: Kind;
  disabled?: boolean;
  small?: boolean;
}) {
  const theme = useTheme();
  const bg = {
    primary: theme.colors.primary,
    danger: theme.colors.expenseSoft,
    plain: theme.colors.surface,
    soft: theme.colors.primarySoft,
    muted: theme.colors.surface2,
  }[kind];
  const fg = {
    primary: theme.colors.onPrimary,
    danger: theme.colors.expense,
    plain: theme.colors.text,
    soft: theme.colors.primaryInk,
    muted: theme.colors.text,
  }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={small ? { top: 4, bottom: 4 } : undefined}
      accessibilityRole="button"
      style={{
        backgroundColor: bg,
        opacity: disabled ? 0.5 : 1,
        borderRadius: 25,
        minHeight: small ? 38 : 50,
        paddingHorizontal: small ? 14 : theme.spacing.lg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <ThemedText style={{ color: fg, fontWeight: '600', fontSize: small ? 14 : 16 }}>{title}</ThemedText>
    </Pressable>
  );
}
