import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Linking, View } from 'react-native';

import { AccountBlock, Button, Card, CardHeader, IconBadge, ListRow, Screen, ThemedText, type IconName } from '@/components';
import { RestoreSheet } from '@/features/backup/RestoreSheet';
import { useBackupNow } from '@/features/backup/useBackupActions';
import { formatWhen } from '@/features/backup/when';
import { CloudSection } from '@/features/sync/CloudSection';
import { useDbQuery } from '@/hooks';
import { fmt, t } from '@/i18n';
import { dataStats } from '@/repositories/stats';
import { settingsRepository } from '@/repositories/settings';
import type { ReadResult } from '@/services/backup/reader';
import { backupService } from '@/services/backup/backupService';
import { useGoogle } from '@/state/GoogleProvider';
import { useSync } from '@/state/SyncProvider';
import { useTheme } from '@/theme';
import { WebModalFrame } from '@/components/WebModalFrame';

function GoogleSection() {
  const theme = useTheme();
  const google = useGoogle();
  const backupNow = useBackupNow();
  const d = t.data;
  const [restoring, setRestoring] = useState<{ id: string; result: ReadResult } | null>(null);

  const fail = (e: unknown) => Alert.alert(d.google, fmt(d.error, { message: e instanceof Error ? e.message : String(e) }));

  async function signIn() {
    try {
      await google.signIn();
    } catch (e) {
      fail(e);
    }
  }

  async function startRestore() {
    try {
      const found = await google.run(() => backupService.findRemote());
      if (!found) return Alert.alert(d.google, d.noRemote);
      const result = await google.run(() => backupService.readRemote(found.id));
      setRestoring({ id: found.id, result });
    } catch (e) {
      fail(e);
    }
  }

  async function doRestore() {
    if (!restoring?.result.ok) return;
    const { id, result } = restoring;
    setRestoring(null);
    try {
      await google.run(() => backupService.restore(id, result.snapshot));
      Alert.alert(d.google, d.restored);
    } catch (e) {
      fail(e);
    }
  }

  async function openSheet() {
    const id = await settingsRepository.get('backupSpreadsheetId');
    if (id) void Linking.openURL(`https://docs.google.com/spreadsheets/d/${id}`);
  }

  if (!google.available) {
    return (
      <Card style={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}>
        <ThemedText style={{ fontWeight: '600' }}>{d.google}</ThemedText>
        <ThemedText variant="caption">{d.unavailable}</ThemedText>
      </Card>
    );
  }

  if (!google.user) {
    return (
      <Card style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <ThemedText style={{ fontWeight: '600' }}>{d.google}</ThemedText>
        <ThemedText variant="caption">{d.signInText}</ThemedText>
        <Button title={d.signIn} onPress={() => void signIn()} />
      </Card>
    );
  }

  return (
    <>
      <Card>
        <AccountBlock
          title={d.google}
          status={<ThemedText variant="caption">{fmt(d.lastBackup, { when: google.lastBackupAt ? formatWhen(google.lastBackupAt) : d.never })}</ThemedText>}
          busy={google.busy}
          primary={{ title: google.busy ? d.backingUp : d.backupNow, disabled: google.busy, onPress: () => void backupNow() }}
          secondary={{
            title: t.menu.signOut,
            disabled: google.busy,
            onPress: () =>
              Alert.alert(d.signOut, d.signOutConfirm, [
                { text: t.common.cancel, style: 'cancel' },
                { text: d.signOut, onPress: () => void google.signOut() },
              ]),
          }}
          hint={d.signOutHint}
        />
        {google.lastBackupAt && (
          <ListRow
            left={<IconBadge icon="google-spreadsheet" color={theme.colors.primarySoft} iconColor={theme.colors.primary} size={40} />}
            title={d.openSheet}
            onPress={() => void openSheet()}
          />
        )}
        <ListRow
          left={<IconBadge icon="backup-restore" color={theme.colors.primarySoft} iconColor={theme.colors.primary} size={40} />}
          title={d.restore}
          subtitle={d.restoreHint}
          onPress={google.busy ? undefined : () => void startRestore()}
        />
      </Card>
      {restoring && <RestoreSheet result={restoring.result} onRestore={() => void doRestore()} onClose={() => setRestoring(null)} />}
    </>
  );
}

/** «Данные»: where the data lives, the cloud account, Google Sheets copy and restore, what is stored. */
function DataScreenBody() {
  const theme = useTheme();
  const { data: stats } = useDbQuery(() => dataStats());
  const d = t.data;
  const cloudEmail = useSync().user?.email;
  const googleEmail = useGoogle().user?.email;
  const email = cloudEmail ?? googleEmail;

  return (
    <Screen>
      <Card style={{ padding: theme.spacing.lg, paddingVertical: theme.spacing.lg, flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <MaterialCommunityIcons name={'cellphone-lock' as IconName} size={28} color={theme.colors.primary} />
        <View style={{ flex: 1 }}>
          <ThemedText style={{ fontWeight: '600' }}>{d.stored}</ThemedText>
          <ThemedText variant="caption">{d.storedText}</ThemedText>
          {email ? <ThemedText variant="caption" selectable style={{ marginTop: 6, color: theme.colors.text }}>{fmt(d.account, { email })}</ThemedText> : null}
          {googleEmail && googleEmail !== email ? (
            <ThemedText variant="caption" selectable style={{ color: theme.colors.text }}>{fmt(d.accountGoogle, { email: googleEmail })}</ThemedText>
          ) : null}
        </View>
      </Card>

      <CloudSection />

      <GoogleSection />

      <Card>
        <CardHeader title={d.stats} />
        {(
          [
            ['wallet-outline', d.accounts, stats?.accounts],
            ['shape-outline', d.categories, stats?.categories],
            ['format-list-bulleted', d.operations, stats?.operations],
            ['handshake-outline', d.debts, stats?.debts],
          ] as const
        ).map(([icon, label, n]) => (
          <ListRow
            key={label}
            left={<IconBadge icon={icon} color={theme.colors.primarySoft} iconColor={theme.colors.primary} size={40} />}
            title={label}
            right={<ThemedText style={{ fontWeight: '600' }}>{n ?? '…'}</ThemedText>}
          />
        ))}
      </Card>
    </Screen>
  );
}

/** On a wide web window it opens as a compact window over the page (see WebModalFrame). */
export default function DataScreen() {
  return (
    <WebModalFrame title={t.data.title} width={560}>
      <DataScreenBody />
    </WebModalFrame>
  );
}
