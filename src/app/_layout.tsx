import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { DatabaseProvider } from '@/db/DatabaseProvider';
import { t } from '@/i18n';
import { refreshRatesIfStale } from '@/services/rates/ratesService';
import { FiltersProvider } from '@/state/FiltersProvider';
import { settingsRepository } from '@/repositories/settings';
import { FONT_ASSETS, fontFamilyFor, ThemeProvider, useTheme, useThemeContext } from '@/theme';

function RootStack() {
  const theme = useTheme();
  const { setPreference } = useThemeContext();

  useEffect(() => {
    void refreshRatesIfStale();
    // Apply the saved theme once the database is ready.
    void settingsRepository.get('theme').then((p) => p && setPreference(p));
  }, [setPreference]);

  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.colors.surface },
          headerTintColor: theme.colors.text,
          headerShadowVisible: false,
          headerTitleStyle: { fontFamily: fontFamilyFor('600') },
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="transaction/new" options={{ presentation: 'modal', title: t.transaction.new }} />
        <Stack.Screen name="account/[id]" options={{ title: t.accounts.form.editTitle }} />
        <Stack.Screen name="category/[id]" options={{ title: t.categories.form.editTitle }} />
        <Stack.Screen name="debt/[id]" options={{ title: t.debts.form.title }} />
        <Stack.Screen name="settings" options={{ title: t.settings.title }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts(FONT_ASSETS);
  if (!fontsLoaded) return null;
  return (
    <ThemeProvider>
      <DatabaseProvider>
        <FiltersProvider>
          <RootStack />
        </FiltersProvider>
      </DatabaseProvider>
    </ThemeProvider>
  );
}
