import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Dialog, ThemedText } from '@/components';
import { fmt, t } from '@/i18n';
import { UnsentChangesError } from '@/services/sync/syncService';
import { useSync } from '@/state/SyncProvider';
import { useTheme } from '@/theme';
import { CloudSignInForm } from './CloudSignInForm';

/**
 * «Сменить почту»: sends the last changes of the current account, then shows the sign-in form. The current account
 * stays signed in until another one signs in, so closing the window changes nothing. Its data is replaced by the
 * next sync (syncService).
 */
export function SwitchAccountDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const theme = useTheme();
  const { prepareSwitch } = useSync();
  const d = t.data;
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let closed = false;
    prepareSwitch().then(
      () => !closed && setReady(true),
      (e: unknown) =>
        !closed && setError(e instanceof UnsentChangesError ? d.unsent : fmt(d.error, { message: e instanceof Error ? e.message : String(e) })),
    );
    return () => {
      closed = true;
    };
  }, [prepareSwitch, d]);

  return (
    <Dialog title={d.switchTitle} width={400} onClose={onClose}>
      {ready ? (
        <CloudSignInForm fieldColor={theme.colors.surface} hint={fmt(d.switchHint, { email })} onSignedIn={onClose} />
      ) : error ? (
        <ThemedText style={{ color: theme.colors.expense }}>{error}</ThemedText>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ActivityIndicator />
          <ThemedText variant="caption" style={{ flexShrink: 1 }}>{d.switchPreparing}</ThemedText>
        </View>
      )}
    </Dialog>
  );
}
