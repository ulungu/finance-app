import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { lineIcon, periodLabel, ThemedText, type IconName } from '@/components';
import type { Category } from '@/db/schema';
import { categoryBreakdown, operationsWord, sharePercent } from '@/domain/categoryBreakdown';
import { EMPTY_FILTER } from '@/domain/feed';
import { formatMoney, type Minor } from '@/domain/money';
import { monthOf, toIsoDate, type Period } from '@/domain/period';
import { BudgetSheet } from '@/features/budget/BudgetSheet';
import { monthName } from '@/features/budget/BudgetView';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { budgetsRepository } from '@/repositories/budgets';
import { categoriesRepository } from '@/repositories/categories';
import { setFeedFilter } from '@/state/feedFilter';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { catSolid, useTheme, withAlpha } from '@/theme';

const a = t.categories.actions;
const WHITE = '#FFFFFF';
const BADGE = 60;

/** The budget is monthly: the current month when the period includes it, otherwise the month the period starts in. */
function budgetMonth(period: Period): string {
  const today = toIsoDate(new Date());
  const current = (!period.from || today >= period.from) && (!period.to || today <= period.to);
  return monthOf(current ? today : period.from!);
}

/** White bar with its percent written right after the filled part. */
function ShareBar({ share }: { share: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 18 }}>
      {share > 0 && <View style={{ flex: share, height: 8, borderRadius: 4, backgroundColor: WHITE }} />}
      <ThemedText style={{ fontSize: 13, fontWeight: '600', color: WHITE }}>{share} %</ThemedText>
      {share < 100 && <View style={{ flex: 100 - share, height: 8, borderRadius: 4, backgroundColor: withAlpha(WHITE, 0.3) }} />}
    </View>
  );
}

function Action({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: theme.spacing.sm }}
    >
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: withAlpha(color, 0.18), alignItems: 'center', justifyContent: 'center' }}>
        <MaterialCommunityIcons name={icon} size={24} color={color} />
      </View>
      <ThemedText style={{ fontSize: theme.fontSize.sm, textAlign: 'center' }}>{label}</ThemedText>
    </Pressable>
  );
}

/**
 * Summary of a category: opened by a long press on it in «Категории», «Бюджет» and «Обзор».
 * `periodTotal` is what all categories of the same kind add up to.
 */
export function CategoryActionsSheet({
  category,
  periodTotal,
  scope,
  actions = 'manage',
  onClose,
}: {
  category: Category;
  periodTotal: Minor;
  /** What the figures cover when it is not the period and account chosen in the header (the budget: a month, all accounts). */
  scope?: { period: Period; accountId: string | null };
  /** «Изменить / Бюджет / Операции», or «Расход / Операции» where the category is only looked at. */
  actions?: 'manage' | 'quick';
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { mask } = useMoneyMask();
  const main = useMainCurrency();
  const rates = useRates();
  const filters = useFilters();
  const { period, accountId } = scope ?? filters;
  const [budgetOpen, setBudgetOpen] = useState(false);
  const month = budgetMonth(period);

  const { data: rows } = useDbQuery(() => categoriesRepository.breakdown(category, period, accountId), [category.id, period, accountId]);
  const { data: subs } = useDbQuery(() => categoriesRepository.listSubcategories(category.id), [category.id]);
  const { data: limits } = useDbQuery(() => budgetsRepository.limitsFor(month), [month]);

  const subById = useMemo(() => new Map((subs ?? []).map((s) => [s.id, s])), [subs]);
  const { count, total, parts } = useMemo(
    () => categoryBreakdown(rows ?? [], new Set(subById.keys()), main, rates),
    [rows, subById, main, rates],
  );

  const income = category.kind === 'income';
  const fill = catSolid(category.color);
  // The closed lock hides incomes only, like on the screen behind.
  const money = (v: Minor) => mask(formatMoney(v, main), income);
  const white = { color: WHITE } as const;

  if (budgetOpen && limits) {
    return (
      <BudgetSheet
        title={category.name}
        caption={period.kind === 'month' ? (income ? t.budget.sheetExpect : t.budget.sheetTitle) : fmt(t.budget.forMonth, { month: monthName(month) })}
        initial={limits.get(category.id) ?? 0}
        currency={main}
        onClose={onClose}
        onSave={(amount) => {
          void budgetsRepository.setLimit(month, { categoryId: category.id }, amount);
          onClose();
        }}
      />
    );
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: theme.colors.scrim }} onPress={onClose} />
      {/* The scrim continues behind the rounded corners. */}
      <View style={{ backgroundColor: theme.colors.scrim }}>
        <View style={{ backgroundColor: fill, borderTopLeftRadius: theme.radius.sheet, borderTopRightRadius: theme.radius.sheet }}>
          <View
            style={{
              position: 'absolute',
              top: -BADGE / 2,
              right: 20,
              width: BADGE,
              height: BADGE,
              borderRadius: BADGE / 2,
              backgroundColor: theme.colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
              elevation: 4,
            }}
          >
            <MaterialCommunityIcons name={lineIcon(category.icon)} size={28} color={theme.cat(category.color)} />
          </View>

          <View style={{ padding: 20, paddingBottom: 16, gap: 4 }}>
            <ThemedText numberOfLines={1} style={{ ...white, fontSize: 24, fontWeight: '600', marginRight: BADGE + 12 }}>
              {category.name}
            </ThemedText>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
              <ThemedText style={{ ...white, fontSize: 15 }}>
                {rows ? (count > 0 ? fmt(a.count, { count, word: operationsWord(count) }) : t.categories.empty) : ' '}
              </ThemedText>
              {count > 0 && <ThemedText style={{ ...white, fontSize: 20, fontWeight: '600' }}>{money(total)}</ThemedText>}
            </View>
            <ShareBar share={sharePercent(total, periodTotal)} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <ThemedText style={{ ...white, fontSize: 14 }}>{periodLabel(period)}</ThemedText>
              <ThemedText style={{ ...white, fontSize: 14, fontWeight: '600' }}>{money(periodTotal)}</ThemedText>
            </View>
          </View>

          {parts.length > 0 && (
            <ScrollView
              style={{ maxHeight: height * 0.4, flexGrow: 0, borderTopWidth: 1, borderTopColor: withAlpha(WHITE, 0.25) }}
              contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 14, gap: 14 }}
            >
              {parts.map((p) => {
                const sub = p.id ? subById.get(p.id) : undefined;
                return (
                  <View key={p.id ?? ''} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                    <MaterialCommunityIcons name={sub ? lineIcon(sub.icon) : 'dots-horizontal'} size={24} color={WHITE} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                        <ThemedText numberOfLines={1} style={{ ...white, fontSize: 15, flexShrink: 1 }}>{sub?.name ?? a.noSub}</ThemedText>
                        <ThemedText style={{ ...white, fontSize: 15, fontWeight: '600' }}>{money(p.value)}</ThemedText>
                      </View>
                      <ShareBar share={p.share} />
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>

        <View
          style={{
            flexDirection: 'row',
            backgroundColor: theme.colors.background,
            paddingHorizontal: theme.spacing.sm,
            paddingTop: theme.spacing.md,
            paddingBottom: insets.bottom + theme.spacing.md,
          }}
        >
          {actions === 'quick' ? (
            <Action
              icon={income ? 'arrow-up' : 'arrow-down'}
              label={t.transaction.types[category.kind]}
              color={income ? theme.colors.income : theme.colors.expense}
              onPress={() => {
                onClose();
                router.push({ pathname: '/transaction/new', params: { type: category.kind, categoryId: category.id } });
              }}
            />
          ) : (
            <>
              <Action
                icon="pencil-outline"
                label={a.edit}
                color={theme.colors.debt}
                onPress={() => {
                  onClose();
                  router.push({ pathname: '/category/[id]', params: { id: category.id } });
                }}
              />
              <Action icon="gauge" label={a.budget} color={theme.colors.textMuted} onPress={() => setBudgetOpen(true)} />
            </>
          )}
          <Action
            icon="format-list-bulleted"
            label={a.operations}
            color={theme.colors.primary}
            onPress={() => {
              onClose();
              // The feed follows the header: show there exactly the operations counted here.
              if (scope) {
                filters.setPeriod(scope.period);
                filters.setAccountId(scope.accountId);
              }
              setFeedFilter({ ...EMPTY_FILTER, categoryIds: [category.id] });
              router.navigate('/transactions');
            }}
          />
        </View>
      </View>
    </Modal>
  );
}
