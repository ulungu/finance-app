import { View } from 'react-native';

import { ChipGroup, Screen, SegmentedControl, ThemedText } from '@/components';
import { CURRENCIES, type CurrencyCode } from '@/domain/currency';
import type { ThemePreference } from '@/domain/types';
import { RatesSection } from '@/features/settings/RatesSection';
import { useMainCurrency } from '@/hooks';
import { t } from '@/i18n';
import { settingsRepository } from '@/repositories/settings';
import { useTheme, useThemeContext } from '@/theme';

export default function SettingsScreen() {
  const theme = useTheme();
  const { preference, setPreference } = useThemeContext();
  const mainCurrency = useMainCurrency();

  function changeTheme(p: ThemePreference) {
    setPreference(p);
    void settingsRepository.set('theme', p);
  }

  return (
    <Screen>
      <View style={{ gap: theme.spacing.sm }}>
        <ThemedText variant="caption">{t.settings.theme}</ThemedText>
        <SegmentedControl<ThemePreference>
          value={preference}
          onChange={changeTheme}
          segments={[
            { value: 'light', label: t.settings.themes.light },
            { value: 'dark', label: t.settings.themes.dark },
            { value: 'system', label: t.settings.themes.system },
          ]}
        />

        <ThemedText variant="caption">{t.settings.mainCurrency}</ThemedText>
        <ChipGroup<CurrencyCode>
          value={mainCurrency}
          onChange={(c) => void settingsRepository.set('mainCurrency', c)}
          options={CURRENCIES.map((c) => ({ value: c, label: c }))}
        />
        <ThemedText variant="caption" style={{ marginBottom: theme.spacing.lg }}>
          {t.settings.mainCurrencyHint}
        </ThemedText>

        <RatesSection />
        <View style={{ height: theme.spacing.xxl }} />
      </View>
    </Screen>
  );
}
