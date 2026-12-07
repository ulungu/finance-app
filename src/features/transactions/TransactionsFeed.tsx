import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, EmptyState, PeriodSwitcher, ThemedText } from '@/components';
import { EMPTY_FILTER, groupByDay, isFilterActive, matchesFilter, totals, type FeedFilter } from '@/domain/feed';
import { formatMoney } from '@/domain/money';
import { addDays, toIsoDate } from '@/domain/period';
import { useMainCurrency, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { useTheme } from '@/theme';
import { FilterSheet } from './FilterSheet';
import { TransactionRow, type Selection } from './TransactionRow';
import { useFeedData } from './useFeedData';

const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

/** «07  СЕГОДНЯ / ДЕКАБРЯ 2026 ……… net» (prototype `.dh`). */
function DayHeader({ date, net, first }: { date: string; net: number; first: boolean }) {
  const theme = useTheme();
  const main = useMainCurrency();
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const dt = new Date(y, m - 1, d);
  const today = toIsoDate(new Date());
  const label = date === today ? 'сегодня' : date === addDays(today, -1) ? 'вчера' : WEEKDAYS[dt.getDay()]!;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: theme.spacing.lg,
        paddingTop: 14,
        paddingBottom: 4,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: theme.colors.border,
      }}
    >
      <ThemedText style={{ fontSize: 30, lineHeight: 34, fontWeight: '300', color: theme.colors.primary }}>
        {String(d).padStart(2, '0')}
      </ThemedText>
      <View style={{ flex: 1 }}>
        <ThemedText style={{ fontSize: 11, fontWeight: '600', color: theme.colors.textMuted }}>{label.toUpperCase()}</ThemedText>
        <ThemedText style={{ fontSize: 12.5, fontWeight: '600' }}>
          {`${MONTHS_GEN[m - 1]!.toUpperCase()} ${y}`}
        </ThemedText>
      </View>
      {net !== 0 && (
        <ThemedText style={{ fontWeight: '500', color: net < 0 ? theme.colors.expense : theme.colors.income }}>
          {formatMoney(Math.abs(net), main)}
        </ThemedText>
      )}
    </View>
  );
}

export function TransactionsFeed({
  filterOpen,
  setFilterOpen,
  selection,
}: {
  filterOpen: boolean;
  setFilterOpen: (v: boolean) => void;
  selection: Selection;
}) {
  const theme = useTheme();
  const main = useMainCurrency();
  const rates = useRates();
  const { txs, accounts, categories, accountById, categoryById, debtById } = useFeedData();
  const [filter, setFilter] = useState<FeedFilter>(EMPTY_FILTER);
  const active = isFilterActive(filter);

  const filtered = useMemo(() => (txs ?? []).filter((x) => matchesFilter(x, filter)), [txs, filter]);
  const groups = useMemo(() => groupByDay(filtered, main, rates), [filtered, main, rates]);
  const sums = useMemo(() => totals(filtered, main, rates), [filtered, main, rates]);

  const filterSummary = [
    filter.query.trim() && `«${filter.query.trim()}»`,
    ...filter.types.map((ty) => (ty === 'debt' ? t.accounts.debts : t.transaction.types[ty]).toLowerCase()),
    ...filter.accountIds.map((id) => accountById.get(id)?.name),
    ...filter.categoryIds.map((id) => categoryById.get(id)?.name),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <View>
      <PeriodSwitcher />

      {active && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginBottom: 10,
            paddingVertical: 8,
            paddingLeft: 14,
            paddingRight: 8,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.primarySoft,
          }}
        >
          <MaterialCommunityIcons name="filter-outline" size={18} color={theme.colors.primaryInk} />
          <View style={{ flex: 1 }}>
            <ThemedText numberOfLines={2} style={{ fontSize: theme.fontSize.sm, fontWeight: '600', color: theme.colors.primaryInk }}>
              {filterSummary}
            </ThemedText>
            <ThemedText style={{ fontSize: theme.fontSize.sm, fontWeight: '500', color: theme.colors.primaryInk }}>
              {fmt(t.feed.totals, { expense: formatMoney(sums.expense, main), income: formatMoney(sums.income, main) })}
            </ThemedText>
          </View>
          <Pressable onPress={() => setFilter(EMPTY_FILTER)} hitSlop={8} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <MaterialCommunityIcons name="close" size={20} color={theme.colors.primaryInk} />
          </Pressable>
        </View>
      )}

      {txs && groups.length === 0 && (
        active ? (
          <EmptyState
            icon="filter-remove-outline"
            title={t.feed.emptyFilteredTitle}
            text={t.feed.emptyFiltered}
            action={t.feed.resetFilter}
            onAction={() => setFilter(EMPTY_FILTER)}
          />
        ) : (
          <EmptyState icon="receipt-text-outline" title={t.feed.emptyTitle} text={t.feed.empty} />
        )
      )}

      {groups.length > 0 && (
        <Card>
          {groups.map((g, i) => (
            <View key={g.date}>
              <DayHeader date={g.date} net={g.net} first={i === 0} />
              {g.items.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  tx={tx}
                  accountById={accountById}
                  categoryById={categoryById}
                  debtById={debtById}
                  selection={selection}
                />
              ))}
            </View>
          ))}
        </Card>
      )}
      <View style={{ height: 80 }} />

      {filterOpen && (
      <FilterSheet
        visible
        value={filter}
        accounts={accounts}
        categories={categories}
        onClose={() => setFilterOpen(false)}
        onApply={(f) => {
          setFilter(f);
          setFilterOpen(false);
        }}
      />
      )}
    </View>
  );
}
