import { Alert, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, ThemedText } from '@/components';
import { formatRuDate } from '@/domain/debts';
import { fmt, t } from '@/i18n';
import type { Issue, ReadResult } from '@/services/backup/reader';
import { useTheme } from '@/theme';
import { formatWhen } from './when';

const SHOWN = 6;

function IssueList({ title, list, color }: { title: string; list: Issue[]; color: string }) {
  const theme = useTheme();
  if (!list.length) return null;
  return (
    <View style={{ gap: 4 }}>
      <ThemedText style={{ fontWeight: '600', color }}>{title}</ThemedText>
      {list.slice(0, SHOWN).map((i, k) => (
        <ThemedText key={k} variant="caption">
          • {i.sheet}
          {i.row ? `, ${fmt(t.data.row, { row: i.row })}` : ''}: {i.message}
        </ThemedText>
      ))}
      {list.length > SHOWN && (
        <ThemedText variant="caption" style={{ color: theme.colors.textMuted }}>
          {fmt(t.data.restoreMore, { count: list.length - SHOWN })}
        </ThemedText>
      )}
    </View>
  );
}

/** Summary of a copy before restoring: what was found, errors and warnings, then «Восстановить». */
export function RestoreSheet({
  result,
  onRestore,
  onClose,
}: {
  result: ReadResult;
  onRestore: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const d = t.data;

  const confirm = () =>
    Alert.alert(d.restoreTitle, d.restoreConfirm, [
      { text: t.common.cancel, style: 'cancel' },
      { text: d.restoreButton, style: 'destructive', onPress: onRestore },
    ]);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: theme.colors.scrim }} onPress={onClose} />
      <View
        style={{
          maxHeight: '80%',
          backgroundColor: theme.colors.background,
          borderTopLeftRadius: theme.radius.sheet,
          borderTopRightRadius: theme.radius.sheet,
          padding: theme.spacing.lg,
          paddingBottom: insets.bottom + theme.spacing.lg,
        }}
      >
        <ThemedText variant="title" style={{ textAlign: 'center', marginBottom: theme.spacing.md }}>
          {result.ok ? d.restoreTitle : d.fatal}
        </ThemedText>
        <ScrollView contentContainerStyle={{ gap: theme.spacing.md }}>
          {!result.ok ? (
            <ThemedText>{result.fatal}</ThemedText>
          ) : (
            <>
              {result.summary.exportedAt && (
                <ThemedText style={{ fontWeight: '600' }}>{fmt(d.restoreFrom, { date: formatWhen(result.summary.exportedAt) })}</ThemedText>
              )}
              <ThemedText>
                {fmt(d.restoreCounts, {
                  accounts: result.summary.counts.accounts,
                  categories: result.summary.counts.categories,
                  operations: result.summary.counts.transactions,
                  debts: result.summary.counts.debts,
                })}
              </ThemedText>
              {result.summary.firstDate && result.summary.lastDate && (
                <ThemedText variant="caption">
                  {fmt(d.restorePeriod, { from: formatRuDate(result.summary.firstDate), to: formatRuDate(result.summary.lastDate) })}
                </ThemedText>
              )}
              <IssueList title={fmt(d.restoreErrors, { count: result.summary.skipped })} list={result.errors} color={theme.colors.expense} />
              <IssueList title={d.restoreWarnings} list={result.warnings} color={theme.colors.debt} />
            </>
          )}
        </ScrollView>
        <View style={{ gap: theme.spacing.sm, marginTop: theme.spacing.lg }}>
          {result.ok && (
            <Button
              title={result.summary.skipped ? fmt(d.restoreSkip, { count: result.summary.skipped }) : d.restoreButton}
              onPress={confirm}
            />
          )}
          <Button title={t.common.cancel} kind="plain" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
