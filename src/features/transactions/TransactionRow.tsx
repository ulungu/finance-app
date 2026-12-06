import { router } from 'expo-router';
import { View } from 'react-native';

import { IconBadge, ListRow, ThemedText } from '@/components';
import type { Account, Category, Transaction } from '@/db/schema';
import { formatMoney } from '@/domain/money';
import { t } from '@/i18n';
import { useTheme } from '@/theme';

export function TransactionRow({
  tx,
  accountById,
  categoryById,
}: {
  tx: Transaction;
  accountById: Map<string, Account>;
  categoryById: Map<string, Category>;
}) {
  const theme = useTheme();
  const account = accountById.get(tx.accountId);
  const accountName = account?.name ?? t.feed.deletedAccount;
  let icon: string;
  let color: string;
  let title: string;
  let amountColor: string;
  let sign = '';

  if (tx.type === 'transfer') {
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
  const subtitle = tx.type === 'transfer' ? details || undefined : [accountName, details].filter(Boolean).join(' · ');
  const toAccount = tx.toAccountId ? accountById.get(tx.toAccountId) : undefined;
  const crossCurrency = tx.type === 'transfer' && toAccount && toAccount.currency !== tx.currency && tx.toAmount != null;

  return (
    <ListRow
      left={<IconBadge icon={icon} color={color} />}
      title={title}
      subtitle={subtitle}
      onPress={() => router.push({ pathname: '/transaction/new', params: { id: tx.id } })}
      right={
        <View style={{ alignItems: 'flex-end' }}>
          <ThemedText style={{ color: amountColor, fontWeight: theme.fontWeight.medium }}>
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
