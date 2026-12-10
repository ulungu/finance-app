import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

/** Label + text input + optional suffix (e.g. currency symbol) + error. */
export function FormField({
  label,
  suffix,
  error,
  ...input
}: TextInputProps & { label: string; suffix?: string; error?: string | null }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: theme.spacing.xs, marginBottom: theme.spacing.md }}>
      <ThemedText variant="caption">{label}</ThemedText>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.md,
          borderWidth: 1,
          borderColor: error ? theme.colors.expense : focused ? theme.colors.primary : theme.colors.border,
          paddingHorizontal: theme.spacing.md,
        }}
      >
        <TextInput
          placeholderTextColor={theme.colors.textMuted}
          style={{
            fontFamily: 'Onest_400Regular', flex: 1, paddingVertical: theme.spacing.md, fontSize: theme.fontSize.md, color: theme.colors.text }}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
        />
        {suffix ? <ThemedText variant="caption">{suffix}</ThemedText> : null}
      </View>
      {error ? <ThemedText style={{ color: theme.colors.expense, fontSize: theme.fontSize.sm }}>{error}</ThemedText> : null}
    </View>
  );
}
