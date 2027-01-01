import { useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { Button, Card, CardHeader, Dialog, IconBadge, ListRow, ThemedText, lastSyncText, syncState } from '@/components';
import { fmt, t } from '@/i18n';
import { useSync } from '@/state/SyncProvider';
import { useTheme } from '@/theme';
import { CloudSignInForm } from './CloudSignInForm';

/** «Данные» → «Синхронизация»: the cloud account, its state, «Синхронизировать сейчас» and sign-out. */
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

  async function signOut() {
    setAsking(false);
    setBusy(true);
    setError(null);
    try {
      await sync.signOut();
    } catch (e) {
      setError(fmt(d.error, { message: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  }

  const row = { color: theme.colors.primarySoft, iconColor: theme.colors.primary, size: 40 } as const;
  return (
    <>
      <Card>
        <CardHeader title={d.cloud} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: theme.spacing.lg, paddingVertical: 8 }}>
          <IconBadge icon={state.icon} {...row} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <ThemedText selectable style={{ fontWeight: '500' }}>{sync.user.email ?? t.menu.cloud}</ThemedText>
            <ThemedText variant="caption" style={failed ? { color: theme.colors.expense } : undefined}>{error ?? state.text}</ThemedText>
            {last ? <ThemedText variant="caption">{last}</ThemedText> : null}
          </View>
          {busy || state.kind === 'busy' ? <ActivityIndicator color={theme.colors.primary} /> : null}
        </View>
        <ListRow
          left={<IconBadge icon="cloud-sync-outline" {...row} />}
          title={t.menu.syncNow}
          subtitle={d.syncNowHint}
          onPress={busy || state.kind === 'busy' ? undefined : () => void sync.syncNow()}
        />
        <ListRow
          left={<IconBadge icon="logout" color={theme.colors.muted} iconColor={theme.colors.textMuted} size={40} />}
          title={d.cloudSignOut}
          onPress={busy ? undefined : () => setAsking(true)}
        />
      </Card>
      {asking && (
        // A Dialog, not Alert: Alert shows nothing on the web.
        <Dialog title={d.cloudSignOutTitle} width={400} onClose={() => setAsking(false)}>
          <ThemedText>{web ? d.cloudSignOutWeb : d.cloudSignOutPhone}</ThemedText>
          {web && sync.pending > 0 ? (
            <ThemedText style={{ marginTop: 8, color: theme.colors.expense }}>{fmt(d.cloudSignOutPending, { count: sync.pending })}</ThemedText>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
            <View style={{ flex: 1 }}>
              <Button kind="plain" title={t.common.cancel} onPress={() => setAsking(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button kind="danger" title={t.menu.signOut} onPress={() => void signOut()} />
            </View>
          </View>
        </Dialog>
      )}
    </>
  );
}
