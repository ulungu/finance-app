import { useState } from 'react';
import { Platform, View } from 'react-native';

import { AccountBlock, Button, Card, Dialog, ThemedText, lastSyncText, syncState } from '@/components';
import { fmt, t } from '@/i18n';
import { UnsentChangesError } from '@/services/sync/syncService';
import { useSync, type SignOutMode } from '@/state/SyncProvider';
import { useTheme } from '@/theme';
import { ChoiceRow } from './ChoiceRow';
import { CloudSignInForm } from './CloudSignInForm';

/** «Данные» → «Синхронизация»: when the last sync went through, «Синхронизировать» and sign-out. */
export function CloudSection() {
  const theme = useTheme();
  const sync = useSync();
  const d = t.data;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!sync.configured) return null;

  if (!sync.user) {
    return (
      <Card style={{ padding: theme.spacing.lg }}>
        <CloudSignInForm fieldColor={theme.colors.background} />
      </Card>
    );
  }

  const state = syncState(sync);
  const last = lastSyncText(sync, state);
  const failed = state.kind === 'error' || Boolean(error);
  const web = Platform.OS === 'web';

  async function signOut(mode: SignOutMode) {
    setAsking(false);
    setBusy(true);
    setError(null);
    try {
      await sync.signOut(mode);
    } catch (e) {
      setError(e instanceof UnsentChangesError ? d.unsent : fmt(d.error, { message: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  }

  const working = busy || state.kind === 'busy';
  return (
    <>
      <Card>
        <AccountBlock
          title={d.cloud}
          status={
            <>
              <ThemedText variant="caption" style={failed ? { color: theme.colors.expense } : undefined}>{error ?? state.text}</ThemedText>
              {last ? <ThemedText variant="caption">{last}</ThemedText> : null}
            </>
          }
          busy={working}
          primary={{ title: d.syncNow, disabled: working, onPress: () => void sync.syncNow() }}
          secondary={{ title: t.menu.signOut, disabled: busy, onPress: () => setAsking(true) }}
          hint={web ? d.cloudSignOutHintWeb : d.cloudSignOutHintPhone}
        />
      </Card>
      {asking && (
        // A Dialog, not Alert: Alert shows nothing on the web.
        <Dialog title={d.cloudSignOutTitle} width={400} onClose={() => setAsking(false)}>
          <ThemedText>{web ? d.cloudSignOutWeb : d.cloudSignOutPhone}</ThemedText>
          {sync.pending > 0 ? (
            <ThemedText style={{ marginTop: 8, color: theme.colors.expense }}>{fmt(d.cloudSignOutPending, { count: sync.pending })}</ThemedText>
          ) : null}
          {web ? (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
              <View style={{ flex: 1 }}>
                <Button kind="plain" title={t.common.cancel} onPress={() => setAsking(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button kind="danger" title={t.menu.signOut} onPress={() => void signOut('erase')} />
              </View>
            </View>
          ) : (
            <View style={{ gap: 8, marginTop: 16 }}>
              <ChoiceRow title={d.signOutKeep} hint={d.signOutKeepHint} color={theme.colors.surface} onPress={() => void signOut('keep')} />
              <ChoiceRow title={d.signOutErase} hint={d.signOutEraseHint} color={theme.colors.surface} danger onPress={() => void signOut('erase')} />
              <Button kind="plain" title={t.common.cancel} onPress={() => setAsking(false)} />
            </View>
          )}
        </Dialog>
      )}
    </>
  );
}
