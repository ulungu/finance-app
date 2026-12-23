import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMoneyMask } from '@/state/LockProvider';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, EmptyState, PeriodSwitcher, SegmentedControl, ThemedText, lineIcon } from '@/components';
import { sumInCurrency } from '@/domain/accounts';
import { budgetTotals, progressPercent, type BudgetTarget } from '@/domain/budget';
import { formatMoneyWhole, type Minor } from '@/domain/money';
import { monthOf, monthRange, toIsoDate } from '@/domain/period';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import type { Category } from '@/db/schema';
import { CategoryActionsSheet } from '@/features/categories/CategoryActionsSheet';
import { budgetsRepository } from '@/repositories/budgets';
import { categoriesRepository } from '@/repositories/categories';
import { useFilters } from '@/state/FiltersProvider';
import { useTheme, withAlpha } from '@/theme';
import { monthShare } from '@/domain/analytics';
import { useIsWide } from '@/hooks/useIsWide';
import { BudgetBoard } from './BudgetBoard';
import { WebPeriodBar, WebSegmented } from '@/components/PeriodSwitcher';
import { BudgetSheet } from './BudgetSheet';
import { useMonthTotals } from './useMonthTotals';

/** Budget row (style Б): its own rounded strip, filled from the left as the plan is reached. */
function BudgetRow({
  icon,
  color,
  name,
  done,
  plan,
  overspendIsBad,
  setLabel,
  onPress,
  onLongPress,
  m,
}: {
  icon: string;
  color: string;
  name: string;
  done: Minor;
  plan: Minor;
  overspendIsBad: boolean;
  setLabel: string;
  onPress: () => void;
  onLongPress?: () => void;
  /** Dots while the lock is closed (incomes only). */
  m: (text: string) => string;
}) {
  const theme = useTheme();
  const shown = theme.cat(color);
  const none = plan === 0;
  const over = plan > 0 && done > plan;
  const bad = over && overspendIsBad;
  const note = none
    ? setLabel
    : over
      ? overspendIsBad
        ? fmt(t.budget.rowOver, { amount: m(formatMoneyWhole(done - plan)) })
        : t.budget.rowDone
      : fmt(t.budget.rowLeft, { amount: m(formatMoneyWhole(plan - done)) });
  const noteColor = none ? theme.colors.primary : bad ? theme.colors.expense : theme.colors.textMuted;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 18,
        backgroundColor: theme.colors.surface,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: `${none ? 0 : progressPercent(done, plan)}%`,
          backgroundColor: bad ? theme.colors.expenseSoft : withAlpha(shown, theme.dark ? 0.22 : 0.15),
        }}
      />
      <View style={{ width: 24, alignItems: 'center' }}>
        <MaterialCommunityIcons name={lineIcon(icon)} size={22} color={shown} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <ThemedText numberOfLines={1} style={{ fontSize: 15, fontWeight: '500' }}>
          {name}
        </ThemedText>
        <ThemedText numberOfLines={1} style={{ fontSize: 12, color: noteColor, fontWeight: none || bad ? '600' : '400' }}>
          {note}
        </ThemedText>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <ThemedText style={{ fontSize: 15, fontWeight: '600' }}>{m(formatMoneyWhole(done))}</ThemedText>
        <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>
          {none ? t.budget.noPlan : fmt(t.budget.of, { amount: m(formatMoneyWhole(plan)) })}
        </ThemedText>
      </View>
    </Pressable>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>{label}</ThemedText>
      <ThemedText numberOfLines={1} style={{ fontSize: 18, fontWeight: '600', color: color ?? theme.colors.text }}>{value}</ThemedText>
    </View>
  );
}

function daysWord(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'день';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'дня';
  return 'дней';
}

type Section = 'expense' | 'savings' | 'income';

interface Editing {
  target: BudgetTarget;
  title: string;
  caption: string;
  initial: Minor;
}

export function monthName(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
}

export function BudgetView() {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const main = useMainCurrency();
  const rates = useRates();
  const { period } = useFilters();
  // The budget is monthly: take the month the selected period starts in (the current one for «всё время»).
  const month = monthOf(period.from ?? toIsoDate(new Date()));
  const [editing, setEditing] = useState<Editing | null>(null);
  const [details, setDetails] = useState<Category | null>(null);
  const [section, setSection] = useState<Section>('expense');
  // The closed lock hides the income plan and what came in; spending and savings stay visible.
  const m = (text: string) => mask(text, section === 'income');
  const wide = useIsWide();

  const scope = useMemo(() => ({ period: { kind: 'month' as const, ...monthRange(month) }, accountId: null }), [month]);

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

  const edit = (target: BudgetTarget, title: string, caption: string, key: string) =>
    setEditing({ target, title, caption, initial: limit(key) });

  const rows =
    section === 'expense'
      ? expenseCats.map((c) => ({ key: c.id, icon: c.icon, color: c.color, name: c.name, done: spent.get(c.id) ?? 0, plan: limit(c.id), onPress: () => edit({ categoryId: c.id }, c.name, t.budget.sheetTitle, c.id), setPlan: (v: Minor) => void budgetsRepository.setLimit(month, { categoryId: c.id }, v) }))
      : section === 'savings'
        ? savings.map((a) => ({ key: a.id, icon: a.icon, color: a.color, name: a.name, done: saved.get(a.id) ?? 0, plan: limit(`a:${a.id}`), onPress: () => edit({ accountId: a.id }, a.name, t.budget.sheetPlan, `a:${a.id}`), setPlan: (v: Minor) => void budgetsRepository.setLimit(month, { accountId: a.id }, v) }))
        : incomeCats.map((c) => ({ key: c.id, icon: c.icon, color: c.color, name: c.name, done: received.get(c.id) ?? 0, plan: limit(c.id), onPress: () => edit({ categoryId: c.id }, c.name, t.budget.sheetExpect, c.id), setPlan: (v: Minor) => void budgetsRepository.setLimit(month, { categoryId: c.id }, v) }));
  // Savings rows are accounts, they have no category summary.
  const categoryOf = new Map((section === 'expense' ? expenseCats : section === 'income' ? incomeCats : []).map((c) => [c.id, c]));
  const { plan: planTotal, done: doneTotal, rest } = budgetTotals(rows);

  // «До конца месяца N дней»: only while the month being shown is the current one.
  const todayIso = toIsoDate(new Date());
  const current = monthOf(todayIso) === month;
  const { to: monthEnd } = monthRange(month);
  const daysLeft = current && monthEnd ? Math.round((Date.parse(monthEnd) - Date.parse(todayIso)) / 86400000) + 1 : 0;

  const empty =
    section === 'expense' ? (
      <EmptyState compact icon="shape-outline" title={t.budget.noExpenseCategories} text={t.budget.noExpenseCategoriesText} />
    ) : section === 'savings' ? (
      <EmptyState
        compact
        icon="piggy-bank-outline"
        title={t.budget.noSavings}
        text={t.budget.noSavingsText}
        action={t.budget.addSavings}
        onAction={() => router.push({ pathname: '/account/[id]', params: { id: 'new' } })}
      />
    ) : (
      <EmptyState compact icon="cash-plus" title={t.budget.noIncomeCategories} text={t.budget.noIncomeCategoriesText} />
    );

  if (wide)
    return (
      <View>
        <WebPeriodBar
          middle={
            <WebSegmented<Section>
              value={section}
              onChange={setSection}
              options={[
                { value: 'expense', label: t.budget.expenses },
                { value: 'savings', label: t.budget.savings },
                { value: 'income', label: t.budget.income },
              ]}
            />
          }
        />
        {period.kind !== 'month' && (
          <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted, marginBottom: 12 }}>{fmt(t.budget.forMonth, { month: monthName(month) })}</ThemedText>
        )}
        {rows.length === 0 ? <Card>{empty}</Card> : <BudgetBoard rows={rows} section={section} month={month} share={current ? monthShare(month, todayIso) : 0} />}
      </View>
    );

  return (
    <View>
      <PeriodSwitcher />
      {period.kind !== 'month' && (
        <ThemedText variant="caption" style={{ textAlign: 'center', marginBottom: theme.spacing.sm }}>
          {fmt(t.budget.forMonth, { month: monthName(month) })}
        </ThemedText>
      )}

      <SegmentedControl<Section>
        value={section}
        onChange={setSection}
        segments={[
          { value: 'expense', label: t.budget.expenses },
          { value: 'savings', label: t.budget.savings },
          { value: 'income', label: t.budget.income },
        ]}
      />

      <View style={{ gap: 10 }}>
        <View style={{ backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, paddingVertical: 14, paddingHorizontal: 16, gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Stat label={t.budget.plan} value={m(formatMoneyWhole(planTotal))} />
            <Stat
              label={section === 'expense' ? t.budget.spentCap : section === 'savings' ? t.budget.savedCap : t.budget.receivedCap}
              value={m(formatMoneyWhole(doneTotal))}
            />
            <Stat
              label={section === 'expense' ? t.budget.canSpend : t.budget.remaining}
              value={m(formatMoneyWhole(Math.max(rest, 0)))}
              color={section === 'expense' && planTotal > 0 ? (rest >= 0 ? theme.colors.positive : theme.colors.expense) : undefined}
            />
          </View>
          {section === 'expense' && daysLeft > 0 && rest > 0 && (
            <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>
              {fmt(t.budget.perDay, { days: daysLeft, word: daysWord(daysLeft), amount: formatMoneyWhole(Math.floor(rest / daysLeft)) })}
            </ThemedText>
          )}
        </View>

        {rows.length === 0 ? (
          <Card>{empty}</Card>
        ) : (
          <View style={{ gap: 6 }}>
            {rows.map((r) => (
              <BudgetRow
                key={r.key}
                icon={r.icon}
                color={r.color}
                name={r.name}
                done={r.done}
                plan={r.plan}
                overspendIsBad={section === 'expense'}
                setLabel={section === 'expense' ? t.budget.rowSet : t.budget.rowSetPlan}
                onPress={r.onPress}
                onLongPress={categoryOf.has(r.key) ? () => setDetails(categoryOf.get(r.key)!) : undefined}
                m={m}
              />
            ))}
          </View>
        )}

        <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted, textAlign: 'center', paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.md }}>
          {section === 'savings' ? t.budget.hint : `${t.budget.hint} ${t.budget.hintDetails}`}
        </ThemedText>
      </View>

      {details && (
        <CategoryActionsSheet
          category={details}
          periodTotal={[...(details.kind === 'income' ? received : spent).values()].reduce((s, v) => s + v, 0)}
          scope={scope}
          actions="quick"
          onClose={() => setDetails(null)}
        />
      )}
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
