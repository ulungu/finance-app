import { useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { ChipGroup, Screen, SegmentedControl, ThemedText, ToggleRow } from '@/components';
import { CURRENCIES, type CurrencyCode } from '@/domain/currency';
import { formatNumber, NUMBER_FORMATS, type NumberFormat } from '@/domain/money';
import { START_SCREENS, type StartScreen, type ThemePreference } from '@/domain/types';

import { PinSetupSheet, type PinFlow } from '@/features/security/PinSetupSheet';
import { RatesSection } from '@/features/settings/RatesSection';
import { useMainCurrency } from '@/hooks';
import { useIsWide } from '@/hooks/useIsWide';
import { fmt, t } from '@/i18n';
import { settingsRepository } from '@/repositories/settings';
import { useLock } from '@/state/LockProvider';
import { usePrefs } from '@/state/PrefsProvider';
import { useTheme, useThemeContext } from '@/theme';
import { WebModalFrame } from '@/components/WebModalFrame';

/** The web header's sections, in its order. */
const WEB_START_SCREENS: StartScreen[] = ['overview', 'transactions', 'budget', 'calendar', 'accounts'];

function DayStepper({ value, onChange }: { value: number; onChange: (day: number) => void }) {
  const theme = useTheme();
  const button = (icon: 'minus' | 'plus', next: number, disabled: boolean) => (
    <Pressable
      onPress={() => onChange(next)}
      disabled={disabled}
      hitSlop={6}
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.primarySoft,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <MaterialCommunityIcons name={icon} size={20} color={theme.colors.primaryInk} />
    </Pressable>
  );
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radius.lg,
        padding: theme.spacing.sm,
      }}
    >
      {button('minus', value - 1, value <= 1)}
      <ThemedText style={{ flex: 1, textAlign: 'center', fontWeight: '600' }}>{fmt(t.settings.monthStartDay, { day: value })}</ThemedText>
      {button('plus', value + 1, value >= 28)}
    </View>
  );
}

function SettingsScreenBody() {
  const theme = useTheme();
  const { preference, setPreference } = useThemeContext();
  const mainCurrency = useMainCurrency();
  const lock = useLock();
  const prefs = usePrefs();
  const wide = useIsWide();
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

        <ThemedText variant="caption">{t.settings.startScreen}</ThemedText>
        <ChipGroup<StartScreen>
          value={prefs.startScreen}
          onChange={(v) => prefs.setPref('startScreen', v)}
          options={(wide ? WEB_START_SCREENS : START_SCREENS.filter((v) => v !== 'calendar')).map((v) => ({ value: v, label: t.settings.startScreens[v] }))}
        />
        <View style={{ height: theme.spacing.lg }} />

        <ThemedText variant="caption">{t.settings.monthStart}</ThemedText>
        <DayStepper value={prefs.monthStartDay} onChange={(d) => prefs.setPref('monthStartDay', d)} />
        <ThemedText variant="caption" style={{ marginBottom: theme.spacing.lg }}>
          {t.settings.monthStartHint}
        </ThemedText>

        <ThemedText variant="caption">{t.settings.numberFormat}</ThemedText>
        <ChipGroup<NumberFormat>
          value={prefs.numberFormat}
          onChange={(v) => prefs.setPref('numberFormat', v)}
          options={NUMBER_FORMATS.map((v) => ({ value: v, label: formatNumber(1234567.89, 2, v) }))}
        />
        <View style={{ height: theme.spacing.lg }} />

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

/** On a wide web window it opens as a compact window over the page (see WebModalFrame). */
export default function SettingsScreen() {
  return (
    <WebModalFrame title={t.settings.title} width={560}>
      <SettingsScreenBody />
    </WebModalFrame>
  );
}
