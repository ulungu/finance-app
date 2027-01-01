import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Card, ThemedText } from '@/components';
import { formatMoney } from '@/domain/money';
import { useDbQuery, useMainCurrency } from '@/hooks';
import { fmt, t } from '@/i18n';
import { budgetsRepository } from '@/repositories/budgets';
import { categoriesRepository } from '@/repositories/categories';
import { useTheme } from '@/theme';
import { useMonthTotals } from './useMonthTotals';

/** Compact budget card for the bottom of «Обзор»: spent of the month's limits and the categories over budget. */
export function BudgetSummary({ month, title }: { month: string; title: string }) {
  const theme = useTheme();
  const main = useMainCurrency();
  const { data: cats } = useDbQuery(() => categoriesRepository.listTopLevel('expense'));
  const { data: limits } = useDbQuery(() => budgetsRepository.limitsFor(month), [month]);
  const spent = useMonthTotals('expense', month);
  if (!cats || !limits) return null;

  const withBudget = cats.filter((c) => (limits.get(c.id) ?? 0) > 0);
  const total = withBudget.reduce((s, c) => s + (limits.get(c.id) ?? 0), 0);
  const used = withBudget.reduce((s, c) => s + (spent.get(c.id) ?? 0), 0);
  const over = withBudget.filter((c) => (spent.get(c.id) ?? 0) > (limits.get(c.id) ?? 0));
  const pct = total > 0 ? Math.min(used / total, 1) * 100 : 0;
  const exceeded = total > 0 && used > total;

  return (
    <Pressable onPress={() => router.push('/budget')}>
      <Card style={{ paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.lg, gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <ThemedText style={{ fontWeight: '600' }}>{title}</ThemedText>
          <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.textMuted} />
        </View>
        {total === 0 ? (
          <ThemedText variant="caption">{t.budget.summaryEmpty}</ThemedText>
        ) : (
          <>
            {/* Two lines: «потрачено X из Y», then «осталось Z», so nothing is cut on a narrow phone. */}
            <View style={{ gap: 2 }}>
              <ThemedText variant="caption">
                {t.budget.spent}{' '}
                <ThemedText style={{ fontSize: theme.fontSize.sm, fontWeight: '600', color: theme.colors.expense }}>{formatMoney(used, main)}</ThemedText>
                {' '}{fmt(t.budget.ofTotal, { total: formatMoney(total, main) })}
              </ThemedText>
              <ThemedText style={{ fontWeight: '600', color: exceeded ? theme.colors.expense : theme.colors.text }}>
                {exceeded ? fmt(t.budget.overBy, { amount: formatMoney(used - total, main) }) : fmt(t.budget.left, { amount: formatMoney(total - used, main) })}
              </ThemedText>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.colors.muted, overflow: 'hidden' }}>
              <View style={{ width: `${pct}%`, height: 8, borderRadius: 4, backgroundColor: exceeded ? theme.colors.expense : theme.colors.primary }} />
            </View>
            {over.length > 0 && (
              <ThemedText variant="caption" style={{ color: theme.colors.expense }}>
                {fmt(t.budget.overCategories, { list: over.map((c) => c.name).join(', ') })}
              </ThemedText>
            )}
          </>
        )}
      </Card>
    </Pressable>
  );
}
