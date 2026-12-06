import { Pressable } from 'react-native';

import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

type Kind = 'primary' | 'danger' | 'plain';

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
  const bg = { primary: theme.colors.primary, danger: theme.colors.expenseSoft, plain: theme.colors.surface }[kind];
  const fg = { primary: '#FFFFFF', danger: theme.colors.expense, plain: theme.colors.text }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={{
        backgroundColor: bg,
        opacity: disabled ? 0.5 : 1,
        borderRadius: theme.radius.md,
        paddingVertical: theme.spacing.md,
        alignItems: 'center',
      }}
    >
      <ThemedText style={{ color: fg, fontWeight: theme.fontWeight.medium }}>{title}</ThemedText>
    </Pressable>
  );
}
