import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, Donut, EmptyState, IconBadge, PeriodSwitcher, ThemedText } from '@/components';
import { formatMoney } from '@/domain/money';
import { computeOverview, type OverviewKind } from '@/domain/overview';
import { useMainCurrency, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { monthOf, toIsoDate } from '@/domain/period';
import { monthName } from '../budget/BudgetView';
import { useFilters } from '@/state/FiltersProvider';
import { useTheme } from '@/theme';
import { useFeedData } from '../transactions/useFeedData';
import { BudgetSummary } from '../budget/BudgetSummary';
import { BarChart } from './BarChart';

const TOP_COLLAPSED = 3;

export function OverviewView() {
  const theme = useTheme();
  const main = useMainCurrency();
  const rates = useRates();
  const { period } = useFilters();
  const { txs, categoryById } = useFeedData();
  const [kind, setKind] = useState<OverviewKind>('expense');
  const [more, setMore] = useState(false);

  const o = useMemo(() => computeOverview(txs ?? [], kind, period, main, rates), [txs, kind, period, main, rates]);
  const colorOf = (id: string) => categoryById.get(id)?.color ?? theme.colors.transfer;
  const kindColor = kind === 'expense' ? theme.colors.expense : theme.colors.income;
  const top = more ? o.top : o.top.slice(0, TOP_COLLAPSED);
  // Budgets are monthly: the month the selected period starts in (the current one for «всё время»).
  const month = monthOf(period.from ?? toIsoDate(new Date()));

  const tile = (k: OverviewKind, label: string, value: number, color: string, soft: string) => (
    <Pressable
      onPress={() => setKind(k)}
      style={{
        flex: 1,
        padding: theme.spacing.md,
        borderRadius: theme.radius.lg,
        backgroundColor: kind === k ? soft : theme.colors.surface,
        borderWidth: 2,
        borderColor: kind === k ? color : 'transparent',
      }}
    >
      <ThemedText variant="caption">{label}</ThemedText>
      <ThemedText style={{ color, fontWeight: theme.fontWeight.bold, fontSize: theme.fontSize.lg }}>
        {formatMoney(value, main)}
      </ThemedText>
    </Pressable>
  );

  return (
    <View>
      <PeriodSwitcher />

      <Card style={{ flexDirection: 'row', alignItems: 'center', padding: theme.spacing.lg }}>
        <View style={{ flex: 1 }}>
          <ThemedText variant="caption">{t.overview.balance}</ThemedText>
          <ThemedText variant="title" style={{ color: o.balance < 0 ? theme.colors.expense : theme.colors.text }}>
            {formatMoney(o.balance, main)}
          </ThemedText>
          <ThemedText variant="caption">{t.overview.kept}</ThemedText>
        </View>
        <Donut size={60} stroke={6} segments={[{ value: o.keptPercent ?? 0, color: theme.colors.income }, { value: 100 - (o.keptPercent ?? 0), color: 'transparent' }]}>
          <ThemedText style={{ fontSize: theme.fontSize.sm, fontWeight: theme.fontWeight.bold }}>
            {o.keptPercent == null ? '—' : `${o.keptPercent}%`}
          </ThemedText>
        </Donut>
      </Card>

      <View style={{ flexDirection: 'row', gap: theme.spacing.md, marginBottom: theme.spacing.md }}>
        {tile('expense', t.categories.expense, o.expense, theme.colors.expense, theme.colors.expenseSoft)}
        {tile('income', t.categories.income, o.income, theme.colors.income, theme.colors.incomeSoft)}
      </View>

      <Card style={{ padding: theme.spacing.lg }}>
        <BarChart buckets={o.buckets} colorOf={colorOf} />
        <View style={{ flexDirection: 'row', marginTop: theme.spacing.lg }}>
          {[
            [t.overview.avgDay, o.avgDay],
            [o.byMonth ? t.overview.avgMonth : t.overview.today, o.secondary],
            [t.overview.avgWeek, o.avgWeek],
          ].map(([label, value]) => (
            <View key={label as string} style={{ flex: 1, alignItems: 'center' }}>
              <ThemedText variant="caption">{label as string}</ThemedText>
              <ThemedText style={{ fontWeight: theme.fontWeight.medium }}>{formatMoney(value as number)}</ThemedText>
            </View>
          ))}
        </View>
      </Card>

      {o.top.length === 0 ? (
        <EmptyState compact icon="chart-bar" title={t.overview.emptyTitle} text={t.overview.empty} />
      ) : (
        <Card style={{ paddingVertical: theme.spacing.sm }}>
          {top.map((row) => {
            const c = categoryById.get(row.categoryId);
            const color = c?.color ?? theme.colors.transfer;
            return (
              <View
                key={row.categoryId}
                style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm }}
              >
                <IconBadge icon={c?.icon ?? 'help-circle-outline'} color={color} size={36} />
                <View style={{ flex: 1, gap: theme.spacing.xs }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <ThemedText numberOfLines={1} style={{ flex: 1 }}>{c?.name ?? t.overview.noCategory}</ThemedText>
                    <ThemedText style={{ color: kindColor }}>{formatMoney(row.value, main)}</ThemedText>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
                    <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: theme.colors.border, overflow: 'hidden' }}>
                      <View style={{ width: `${row.share * 100}%`, height: 6, backgroundColor: color }} />
                    </View>
                    <ThemedText variant="caption" style={{ width: 40, textAlign: 'right' }}>
                      {Math.round(row.share * 100)}%
                    </ThemedText>
                  </View>
                </View>
              </View>
            );
          })}
          {o.top.length > TOP_COLLAPSED && (
            <Pressable onPress={() => setMore((v) => !v)} style={{ padding: theme.spacing.md, alignItems: 'center' }}>
              <ThemedText style={{ color: theme.colors.primary }}>{more ? t.overview.less : t.overview.more}</ThemedText>
            </Pressable>
          )}
        </Card>
      )}

      <BudgetSummary month={month} title={fmt(t.budget.summaryTitle, { month: monthName(month) })} />
    </View>
  );
}
