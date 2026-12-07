import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';

import { IconBadge, ListRow, ThemedText, type IconName } from '@/components';
import type { Account, Category, Debt, Transaction } from '@/db/schema';
import { formatMoney } from '@/domain/money';
import { fmt, t } from '@/i18n';
import { useTheme } from '@/theme';

export function TransactionRow({
  tx,
  accountById,
  categoryById,
  debtById,
}: {
  tx: Transaction;
  accountById: Map<string, Account>;
  categoryById: Map<string, Category>;
  debtById: Map<string, Debt>;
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

  return (
    <ListRow
      left={<IconBadge icon={icon} color={color} />}
      title={title}
      subtitle={subtitle}
      onPress={() =>
        tx.debtId
          ? router.push({ pathname: '/debt/[id]', params: { id: tx.debtId } })
          : router.push({ pathname: '/transaction/new', params: { id: tx.id } })
      }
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
