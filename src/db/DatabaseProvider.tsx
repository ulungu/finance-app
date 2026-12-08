import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import migrations from '../../drizzle/migrations';
import { db, prepareDatabase } from './client';
import { seedIfEmpty } from './seed';

/** Opens the database (on the web this waits for the SQLite worker), then runs migrations and seeding. */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [openError, setOpenError] = useState<Error | null>(null);
  useEffect(() => {
    prepareDatabase()
      .then(() => setReady(true))
      .catch((e: unknown) => setOpenError(e instanceof Error ? e : new Error(String(e))));
  }, []);
  if (openError) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text>Ошибка базы данных: {openError.message}</Text>
      </View>
    );
  }
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  return <MigratedDatabase>{children}</MigratedDatabase>;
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
