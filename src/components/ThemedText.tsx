import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { fontFamilyFor, useTheme } from '@/theme';

type Variant = 'body' | 'title' | 'caption';

/** Text in Manrope; fontWeight in styles is translated to the matching font file. */
export function ThemedText({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  const theme = useTheme();
  const base = {
    body: { fontSize: theme.fontSize.md, color: theme.colors.text },
    title: { fontSize: theme.fontSize.xl, color: theme.colors.text, fontWeight: theme.fontWeight.semibold },
    caption: { fontSize: theme.fontSize.sm, color: theme.colors.textMuted },
  }[variant];
  const flat: TextStyle = StyleSheet.flatten([base as TextStyle, style]) ?? {};
  const { fontWeight, ...restStyle } = flat;
  return <Text style={[restStyle, { fontFamily: fontFamilyFor(fontWeight) }]} {...rest} />;
}
