import { Pressable, View } from 'react-native';

import { ThemedText } from '@/components';
import { t } from '@/i18n';
import { useTheme } from '@/theme';

/** One option of a dialog: a title and what it does. */
export function ChoiceRow({ title, hint, onPress, danger, suggested, disabled, color }: {
  title: string;
  hint: string;
  onPress: () => void;
  danger?: boolean;
  suggested?: boolean;
  disabled?: boolean;
  /** Background, where the usual one would not stand out. */
  color?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      style={{
        borderRadius: 18,
        padding: 14,
        gap: 2,
        backgroundColor: suggested ? theme.colors.primarySoft : (color ?? theme.colors.muted),
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <ThemedText style={{ fontSize: 15, fontWeight: '600', color: danger ? theme.colors.expense : theme.colors.text, flexShrink: 1 }}>{title}</ThemedText>
        {suggested && <ThemedText style={{ fontSize: 12, fontWeight: '600', color: theme.colors.primaryInk }}>{t.link.suggested}</ThemedText>}
      </View>
      <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{hint}</ThemedText>
    </Pressable>
  );
}
