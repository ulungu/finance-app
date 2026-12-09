import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { DatabaseProvider } from '@/db/DatabaseProvider';
import { t } from '@/i18n';
import { refreshRatesIfStale } from '@/services/rates/ratesService';
import { WebSignIn } from '@/features/auth/WebSignIn';
import { LinkChoiceDialog } from '@/features/sync/LinkChoiceDialog';
import { FiltersProvider } from '@/state/FiltersProvider';
import { GoogleProvider } from '@/state/GoogleProvider';
import { LockProvider } from '@/state/LockProvider';
import { PrefsProvider } from '@/state/PrefsProvider';
import { SyncProvider, useSync } from '@/state/SyncProvider';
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

  // Navigation containers (tab bar, modals, screen backgrounds) follow the app palette in both themes.
  const base = theme.dark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: theme.colors.primary,
      background: theme.colors.background,
      card: theme.colors.surface,
      text: theme.colors.text,
      border: theme.colors.border,
    },
  };

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <LinkChoiceDialog />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.colors.background },
          headerTintColor: theme.colors.text,
          headerShadowVisible: false,
          headerTitleStyle: { fontFamily: fontFamilyFor('600') },
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="transaction/new"
          options={{
            // Bottom sheet over the current screen, as in the prototype.
            presentation: 'formSheet',
            sheetAllowedDetents: 'fitToContents',
            sheetGrabberVisible: false,
            sheetCornerRadius: 28,
            contentStyle: { backgroundColor: theme.colors.surface },
            headerShown: false,
            title: t.transaction.new,
          }}
        />
        <Stack.Screen name="account/[id]" options={{ title: t.accounts.form.editTitle }} />
        <Stack.Screen name="category/[id]" options={{ title: t.categories.form.editTitle }} />
        <Stack.Screen name="debt/[id]" options={{ title: t.debts.form.title }} />
        <Stack.Screen name="settings" options={{ title: t.settings.title }} />
        <Stack.Screen name="data" options={{ title: t.data.title }} />
        <Stack.Screen name="about" options={{ title: t.about.title }} />
      </Stack>
    </NavigationThemeProvider>
  );
}

/**
 * Web: the site shows the finances only after sign-in, its data comes from the cloud.
 * The phone works without an account, as before.
 */
function WebAuthGate({ children }: { children: ReactNode }) {
  const sync = useSync();
  const theme = useTheme();
  if (Platform.OS !== 'web') return <>{children}</>;
  if (!sync.authReady) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background }}>
        <ActivityIndicator />
      </View>
    );
  }
  if (!sync.user) return <WebSignIn />;
  return <>{children}</>;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts(FONT_ASSETS);
  if (!fontsLoaded) return null;
  return (
    <ThemeProvider>
      <DatabaseProvider>
        <LockProvider>
          <GoogleProvider>
            <SyncProvider>
              <PrefsProvider>
                <FiltersProvider>
                  <WebAuthGate>
                    <RootStack />
                  </WebAuthGate>
                </FiltersProvider>
              </PrefsProvider>
            </SyncProvider>
          </GoogleProvider>
        </LockProvider>
      </DatabaseProvider>
    </ThemeProvider>
  );
}
