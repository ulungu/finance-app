import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { DatabaseProvider } from '@/db/DatabaseProvider';
import { t } from '@/i18n';
import { refreshRatesIfStale } from '@/services/rates/ratesService';
import { FiltersProvider } from '@/state/FiltersProvider';
import { ThemeProvider, useTheme } from '@/theme';

function RootStack() {
  const theme = useTheme();

  useEffect(() => {
    void refreshRatesIfStale();
  }, []);

  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.colors.surface },
          headerTintColor: theme.colors.text,
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="transaction/new" options={{ presentation: 'modal', title: t.transaction.new }} />
        <Stack.Screen name="account/[id]" options={{ presentation: 'modal', title: t.tabs.accounts }} />
        <Stack.Screen name="category/[id]" options={{ presentation: 'modal', title: t.tabs.categories }} />
        <Stack.Screen name="debt/[id]" options={{ presentation: 'modal', title: t.accounts.debts }} />
        <Stack.Screen name="settings" options={{ title: t.settings.title }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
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
