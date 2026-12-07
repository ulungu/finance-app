import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';

import { Card, CardHeader, IconBadge, ListRow, Screen, ThemedText, type IconName } from '@/components';
import { useDbQuery } from '@/hooks';
import { t } from '@/i18n';
import { dataStats } from '@/repositories/stats';
import { useTheme } from '@/theme';

/** «Данные»: where the data lives, what is stored, and the backup features that come with Google sign-in. */
export default function DataScreen() {
  const theme = useTheme();
  const { data: stats } = useDbQuery(() => dataStats());
  const d = t.data;

  const soon = (icon: string, title: string, hint: string) => (
    <ListRow
      key={title}
      left={<IconBadge icon={icon} color={theme.colors.muted} iconColor={theme.colors.textMuted} />}
      title={title}
      subtitle={hint}
      right={
        <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: theme.colors.primarySoft }}>
          <ThemedText style={{ fontSize: theme.fontSize.xs, fontWeight: '600', color: theme.colors.primaryInk }}>{d.soon}</ThemedText>
        </View>
      }
    />
  );

  return (
    <Screen>
      <Card style={{ padding: theme.spacing.lg, flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <MaterialCommunityIcons name={'cellphone-lock' as IconName} size={28} color={theme.colors.primary} />
        <View style={{ flex: 1 }}>
          <ThemedText style={{ fontWeight: '600' }}>{d.stored}</ThemedText>
          <ThemedText variant="caption">{d.storedText}</ThemedText>
        </View>
      </Card>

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

      <Card>
        {soon('google-spreadsheet', d.sync, d.syncHint)}
        {soon('file-export-outline', d.export, d.exportHint)}
        {soon('backup-restore', d.restore, d.restoreHint)}
      </Card>
      <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted, textAlign: 'center', paddingHorizontal: theme.spacing.lg }}>
        {d.soonNote}
      </ThemedText>
    </Screen>
  );
}
