import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, Donut, EmptyState, LockedRingCenter, PeriodSwitcher, ThemedText, lineIcon } from '@/components';
import { formatMoney, formatNumber, toMajor } from '@/domain/money';
import { computeOverview, type OverviewKind } from '@/domain/overview';
import type { Category } from '@/db/schema';
import { CategoryActionsSheet } from '@/features/categories/CategoryActionsSheet';
import { useMainCurrency, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { monthOf, toIsoDate } from '@/domain/period';
import { monthName } from '../budget/BudgetView';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { useFeedData } from '../transactions/useFeedData';
import { BudgetSummary } from '../budget/BudgetSummary';
import { AppCharts } from './AppCharts';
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
  const [details, setDetails] = useState<Category | null>(null);
  const { mask, hidden } = useMoneyMask();
  // The closed lock hides incomes: the income tab's figures and «осталось» (income minus spending).
  const mi = (text: string) => mask(text, kind === 'income');

  const o = useMemo(() => computeOverview(txs ?? [], kind, period, main, rates), [txs, kind, period, main, rates]);
  const colorOf = (id: string) => theme.cat(categoryById.get(id)?.color ?? theme.colors.transfer);
  const top = more ? o.top : o.top.slice(0, TOP_COLLAPSED);
  // Budgets are monthly: the month the selected period starts in (the current one for «всё время»).
  const month = monthOf(period.from ?? toIsoDate(new Date()));

  const tile = (k: OverviewKind, label: string, value: number, color: string) => (
    <Pressable
      onPress={() => setKind(k)}
      accessibilityRole="tab"
      accessibilityState={{ selected: kind === k }}
      style={{
        flex: 1,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 18,
        backgroundColor: kind === k ? theme.colors.surface : 'transparent',
      }}
    >
      <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{label}</ThemedText>
      <ThemedText numberOfLines={1} style={{ color, fontWeight: '600', fontSize: 18 }}>
        {mask((k === 'expense' ? '−' : '+') + formatNumber(toMajor(value)), k === 'income')}
      </ThemedText>
    </Pressable>
  );

  return (
    <View>
      <PeriodSwitcher />

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
        <Donut
          size={64}
          stroke={8}
          segments={
            hidden
              ? []
              : [
                  { value: Math.max(o.keptPercent ?? 0, 0), color: theme.colors.income },
                  { value: 100 - Math.max(o.keptPercent ?? 0, 0), color: theme.colors.surface2 },
                ]
          }
        >
          {hidden ? (
            <LockedRingCenter size={34} />
          ) : (
            <ThemedText style={{ fontSize: 13, fontWeight: '600' }}>{o.keptPercent == null ? '—' : `${o.keptPercent} %`}</ThemedText>
          )}
        </Donut>
        <View style={{ flex: 1 }}>
          <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{t.overview.kept}</ThemedText>
          <ThemedText style={{ fontSize: 24, fontWeight: '600', color: o.balance < 0 ? theme.colors.expense : theme.colors.text }}>
            {mask(formatNumber(toMajor(o.balance)))}
            <ThemedText style={{ fontSize: 14, fontWeight: '500', color: theme.colors.textMuted }}> {main}</ThemedText>
          </ThemedText>
        </View>
      </Card>

      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4, padding: 3, borderRadius: 20, backgroundColor: theme.colors.surface2, marginBottom: 10 }}>
        {tile('expense', t.categories.expense, o.expense, theme.colors.expense)}
        {tile('income', t.categories.income, o.income, theme.colors.income)}
      </View>

      <Card style={{ padding: theme.spacing.lg }}>
        <BarChart buckets={o.buckets} colorOf={colorOf} mask={mi} />
        <View style={{ flexDirection: 'row', marginTop: theme.spacing.lg }}>
          {[
            [t.overview.avgDay, o.avgDay],
            [o.byMonth ? t.overview.avgMonth : t.overview.today, o.secondary],
            [t.overview.avgWeek, o.avgWeek],
          ].map(([label, value]) => (
            <View key={label as string} style={{ flex: 1, alignItems: 'center' }}>
              <ThemedText variant="caption">{label as string}</ThemedText>
              <ThemedText style={{ fontWeight: theme.fontWeight.medium }}>{mi(formatMoney(value as number))}</ThemedText>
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
            const color = theme.cat(c?.color ?? theme.colors.transfer);
            return (
              <Pressable
                key={row.categoryId}
                onLongPress={c ? () => setDetails(c) : undefined}
                style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm }}
              >
                <MaterialCommunityIcons name={lineIcon(c?.icon ?? 'help-circle-outline')} size={20} color={color} />
                <View style={{ flex: 1, gap: theme.spacing.xs }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <ThemedText numberOfLines={1} style={{ flex: 1 }}>{c?.name ?? t.overview.noCategory}</ThemedText>
                    <ThemedText style={{ fontWeight: '600' }}>{mi(formatMoney(row.value, main))}</ThemedText>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
                    <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: theme.colors.surface2, overflow: 'hidden' }}>
                      <View style={{ width: `${row.share * 100}%`, height: 6, backgroundColor: color }} />
                    </View>
                    <ThemedText variant="caption" style={{ width: 40, textAlign: 'right' }}>
                      {Math.round(row.share * 100)}%
                    </ThemedText>
                  </View>
                </View>
              </Pressable>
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

      <AppCharts />

      {details && (
        <CategoryActionsSheet
          category={details}
          periodTotal={details.kind === 'income' ? o.income : o.expense}
          actions="quick"
          onClose={() => setDetails(null)}
        />
      )}
    </View>
  );
}
