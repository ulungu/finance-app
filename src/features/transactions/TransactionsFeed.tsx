import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, PeriodSwitcher, ThemedText } from '@/components';
import { EMPTY_FILTER, groupByDay, isFilterActive, matchesFilter, totals, type FeedFilter } from '@/domain/feed';
import { formatMoney } from '@/domain/money';
import { addDays, toIsoDate } from '@/domain/period';
import { useMainCurrency, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { useTheme } from '@/theme';
import { FilterSheet } from './FilterSheet';
import { TransactionRow } from './TransactionRow';
import { useFeedData } from './useFeedData';

const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];

function DayHeader({ date, net }: { date: string; net: number }) {
  const theme = useTheme();
  const main = useMainCurrency();
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const dt = new Date(y, m - 1, d);
  const today = toIsoDate(new Date());
  const label = date === today ? 'сегодня' : date === addDays(today, -1) ? 'вчера' : WEEKDAYS[dt.getDay()]!;
  const month = dt.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.md,
        paddingBottom: theme.spacing.xs,
      }}
    >
      <ThemedText style={{ fontSize: theme.fontSize.xxl, fontWeight: theme.fontWeight.bold, width: 40 }}>
        {String(d).padStart(2, '0')}
      </ThemedText>
      <View style={{ flex: 1 }}>
        <ThemedText variant="caption" style={{ textTransform: 'uppercase' }}>{label}</ThemedText>
        <ThemedText variant="caption">{month}</ThemedText>
      </View>
      {net !== 0 && (
        <ThemedText style={{ color: net < 0 ? theme.colors.expense : theme.colors.income }}>
          {formatMoney(Math.abs(net), main)}
        </ThemedText>
      )}
    </View>
  );
}

export function TransactionsFeed() {
  const theme = useTheme();
  const main = useMainCurrency();
  const rates = useRates();
  const { txs, accounts, categories, accountById, categoryById, debtById } = useFeedData();
  const [filter, setFilter] = useState<FeedFilter>(EMPTY_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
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
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <PeriodSwitcher />
        </View>
        <Pressable onPress={() => setFilterOpen(true)} hitSlop={8} style={{ padding: theme.spacing.sm }}>
          <MaterialCommunityIcons
            name={active ? 'filter' : 'filter-outline'}
            size={22}
            color={active ? theme.colors.primary : theme.colors.text}
          />
        </Pressable>
      </View>

      {active && (
        <Card style={{ flexDirection: 'row', alignItems: 'center', padding: theme.spacing.md, gap: theme.spacing.md }}>
          <MaterialCommunityIcons name="filter" size={18} color={theme.colors.primary} />
          <View style={{ flex: 1 }}>
            <ThemedText numberOfLines={2}>{filterSummary}</ThemedText>
            <ThemedText variant="caption">
              {fmt(t.feed.totals, { expense: formatMoney(sums.expense, main), income: formatMoney(sums.income, main) })}
            </ThemedText>
          </View>
          <Pressable onPress={() => setFilter(EMPTY_FILTER)} hitSlop={8}>
            <MaterialCommunityIcons name="close" size={20} color={theme.colors.textMuted} />
          </Pressable>
        </Card>
      )}

      {txs && groups.length === 0 && (
        <ThemedText variant="caption" style={{ textAlign: 'center', marginTop: theme.spacing.xxl }}>
          {active ? t.feed.emptyFiltered : t.feed.empty}
        </ThemedText>
      )}

      {groups.length > 0 && (
        <Card>
          {groups.map((g) => (
            <View key={g.date}>
              <DayHeader date={g.date} net={g.net} />
              {g.items.map((tx) => (
                <TransactionRow key={tx.id} tx={tx} accountById={accountById} categoryById={categoryById} debtById={debtById} />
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
