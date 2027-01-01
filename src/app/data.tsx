import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';

import { AccountBlock, Button, Card, CardHeader, IconBadge, LineIcon, ListRow, Screen, ThemedText } from '@/components';
import { RestoreSheet } from '@/features/backup/RestoreSheet';
import { useBackupNow } from '@/features/backup/useBackupActions';
import { formatWhen } from '@/features/backup/when';
import { CloudSection } from '@/features/sync/CloudSection';
import { SwitchAccountDialog } from '@/features/sync/SwitchAccountDialog';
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

/** The e-mail the data is tied to (two lines); «Где хранятся данные» below opens its explanation by the arrow. */
function StorageCard() {
  const theme = useTheme();
  const d = t.data;
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const cloudEmail = useSync().user?.email;
  const googleEmail = useGoogle().user?.email;
  const email = cloudEmail ?? googleEmail;
  const accounts = [
    ...(email ? [{ label: d.account, address: email }] : []),
    ...(googleEmail && googleEmail !== email ? [{ label: d.accountGoogle, address: googleEmail }] : []),
  ];
  return (
    <Card style={{ paddingHorizontal: theme.spacing.lg }}>
      {accounts.map(({ label, address }) => (
        <View key={label} style={{ paddingTop: 8, paddingBottom: 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            <ThemedText variant="caption" style={{ flexShrink: 1 }}>{label}</ThemedText>
            {address === cloudEmail ? (
              <Pressable onPress={() => setSwitching(true)} accessibilityRole="button" hitSlop={12}>
                <ThemedText variant="caption" style={{ color: theme.colors.primary }}>{d.switchAccount}</ThemedText>
              </Pressable>
            ) : null}
          </View>
          <ThemedText selectable style={{ fontWeight: '600' }}>{address}</ThemedText>
        </View>
      ))}
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40 }}
      >
        <ThemedText variant="caption" style={{ color: theme.colors.primary }}>{d.stored}</ThemedText>
        <LineIcon name={open ? 'chevronUp' : 'chevronDown'} size={14} strokeWidth={2.2} color={theme.colors.primary} />
      </Pressable>
      {open ? <ThemedText variant="caption" style={{ paddingBottom: 10 }}>{d.storedText}</ThemedText> : null}
      {switching && cloudEmail ? <SwitchAccountDialog email={cloudEmail} onClose={() => setSwitching(false)} /> : null}
    </Card>
  );
}

/** «Данные»: where the data lives, the cloud account, Google Sheets copy and restore, what is stored. */
function DataScreenBody() {
  const theme = useTheme();
  const { data: stats } = useDbQuery(() => dataStats());
  const d = t.data;

  return (
    <Screen>
      <StorageCard />

      <CloudSection />

      <Card>
        <CardHeader title={t.import1m.section} />
        <ListRow
          left={<IconBadge icon="file-import-outline" color={theme.colors.primarySoft} iconColor={theme.colors.primary} size={40} />}
          title={t.import1m.title}
          subtitle={t.import1m.rowHint}
          onPress={() => router.push('/import-1money')}
        />
      </Card>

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
