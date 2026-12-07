import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, EmptyState, IconBadge, PeriodSwitcher, ThemedText } from '@/components';
import { sumInCurrency } from '@/domain/accounts';
import { monthRange, progressPercent, type BudgetTarget } from '@/domain/budget';
import { formatMoney, type Minor } from '@/domain/money';
import { toIsoDate } from '@/domain/period';
import type { CategoryKind } from '@/domain/types';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { budgetsRepository } from '@/repositories/budgets';
import { categoriesRepository } from '@/repositories/categories';
import { useFilters } from '@/state/FiltersProvider';
import { useTheme } from '@/theme';
import { BudgetSheet } from './BudgetSheet';

/** Category totals for a whole month in the main currency (all accounts: the budget is shared). */
function useMonthTotals(kind: CategoryKind, month: string) {
  const main = useMainCurrency();
  const rates = useRates();
  const { data } = useDbQuery(
    () => categoriesRepository.totals(kind, { kind: 'month', ...monthRange(month) }, null),
    [kind, month],
  );
  return useMemo(() => {
    const m = new Map<string, Minor>();
    for (const r of data ?? []) {
      const { total } = sumInCurrency([{ amount: r.total, currency: r.currency }], main, rates);
      m.set(r.categoryId, (m.get(r.categoryId) ?? 0) + total);
    }
    return m;
  }, [data, main, rates]);
}

/** Row whose background fills as the plan is reached (prototype `.brow`). */
function BudgetRow({
  icon,
  color,
  name,
  done,
  plan,
  label,
  overspendIsBad,
  onPress,
}: {
  icon: string;
  color: string;
  name: string;
  done: Minor;
  plan: Minor;
  label: string;
  overspendIsBad: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const main = useMainCurrency();
  const over = overspendIsBad && plan > 0 && done > plan;
  const fill = over ? theme.colors.expense : color;
  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: theme.colors.border }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: theme.spacing.lg, paddingVertical: 10, minHeight: 62, overflow: 'hidden' }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 4,
          bottom: 4,
          width: `${progressPercent(done, plan)}%`,
          backgroundColor: fill,
          opacity: 0.18,
          borderTopRightRadius: 16,
          borderBottomRightRadius: 16,
        }}
      />
      <IconBadge icon={icon} color={color} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <ThemedText numberOfLines={1} style={{ fontWeight: '500' }}>
          {name}
        </ThemedText>
        <ThemedText numberOfLines={1} style={{ fontSize: theme.fontSize.sm, fontWeight: '600', color: over ? theme.colors.expense : color }}>
          {formatMoney(done, main)}
          {over ? ` · ${t.budget.exceeded}` : ''}
        </ThemedText>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <ThemedText style={{ fontWeight: '500', color: plan ? theme.colors.text : theme.colors.textMuted }}>
          {plan ? formatMoney(Math.max(plan - done, 0), main) : '—'}
        </ThemedText>
        <ThemedText variant="caption">
          {label} {plan ? formatMoney(plan, main) : t.budget.notSet}
        </ThemedText>
      </View>
    </Pressable>
  );
}

function SectionTitle({ title }: { title: string }) {
  const theme = useTheme();
  return (
    <ThemedText style={{ paddingHorizontal: 6, paddingTop: 14, paddingBottom: 6, fontWeight: '600', color: theme.colors.primary }}>
      {title}
    </ThemedText>
  );
}

interface Editing {
  target: BudgetTarget;
  title: string;
  caption: string;
  initial: Minor;
}

function monthName(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
}

export function BudgetView() {
  const theme = useTheme();
  const main = useMainCurrency();
  const rates = useRates();
  const { period } = useFilters();
  // The budget is monthly: take the month the selected period starts in (the current one for «всё время»).
  const month = (period.from ?? toIsoDate(new Date())).slice(0, 7);
  const [editing, setEditing] = useState<Editing | null>(null);

  const { data: expenseCats } = useDbQuery(() => categoriesRepository.listTopLevel('expense'));
  const { data: incomeCats } = useDbQuery(() => categoriesRepository.listTopLevel('income'));
  const { data: accounts } = useDbQuery(() => accountsRepository.listWithBalances());
  const { data: limits } = useDbQuery(() => budgetsRepository.limitsFor(month), [month]);
  const { data: inflow } = useDbQuery(() => budgetsRepository.savingsInflow(month), [month]);
  const spent = useMonthTotals('expense', month);
  const received = useMonthTotals('income', month);

  const savings = (accounts ?? []).filter((a) => a.type === 'savings' && !a.archived);
  const saved = useMemo(() => {
    const m = new Map<string, Minor>();
    for (const r of inflow ?? []) m.set(r.accountId, sumInCurrency([{ amount: r.total, currency: r.currency }], main, rates).total);
    return m;
  }, [inflow, main, rates]);

  if (!expenseCats || !incomeCats || !accounts || !limits) return <PeriodSwitcher />;

  const limit = (key: string) => limits.get(key) ?? 0;
  const budgetTotal = expenseCats.reduce((s, c) => s + limit(c.id), 0);
  const spentTotal = expenseCats.reduce((s, c) => s + (spent.get(c.id) ?? 0), 0);

  const edit = (target: BudgetTarget, title: string, caption: string, key: string) =>
    setEditing({ target, title, caption, initial: limit(key) });

  return (
    <View>
      <PeriodSwitcher />
      {period.kind !== 'month' && (
        <ThemedText variant="caption" style={{ textAlign: 'center', marginBottom: theme.spacing.sm }}>
          {fmt(t.budget.forMonth, { month: monthName(month) })}
        </ThemedText>
      )}

      {/* Summary: whole expense budget */}
      <Card style={{ paddingVertical: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.spacing.lg, paddingVertical: 12, minHeight: 70, overflow: 'hidden' }}>
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: 4,
              bottom: 4,
              width: `${budgetTotal ? Math.min(spentTotal / budgetTotal, 1) * 100 : 0}%`,
              backgroundColor: theme.colors.expense,
              opacity: 0.18,
              borderTopRightRadius: 16,
              borderBottomRightRadius: 16,
            }}
          />
          <View style={{ flex: 1 }}>
            <ThemedText style={{ fontSize: 17, fontWeight: '500' }}>{t.budget.expenses}</ThemedText>
            <ThemedText variant="caption">
              {t.budget.spent}{' '}
              <ThemedText style={{ fontSize: theme.fontSize.sm, fontWeight: '600', color: theme.colors.expense }}>
                {formatMoney(spentTotal, main)}
              </ThemedText>
            </ThemedText>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <ThemedText style={{ fontSize: theme.fontSize.lg, fontWeight: '600', color: theme.colors.expense }}>
              {formatMoney(Math.max(budgetTotal - spentTotal, 0), main)}
            </ThemedText>
            <ThemedText variant="caption">{fmt(t.budget.leftOf, { total: formatMoney(budgetTotal, main) })}</ThemedText>
          </View>
        </View>
      </Card>

      <Card>
        {expenseCats.length === 0 ? (
          <EmptyState compact icon="shape-outline" title={t.budget.noExpenseCategories} text={t.budget.noExpenseCategoriesText} />
        ) : (
          expenseCats.map((c) => (
            <BudgetRow
              key={c.id}
              icon={c.icon}
              color={c.color}
              name={c.name}
              done={spent.get(c.id) ?? 0}
              plan={limit(c.id)}
              label={t.budget.labelBudget}
              overspendIsBad
              onPress={() => edit({ categoryId: c.id }, c.name, t.budget.sheetTitle, c.id)}
            />
          ))
        )}
      </Card>

      <SectionTitle title={t.budget.savings} />
      <Card>
        {savings.length === 0 ? (
          <EmptyState
            compact
            icon="piggy-bank-outline"
            title={t.budget.noSavings}
            text={t.budget.noSavingsText}
            action={t.budget.addSavings}
            onAction={() => router.push({ pathname: '/account/[id]', params: { id: 'new' } })}
          />
        ) : (
          savings.map((a) => (
            <BudgetRow
              key={a.id}
              icon={a.icon}
              color={a.color}
              name={a.name}
              done={saved.get(a.id) ?? 0}
              plan={limit(`a:${a.id}`)}
              label={t.budget.labelPlan}
              overspendIsBad={false}
              onPress={() => edit({ accountId: a.id }, a.name, t.budget.sheetPlan, `a:${a.id}`)}
            />
          ))
        )}
      </Card>

      <SectionTitle title={t.budget.income} />
      <Card>
        {incomeCats.length === 0 ? (
          <EmptyState compact icon="cash-plus" title={t.budget.noIncomeCategories} text={t.budget.noIncomeCategoriesText} />
        ) : (
          incomeCats.map((c) => (
            <BudgetRow
              key={c.id}
              icon={c.icon}
              color={c.color}
              name={c.name}
              done={received.get(c.id) ?? 0}
              plan={limit(c.id)}
              label={t.budget.labelExpect}
              overspendIsBad={false}
              onPress={() => edit({ categoryId: c.id }, c.name, t.budget.sheetExpect, c.id)}
            />
          ))
        )}
      </Card>

      <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted, textAlign: 'center', paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.md }}>
        {t.budget.hint}
      </ThemedText>

      {editing && (
        <BudgetSheet
          title={editing.title}
          caption={editing.caption}
          initial={editing.initial}
          currency={main}
          onClose={() => setEditing(null)}
          onSave={(amount) => {
            void budgetsRepository.setLimit(month, editing.target, amount);
            setEditing(null);
          }}
        />
      )}
    </View>
  );
}
