import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';

import { ThemedText } from '@/components/ThemedText';
import { t } from '@/i18n';
import { useTheme } from '@/theme';
import migrations from '../../drizzle/migrations';
import { db, isDatabaseBusy, prepareDatabase } from './client';
import { seedIfEmpty } from './seed';

/** Web tabs of the site ask each other to let go of the database file through this channel. */
const CHANNEL = 'finance-db';
const RELEASE = 'release';
/** How long a new tab waits for the other one to let go (attempts × pause). */
const ATTEMPTS = 16;
const PAUSE_MS = 400;

type State = 'opening' | 'waiting' | 'ready' | 'busy';

/** Static page (public/other-tab.html). Leaving the app page is what frees the database file: closing the
 * database does not, as the SQLite worker keeps the whole file pool open. */
const OTHER_TAB_PAGE = '/other-tab.html';

function openChannel(): BroadcastChannel | null {
  return Platform.OS === 'web' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null;
}

/** Opens the database (on the web this waits for the SQLite worker), then runs migrations and seeding. */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('opening');
  const [openError, setOpenError] = useState<Error | null>(null);

  // Web: only one tab can hold the database file. A new tab asks the others to let go and
  // retries for a few seconds; a tab that lets go moves to a page saying «открыт в другой вкладке».
  const open = useCallback(async () => {
    setState('opening');
    const channel = openChannel();
    try {
      for (let i = 0; ; i++) {
        try {
          await prepareDatabase();
          setState('ready');
          return;
        } catch (e) {
          if (!isDatabaseBusy(e)) throw e;
          if (i === 0) {
            channel?.postMessage(RELEASE);
            setState('waiting');
          }
          if (i >= ATTEMPTS) {
            setState('busy');
            return;
          }
          await new Promise((r) => setTimeout(r, PAUSE_MS));
        }
      }
    } catch (e) {
      setOpenError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      channel?.close();
    }
  }, []);

  useEffect(() => {
    void open();
  }, [open]);

  // Another tab wants the data: leave the app page so the browser frees the file.
  useEffect(() => {
    if (state !== 'ready') return;
    const channel = openChannel();
    if (!channel) return;
    channel.onmessage = (e) => {
      if (e.data === RELEASE) window.location.replace(OTHER_TAB_PAGE);
    };
    return () => channel.close();
  }, [state]);

  if (openError) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text>Ошибка базы данных: {openError.message}</Text>
      </View>
    );
  }
  if (state === 'busy') {
    return <TabNotice title={t.dbTab.busyTitle} text={t.dbTab.busyText} action={t.dbTab.retry} onAction={() => void open()} />;
  }
  if (state !== 'ready') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
        <ActivityIndicator />
        {state === 'waiting' && <WaitingText />}
      </View>
    );
  }
  return <MigratedDatabase>{children}</MigratedDatabase>;
}

function WaitingText() {
  const theme = useTheme();
  return <ThemedText style={{ color: theme.colors.textMuted, textAlign: 'center' }}>{t.dbTab.waiting}</ThemedText>;
}

function TabNotice({ title, text, action, onAction }: { title: string; text: string; action: string; onAction: () => void }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: theme.colors.background }}>
      <View style={{ maxWidth: 420, gap: 12, alignItems: 'center' }}>
        <ThemedText style={{ fontSize: 18, fontWeight: '600', textAlign: 'center' }}>{title}</ThemedText>
        <ThemedText style={{ fontSize: 15, color: theme.colors.textMuted, textAlign: 'center', lineHeight: 21 }}>{text}</ThemedText>
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          style={{ marginTop: 8, paddingVertical: 12, paddingHorizontal: 24, borderRadius: 22, backgroundColor: theme.colors.primary }}
        >
          <ThemedText style={{ color: theme.colors.onPrimary, fontWeight: '600', fontSize: 15 }}>{action}</ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

function MigratedDatabase({ children }: { children: ReactNode }) {
  const { success, error } = useMigrations(db, migrations);
  const [seeded, setSeeded] = useState(false);
  const [seedError, setSeedError] = useState<Error | null>(null);

  useEffect(() => {
    if (!success) return;
    seedIfEmpty(db)
      .then(() => setSeeded(true))
      .catch((e: unknown) => setSeedError(e instanceof Error ? e : new Error(String(e))));
  }, [success]);

  const failure = error ?? seedError;
  if (failure) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text>Ошибка базы данных: {failure.message}</Text>
      </View>
    );
  }
  if (!seeded) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  return <>{children}</>;
}
