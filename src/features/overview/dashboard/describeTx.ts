import type { Account, Category, Transaction } from '@/db/schema';
import { formatMoney, formatNumber, toMajor } from '@/domain/money';
import type { useTheme } from '@/theme';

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
