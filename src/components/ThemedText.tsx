import { Text, type TextProps } from 'react-native';

import { useTheme } from '@/theme';

type Variant = 'body' | 'title' | 'caption';

export function ThemedText({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  const theme = useTheme();
  const base = {
    body: { fontSize: theme.fontSize.md, color: theme.colors.text },
    title: { fontSize: theme.fontSize.xl, color: theme.colors.text, fontWeight: theme.fontWeight.bold },
    caption: { fontSize: theme.fontSize.sm, color: theme.colors.textMuted },
  }[variant];
  return <Text style={[base, style]} {...rest} />;
}
