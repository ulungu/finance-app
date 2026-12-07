import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ChipGroup, Screen, SegmentedControl, ThemedText, ToggleRow } from '@/components';
import { CURRENCIES, type CurrencyCode } from '@/domain/currency';
import type { ThemePreference } from '@/domain/types';
import { PinSetupSheet, type PinFlow } from '@/features/security/PinSetupSheet';
import { RatesSection } from '@/features/settings/RatesSection';
import { useMainCurrency } from '@/hooks';
import { t } from '@/i18n';
import { settingsRepository } from '@/repositories/settings';
import { useLock } from '@/state/LockProvider';
import { useTheme, useThemeContext } from '@/theme';

export default function SettingsScreen() {
  const theme = useTheme();
  const { preference, setPreference } = useThemeContext();
  const mainCurrency = useMainCurrency();
  const lock = useLock();
  const [pinFlow, setPinFlow] = useState<PinFlow | null>(null);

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

        <ThemedText variant="caption">{t.security.section}</ThemedText>
        <View style={{ backgroundColor: theme.colors.surface, borderRadius: theme.radius.lg, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.xs, marginBottom: theme.spacing.lg }}>
          <ToggleRow
            label={t.security.pinLock}
            hint={t.security.pinLockHint}
            value={lock.enabled}
            onChange={(on) => setPinFlow(on ? 'enable' : 'disable')}
          />
          {lock.enabled && (
            <Pressable onPress={() => setPinFlow('change')} style={{ paddingVertical: theme.spacing.md }}>
              <ThemedText style={{ color: theme.colors.primary, fontWeight: '600' }}>{t.security.changePin}</ThemedText>
            </Pressable>
          )}
        </View>

        <RatesSection />
        <View style={{ height: theme.spacing.xxl }} />
      </View>
      {pinFlow && (
        <PinSetupSheet
          flow={pinFlow}
          onClose={() => setPinFlow(null)}
          onDone={() => {
            setPinFlow(null);
            void lock.refresh();
          }}
        />
      )}
    </Screen>
  );
}
