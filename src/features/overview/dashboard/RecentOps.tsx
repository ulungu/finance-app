import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ThemedText } from '@/components';
import type { Account, Category, Transaction } from '@/db/schema';
import { formatMoney, formatNumber, toMajor } from '@/domain/money';
import { useMoneyMask } from '@/state/LockProvider';
import { openEntry } from '@/state/entryModal';
import { useTheme } from '@/theme';
import { Panel } from './Panel';

/** What a feed row shows for an operation: colour, title, note, signed amount and its colour. */
export function describeTx(
  tx: Transaction,
  categoryById: Map<string, Category>,
  accountById: Map<string, Account>,
  theme: ReturnType<typeof useTheme>,
): { color: string; title: string; note: string; amount: string; amountColor: string } {
  const amountText = (sign: string) => sign + (tx.currency === 'PRB' ? formatNumber(toMajor(tx.amount)) : formatMoney(tx.amount, tx.currency));
  const acc = accountById.get(tx.accountId)?.name ?? 'Удалённый счёт';
  if (tx.type === 'transfer') {
    const to = tx.toAccountId ? accountById.get(tx.toAccountId)?.name ?? 'Удалённый счёт' : '';
    return { color: theme.colors.transfer, title: 'Перевод', note: [`${acc} → ${to}`, tx.note].filter(Boolean).join(' · '), amount: amountText(''), amountColor: theme.colors.textMuted };
  }
  if (tx.type === 'expense' || tx.type === 'income') {
    const c = tx.categoryId ? categoryById.get(tx.categoryId) : undefined;
    const sub = tx.subcategoryId ? categoryById.get(tx.subcategoryId)?.name : undefined;
    return {
      color: theme.cat(c?.color ?? theme.colors.transfer),
      title: c?.name ?? 'Удалённая категория',
      note: [sub, tx.note].filter(Boolean).join(', '),
      amount: amountText(tx.type === 'expense' ? '−' : '+'),
      amountColor: tx.type === 'income' ? theme.colors.income : theme.colors.text,
    };
  }
  if (tx.type === 'adjust_in' || tx.type === 'adjust_out')
    return { color: theme.colors.transfer, title: 'Корректировка', note: acc, amount: amountText(tx.type === 'adjust_in' ? '+' : '−'), amountColor: theme.colors.textMuted };
  return { color: theme.colors.debt, title: 'Долг', note: tx.note ?? acc, amount: amountText(tx.type === 'debt_in' ? '+' : '−'), amountColor: theme.colors.debt };
}

/** Last operations of the period with a link to the whole feed. */
export function RecentOps({ items, categoryById, accountById }: { items: Transaction[]; categoryById: Map<string, Category>; accountById: Map<string, Account> }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  return (
    <Panel title="Последние операции" style={{ flex: 1 }}>
      <View>
        {items.length === 0 && <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>В этом периоде операций нет.</ThemedText>}
        {items.map((tx) => {
          const d = describeTx(tx, categoryById, accountById, theme);
          const editable = tx.type === 'expense' || tx.type === 'income' || tx.type === 'transfer';
          return (
            <Pressable
              key={tx.id}
              disabled={!editable}
              onPress={() => openEntry({ id: tx.id })}
              accessibilityRole="button"
              style={({ hovered }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingVertical: 10,
                paddingHorizontal: 6,
                marginHorizontal: -6,
                borderRadius: 10,
                borderTopWidth: 1,
                borderTopColor: theme.colors.surface2,
                backgroundColor: hovered && editable ? theme.colors.background : undefined,
              })}
            >
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: d.color }} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText numberOfLines={1} style={{ fontSize: 14 }}>{d.title}</ThemedText>
                {d.note ? <ThemedText numberOfLines={1} style={{ fontSize: 12, color: theme.colors.textMuted }}>{d.note}</ThemedText> : null}
              </View>
              <ThemedText style={{ fontSize: 15, fontWeight: '600', color: d.amountColor, fontVariant: ['tabular-nums'] }}>{mask(d.amount, tx.type === 'income')}</ThemedText>
            </Pressable>
          );
        })}
      </View>
      <Pressable onPress={() => router.navigate('/transactions')} accessibilityRole="link" style={{ alignSelf: 'flex-start' }}>
        <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.primary }}>Все операции</ThemedText>
      </Pressable>
    </Panel>
  );
}
