import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useTheme } from '@/theme';
import { Button } from './Button';
import { ThemedText } from './ThemedText';

type Action = { title: string; onPress: () => void; disabled?: boolean };

/**
 * Top of a block on «Данные»: title, when it last ran, the main button, the sign-out button and what signing out does.
 * The buttons stand side by side (the main one wider) when both fit, otherwise one under the other.
 */
export function AccountBlock({
  title,
  status,
  busy,
  primary,
  secondary,
  hint,
}: {
  title: string;
  status: ReactNode;
  busy?: boolean;
  primary: Action;
  secondary: Action;
  hint: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ paddingHorizontal: theme.spacing.lg, paddingVertical: 10, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <ThemedText style={{ fontWeight: '600' }}>{title}</ThemedText>
          {status}
        </View>
        {busy ? <ActivityIndicator color={theme.colors.primary} /> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <View style={{ flexGrow: 4 }}>
          <Button small {...primary} />
        </View>
        <View style={{ flexGrow: 1 }}>
          <Button small kind="soft" {...secondary} />
        </View>
      </View>
      <ThemedText variant="caption">{hint}</ThemedText>
    </View>
  );
}
