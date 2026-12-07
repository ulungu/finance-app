import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Alert, View } from 'react-native';

import { IconBadge, ListRow, ThemedText, type IconName } from '@/components';
import type { Account, Category, Debt, Transaction } from '@/db/schema';
import { formatMoney } from '@/domain/money';
import { fmt, t } from '@/i18n';
import { transactionsRepository } from '@/repositories/transactions';
import { useTheme } from '@/theme';
import { isSelectable } from '@/domain/bulk';

export interface Selection {
  active: boolean;
  ids: Set<string>;
  toggle: (id: string) => void;
}

export function TransactionRow({
  tx,
  accountById,
  categoryById,
  debtById,
  selection,
}: {
  tx: Transaction;
  accountById: Map<string, Account>;
  categoryById: Map<string, Category>;
  debtById: Map<string, Debt>;
  /** Multi-select: long press starts it, then taps toggle rows. */
  selection?: Selection;
}) {
  const theme = useTheme();
  const account = accountById.get(tx.accountId);
  const accountName = account?.name ?? t.feed.deletedAccount;
  let icon: string;
  let color: string;
  let title: string;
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
    title = key ? fmt(t.feed[key], { name: debt!.person }) : t.feed.debtUnknown;
    amountColor = theme.colors.debt;
    sign = tx.type === 'debt_in' ? '+' : '−';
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
    title = `${accountName} → ${to?.name ?? t.feed.deletedAccount}`;
    amountColor = theme.colors.transfer;
  } else {
    const c = tx.categoryId ? categoryById.get(tx.categoryId) : undefined;
    icon = c?.icon ?? 'help-circle-outline';
    color = c?.color ?? theme.colors.transfer;
    title = c?.name ?? t.feed.deletedCategory;
    amountColor = tx.type === 'expense' ? theme.colors.expense : theme.colors.income;
    sign = tx.type === 'expense' ? '−' : '+';
  }

  const sub = tx.subcategoryId ? categoryById.get(tx.subcategoryId)?.name : undefined;
  const details = [sub, tx.note].filter(Boolean).join(' · ');
  const muted = { fontSize: theme.fontSize.sm, color: theme.colors.textMuted };
  const subtitle = (
    <View style={{ marginTop: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <MaterialCommunityIcons name={(account?.icon ?? 'wallet-outline') as IconName} size={14} color={theme.colors.textMuted} />
        <ThemedText numberOfLines={1} style={muted}>
          {accountName}
        </ThemedText>
      </View>
      {details ? (
        <ThemedText numberOfLines={1} style={[muted, { fontStyle: 'italic' }]}>
          {details}
        </ThemedText>
      ) : null}
    </View>
  );
  const toAccount = tx.toAccountId ? accountById.get(tx.toAccountId) : undefined;
  const crossCurrency = tx.type === 'transfer' && toAccount && toAccount.currency !== tx.currency && tx.toAmount != null;

  const selectable = isSelectable(tx);
  const selecting = Boolean(selection?.active);
  const checked = Boolean(selection?.ids.has(tx.id));

  return (
    <ListRow
      highlighted={checked}
      onLongPress={selectable && selection ? () => selection.toggle(tx.id) : undefined}
      left={
        checked ? (
          <IconBadge icon="check" color={theme.colors.primary} />
        ) : (
          <View style={{ opacity: selecting && !selectable ? 0.4 : 1 }}>
            <IconBadge icon={icon} color={color} />
          </View>
        )
      }
      title={title}
      subtitle={subtitle}
      onPress={() => {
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
        router.push({ pathname: '/transaction/new', params: { id: tx.id } });
      }}
      right={
        <View style={{ alignItems: 'flex-end' }}>
          <ThemedText style={{ color: amountColor, fontWeight: '500' }}>
            {sign}
            {formatMoney(tx.amount, tx.currency)}
          </ThemedText>
          {crossCurrency && (
            <ThemedText variant="caption">+{formatMoney(tx.toAmount!, toAccount.currency)}</ThemedText>
          )}
        </View>
      }
    />
  );
}
