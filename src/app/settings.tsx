import { View } from 'react-native';

import { Screen, SegmentedControl, ThemedText } from '@/components';
import type { ThemePreference } from '@/domain/types';
import { t } from '@/i18n';
import { useTheme, useThemeContext } from '@/theme';

export default function SettingsScreen() {
  const theme = useTheme();
  const { preference, setPreference } = useThemeContext();
  return (
    <Screen>
      <View style={{ gap: theme.spacing.sm }}>
        <ThemedText variant="caption">{t.settings.theme}</ThemedText>
        <SegmentedControl<ThemePreference>
          value={preference}
          onChange={setPreference}
          segments={[
            { value: 'light', label: t.settings.themes.light },
            { value: 'dark', label: t.settings.themes.dark },
            { value: 'system', label: t.settings.themes.system },
          ]}
        />
        <ThemedText variant="caption">{t.settings.mainCurrency}: PRB</ThemedText>
        <ThemedText variant="caption">{t.settings.rates}: TODO</ThemedText>
      </View>
    </Screen>
  );
}
