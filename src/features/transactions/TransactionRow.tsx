import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';

import { lineIcon, ThemedText } from '@/components';
import type { Account, Category, Debt, Transaction } from '@/db/schema';
import { isSelectable } from '@/domain/bulk';
import { formatMoney, formatNumber, toMajor } from '@/domain/money';
import { fmt, t } from '@/i18n';
import { transactionsRepository } from '@/repositories/transactions';
import { openEntry } from '@/state/entryModal';
import { useTheme, withAlpha } from '@/theme';

export interface Selection {
  active: boolean;
  ids: Set<string>;
  toggle: (id: string) => void;
}

/**
 * One operation of the feed (style Б): tinted icon square, category and note, amount with the account under it.
 * `wide` lays the same data out in columns for the desktop window.
 */
export function TransactionRow({
  tx,
  accountById,
  categoryById,
  debtById,
  selection,
  wide = false,
}: {
  tx: Transaction;
  accountById: Map<string, Account>;
  categoryById: Map<string, Category>;
  debtById: Map<string, Debt>;
  /** Multi-select: long press starts it, then taps toggle rows. */
  selection?: Selection;
  wide?: boolean;
}) {
  const theme = useTheme();
  const account = accountById.get(tx.accountId);
  const accountName = account?.name ?? t.feed.deletedAccount;
  let icon: string;
  let color: string;
  let title: string;
  let note = tx.note ?? '';
  let amountColor: string;
  let sign = '';

  const debt = tx.debtId ? debtById.get(tx.debtId) : undefined;

  if (tx.type === 'debt_in' || tx.type === 'debt_out') {
    const lent = debt?.direction === 'owed_to_me';
    const key = !debt
      ? null
      : lent
        ? tx.type === 'debt_out' ? 'debtLent' : 'debtLentBack'
        : tx.type === 'debt_in' ? 'debtBorrowed' : 'debtBorrowedBack';
    icon = 'handshake-outline';
    color = theme.colors.debt;
    title = key ? fmt(t.feed[key], { name: '' }).replace(/:\s*$/, '') : t.feed.debtUnknown;
    note = [debt?.person, tx.note].filter(Boolean).join(', ');
    amountColor = theme.colors.debt;
  } else if (tx.type === 'adjust_in' || tx.type === 'adjust_out') {
    icon = 'scale-balance';
    color = theme.colors.transfer;
    title = t.feed.adjustment;
    amountColor = theme.colors.textMuted;
    sign = tx.type === 'adjust_in' ? '+' : '−';
  } else if (tx.type === 'transfer') {
    const to = tx.toAccountId ? accountById.get(tx.toAccountId) : undefined;
    icon = 'swap-horizontal';
    color = theme.colors.transfer;
    title = t.feed.transfer;
    note = [fmt(t.feed.transferRoute, { from: accountName, to: to?.name ?? t.feed.deletedAccount }), tx.note].filter(Boolean).join(' · ');
    amountColor = theme.colors.textMuted;
  } else {
    const c = tx.categoryId ? categoryById.get(tx.categoryId) : undefined;
    icon = c?.icon ?? 'help-circle-outline';
    color = theme.cat(c?.color ?? theme.colors.transfer);
    title = c?.name ?? t.feed.deletedCategory;
    amountColor = tx.type === 'expense' ? theme.colors.expense : theme.colors.income;
    sign = tx.type === 'expense' ? '−' : '+';
    const sub = tx.subcategoryId ? categoryById.get(tx.subcategoryId)?.name : undefined;
    note = [sub, tx.note].filter(Boolean).join(', ');
  }

  const toAccount = tx.toAccountId ? accountById.get(tx.toAccountId) : undefined;
  const crossCurrency = tx.type === 'transfer' && toAccount && toAccount.currency !== tx.currency && tx.toAmount != null;
  const amountText = sign + (tx.currency === 'PRB' ? formatNumber(toMajor(tx.amount)) : formatMoney(tx.amount, tx.currency));

  const selectable = isSelectable(tx);
  const selecting = Boolean(selection?.active);
  const checked = Boolean(selection?.ids.has(tx.id));

  function open() {
    if (selecting) {
      if (selectable) selection!.toggle(tx.id);
      return;
    }
    if (tx.debtId) return router.push({ pathname: '/debt/[id]', params: { id: tx.debtId } });
    if (tx.type === 'adjust_in' || tx.type === 'adjust_out') {
      return Alert.alert(t.feed.adjustment, t.feed.adjustmentHint, [
        { text: t.common.cancel, style: 'cancel' },
        { text: t.feed.adjustmentOpenAccount, onPress: () => router.push({ pathname: '/account/[id]', params: { id: tx.accountId } }) },
        { text: t.feed.adjustmentDelete, style: 'destructive', onPress: () => void transactionsRepository.remove(tx.id) },
      ]);
    }
    // Wide web window: the same compact window as «+ Операция», not a page of its own.
    if (wide) return openEntry({ id: tx.id });
    router.push({ pathname: '/transaction/new', params: { id: tx.id } });
  }

  const badgeSize = wide ? 36 : 40;
  const badge = (
    <View
      style={{
        width: badgeSize,
        height: badgeSize,
        borderRadius: wide ? 12 : 13,
        backgroundColor: checked ? theme.colors.primary : withAlpha(color, theme.dark ? 0.2 : 0.14),
        alignItems: 'center',
        justifyContent: 'center',
        opacity: selecting && !selectable ? 0.4 : 1,
      }}
    >
      <MaterialCommunityIcons
        name={checked ? 'check' : lineIcon(icon)}
        size={wide ? 18 : 20}
        color={checked ? theme.colors.onPrimary : color}
      />
    </View>
  );
  const muted = { fontSize: 13, color: theme.colors.textMuted };

  return (
    <Pressable
      onPress={open}
      onLongPress={selectable && selection ? () => selection.toggle(tx.id) : undefined}
      accessibilityRole="button"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: wide ? 14 : 12,
        paddingVertical: wide ? 6 : 7,
        minHeight: wide ? 48 : 54,
        borderRadius: 12,
        backgroundColor: checked ? theme.colors.primarySoft : undefined,
      }}
    >
      {badge}
      {wide ? (
        <>
          <ThemedText numberOfLines={1} style={{ flex: 1, minWidth: 110, fontSize: 15, fontWeight: '500' }}>{title}</ThemedText>
          <ThemedText numberOfLines={1} style={{ flex: 1.6, minWidth: 120, fontSize: 14, color: theme.colors.textMuted }}>{note}</ThemedText>
          <ThemedText numberOfLines={1} style={{ width: 90, fontSize: 14, color: theme.colors.textMuted }}>{accountName}</ThemedText>
          <ThemedText numberOfLines={1} style={{ width: 110, textAlign: 'right', fontSize: 15, fontWeight: '600', color: amountColor }}>{amountText}</ThemedText>
        </>
      ) : (
        <>
          <View style={{ flex: 1, minWidth: 0 }}>
            <ThemedText numberOfLines={1} style={{ fontSize: 15, fontWeight: '500' }}>{title}</ThemedText>
            {note ? <ThemedText numberOfLines={1} style={muted}>{note}</ThemedText> : null}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <ThemedText style={{ fontSize: 15, fontWeight: '600', color: amountColor }}>{amountText}</ThemedText>
            <ThemedText numberOfLines={1} style={{ fontSize: 12, color: theme.colors.textMuted }}>
              {crossCurrency ? `+${formatMoney(tx.toAmount!, toAccount.currency)}` : accountName}
            </ThemedText>
          </View>
        </>
      )}
    </Pressable>
  );
}
