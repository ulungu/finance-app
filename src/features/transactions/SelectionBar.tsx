import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, FormField, PickerSheet, ThemedText, type IconName } from '@/components';
import { commonCategoryKind, commonCurrency, movableTo } from '@/domain/bulk';
import { formatRuDate, parseRuDate } from '@/domain/debts';
import { addDays, toIsoDate } from '@/domain/period';
import { fmt, t } from '@/i18n';
import { transactionsRepository } from '@/repositories/transactions';
import { useTheme } from '@/theme';
import { useFeedData } from './useFeedData';

function DateSheet({ count, onPick, onClose }: { count: number; onPick: (iso: string) => void; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const today = toIsoDate(new Date());
  const [text, setText] = useState(formatRuDate(today));
  const [error, setError] = useState(false);
  const chip = (label: string, iso: string) => (
    <Pressable
      key={label}
      onPress={() => onPick(iso)}
      style={{ paddingHorizontal: 16, height: 40, borderRadius: 20, justifyContent: 'center', backgroundColor: theme.colors.primarySoft }}
    >
      <ThemedText style={{ fontWeight: '600', color: theme.colors.primaryInk }}>{label}</ThemedText>
    </Pressable>
  );
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: theme.colors.scrim }} onPress={onClose} />
      <View
        style={{
          backgroundColor: theme.colors.background,
          borderTopLeftRadius: theme.radius.sheet,
          borderTopRightRadius: theme.radius.sheet,
          padding: theme.spacing.lg,
          paddingBottom: insets.bottom + theme.spacing.lg,
          gap: theme.spacing.md,
        }}
      >
        <ThemedText variant="title" style={{ textAlign: 'center' }}>
          {fmt(t.feed.bulkDateTitle, { count })}
        </ThemedText>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm, justifyContent: 'center' }}>
          {chip(t.feed.today, today)}
          {chip(t.feed.yesterday, addDays(today, -1))}
        </View>
        <FormField
          label={t.feed.bulkDate}
          value={text}
          onChangeText={(v) => {
            setText(v);
            setError(false);
          }}
          placeholder="07.12.2026"
          keyboardType="numbers-and-punctuation"
          error={error ? t.period.rangeInvalid : null}
        />
        <Button
          title={t.period.apply}
          onPress={() => {
            const iso = parseRuDate(text);
            if (!iso) return setError(true);
            onPick(iso);
          }}
        />
      </View>
    </Modal>
  );
}

function Action({ icon, label, onPress, danger = false }: { icon: string; label: string; onPress: () => void; danger?: boolean }) {
  const theme = useTheme();
  const color = danger ? theme.colors.expense : theme.colors.primary;
  return (
    <Pressable onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 6 }}>
      <MaterialCommunityIcons name={icon as IconName} size={22} color={color} />
      <ThemedText style={{ fontSize: theme.fontSize.xs, fontWeight: '600', color }}>{label}</ThemedText>
    </Pressable>
  );
}

/** Bottom bar shown while operations are selected: change date, account, category, or delete. */
export function SelectionBar({ ids, onDone }: { ids: Set<string>; onDone: () => void }) {
  const theme = useTheme();
  const { txs, accounts, categories } = useFeedData();
  const [sheet, setSheet] = useState<'date' | 'account' | 'category' | null>(null);
  const selected = (txs ?? []).filter((x) => ids.has(x.id));
  const count = selected.length;
  const currency = commonCurrency(selected);
  const kind = commonCategoryKind(selected);
  const f = t.feed;

  async function apply(action: () => Promise<void>) {
    setSheet(null);
    await action();
    onDone();
  }

  function pickAccount() {
    if (!currency) return Alert.alert(f.bulkAccountTitle, f.bulkMixedCurrency);
    const options = accounts.filter((a) => !a.archived && a.currency === currency);
    if (options.length < 2) return Alert.alert(f.bulkAccountTitle, fmt(f.bulkNoAccounts, { currency }));
    setSheet('account');
  }

  function pickCategory() {
    if (!kind) return Alert.alert(f.bulkCategoryTitle, f.bulkMixedKinds);
    setSheet('category');
  }

  function remove() {
    Alert.alert(fmt(f.bulkDeleteConfirm, { count }), f.bulkDeleteText, [
      { text: t.common.cancel, style: 'cancel' },
      { text: t.common.delete, style: 'destructive', onPress: () => void apply(() => transactionsRepository.removeMany([...ids])) },
    ]);
  }

  return (
    <View
      style={{
        position: 'absolute',
        left: 12,
        right: 12,
        bottom: 12,
        borderRadius: theme.radius.lg,
        backgroundColor: theme.colors.surface,
        paddingHorizontal: theme.spacing.sm,
        paddingTop: theme.spacing.sm,
        paddingBottom: 4,
        elevation: 8,
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.spacing.sm }}>
        <ThemedText style={{ flex: 1, fontWeight: '600' }}>{fmt(f.selected, { count })}</ThemedText>
        <Pressable onPress={onDone} hitSlop={8}>
          <MaterialCommunityIcons name="close" size={22} color={theme.colors.textMuted} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row' }}>
        <Action icon="calendar-edit" label={f.bulkDate} onPress={() => count && setSheet('date')} />
        <Action icon="wallet-outline" label={f.bulkAccount} onPress={() => count && pickAccount()} />
        <Action icon="shape-outline" label={f.bulkCategory} onPress={() => count && pickCategory()} />
        <Action icon="trash-can-outline" label={f.bulkDelete} danger onPress={() => count && remove()} />
      </View>

      {sheet === 'date' && (
        <DateSheet
          count={count}
          onClose={() => setSheet(null)}
          onPick={(date) => void apply(() => transactionsRepository.updateMany([...ids], { date }))}
        />
      )}
      <PickerSheet
        visible={sheet === 'account'}
        title={f.bulkAccountTitle}
        items={accounts
          .filter((a) => !a.archived && a.currency === currency)
          .map((a) => ({ id: a.id, title: a.name, icon: a.icon, color: a.color }))}
        onClose={() => setSheet(null)}
        onPick={(accountId) => {
          const movable = movableTo(selected, accountId);
          const skipped = selected.filter((x) => x.type === 'transfer' && x.toAccountId === accountId).length;
          void apply(async () => {
            await transactionsRepository.updateMany(
              movable.map((x) => x.id),
              { accountId },
            );
            if (skipped) Alert.alert(f.bulkAccountTitle, fmt(f.bulkSkipped, { count: skipped }));
          });
        }}
      />
      <PickerSheet
        visible={sheet === 'category'}
        title={f.bulkCategoryTitle}
        items={categories
          .filter((c) => !c.archived && !c.parentId && c.kind === kind)
          .map((c) => ({ id: c.id, title: c.name, icon: c.icon, color: c.color }))}
        onClose={() => setSheet(null)}
        onPick={(categoryId) =>
          void apply(() => transactionsRepository.updateMany([...ids], { categoryId, subcategoryId: null }))
        }
      />
    </View>
  );
}
