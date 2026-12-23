import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { anchorOf, EmptyState, PeriodSwitcher, SquareIconButton, ThemedText, type Anchor } from '@/components';
import type { Transaction } from '@/db/schema';
import { EMPTY_FILTER, groupByDay, isFilterActive, matchesFilter, totals, type FeedFilter } from '@/domain/feed';
import { formatNumber, toMajor } from '@/domain/money';
import { addDays, toIsoDate } from '@/domain/period';
import { useMainCurrency, useRates } from '@/hooks';
import { t } from '@/i18n';
import { exportOperations } from '@/services/export/exportOperations';
import { useFilters } from '@/state/FiltersProvider';
import { showToast } from '@/state/toast';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { FilterSheet } from './FilterSheet';
import { TransactionRow, type Selection } from './TransactionRow';
import { TransactionSheet } from './TransactionSheet';
import { useFeedData } from './useFeedData';

const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const WD_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

function signed(minor: number): string {
  if (minor === 0) return '0';
  return (minor < 0 ? '−' : '+') + formatNumber(toMajor(Math.abs(minor)));
}

/** One day of the feed (style Б): big date on the left, «Сегодня ……… −231,40» and the operations on the right. */
function DaySection({ date, net, wide, children }: { date: string; net: number; wide: boolean; children: ReactNode }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const { period } = useFilters();
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const dt = new Date(y, m - 1, d);
  const today = toIsoDate(new Date());
  const wd = WEEKDAYS[dt.getDay()]!;
  let label = date === today ? t.feed.today : date === addDays(today, -1) ? t.feed.yesterday : wd.charAt(0).toUpperCase() + wd.slice(1);
  // Outside a single month the day number alone is ambiguous.
  if (period.kind !== 'month' && period.kind !== 'week' && period.kind !== 'day') label += `, ${d} ${MONTHS_GEN[m - 1]} ${y}`;
  return (
    <View
      style={{
        flexDirection: 'row',
        paddingTop: 10,
        paddingBottom: wide ? 8 : 6,
        paddingRight: wide ? 20 : 16,
        paddingLeft: wide ? 4 : 6,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.surface2,
      }}
    >
      <View style={{ width: wide ? 72 : 58, alignItems: 'center', paddingTop: 4 }}>
        <ThemedText style={{ fontSize: wide ? 28 : 26, lineHeight: wide ? 30 : 28, fontWeight: '600' }}>{d}</ThemedText>
        <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{WD_SHORT[dt.getDay()]}</ThemedText>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 }}>
          <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{label}</ThemedText>
          {net !== 0 && <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{mask(signed(net))}</ThemedText>}
        </View>
        {children}
      </View>
    </View>
  );
}

export function TransactionsFeed({
  filterOpen,
  setFilterOpen,
  selection,
  wide = false,
  filter: outerFilter,
  onFilterChange,
  header,
}: {
  filterOpen: boolean;
  setFilterOpen: (v: boolean) => void;
  selection: Selection;
  wide?: boolean;
  /** Optional controlled filter (the desktop categories panel sets the category). */
  filter?: FeedFilter;
  onFilterChange?: (f: FeedFilter) => void;
  /** Phone only: shown above the list (interest drafts). */
  header?: ReactNode;
}) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const main = useMainCurrency();
  const rates = useRates();
  const { txs, accounts, categories, accountById, categoryById, debtById } = useFeedData();
  const { period, accountId } = useFilters();
  const [innerFilter, setInnerFilter] = useState<FeedFilter>(EMPTY_FILTER);
  const [filterAnchor, setFilterAnchor] = useState<Anchor | null>(null);
  // Kept here, not in the row: a new date moves the row to another day and would close the sheet.
  const [opened, setOpened] = useState<Transaction | null>(null);
  const filter = outerFilter ?? innerFilter;
  const setFilter = onFilterChange ?? setInnerFilter;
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

  const content = (
    <>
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
      {groups.map((g) => (
        <DaySection key={g.date} date={g.date} net={g.net} wide={wide}>
          {g.items.map((tx) => (
            <TransactionRow
              key={tx.id}
              tx={tx}
              accountById={accountById}
              categoryById={categoryById}
              debtById={debtById}
              selection={selection}
              onOpen={setOpened}
              wide={wide}
            />
          ))}
        </DaySection>
      ))}
    </>
  );

  const filterChip = active && (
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
      <ThemedText numberOfLines={2} style={{ flex: 1, fontSize: theme.fontSize.sm, fontWeight: '600', color: theme.colors.primaryInk }}>
        {filterSummary}
      </ThemedText>
      <Pressable onPress={() => setFilter(EMPTY_FILTER)} hitSlop={8} accessibilityLabel={t.feed.resetFilter} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
        <MaterialCommunityIcons name="close" size={20} color={theme.colors.primaryInk} />
      </Pressable>
    </View>
  );

  const sheet = filterOpen && (
    <FilterSheet
      visible
      anchor={filterAnchor}
      value={filter}
      accounts={accounts}
      categories={categories}
      onClose={() => setFilterOpen(false)}
      onApply={(f) => {
        setFilter(f);
        setFilterOpen(false);
      }}
    />
  );

  const totalsLine = (
    <View style={{ flexDirection: 'row', gap: 18, paddingHorizontal: wide ? 18 : 6, paddingTop: 2, paddingBottom: 12 }}>
      <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>
        {t.feed.expenses} <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.expense }}>{signed(-sums.expense)}</ThemedText>
      </ThemedText>
      <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>
        {t.feed.incomes} <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.income }}>{mask(signed(sums.income))}</ThemedText>
      </ThemedText>
    </View>
  );

  const searchButton = <SquareIconButton icon="search" label={t.feed.search} color={theme.colors.text} active={active} onPress={(e) => {
    setFilterAnchor(anchorOf(e));
    setFilterOpen(true);
  }} />;

  const exportButton = (
    <Pressable
      onPress={() => void exportOperations(period, accountId, filter).then((msg) => msg && showToast(msg))}
      accessibilityRole="button"
      style={({ hovered }) => ({
        height: 40,
        paddingHorizontal: 14,
        marginRight: 4,
        borderRadius: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: hovered ? theme.colors.surface2 : theme.colors.background,
      })}
    >
      <MaterialCommunityIcons name="microsoft-excel" size={18} color={theme.colors.income} />
      <ThemedText style={{ fontSize: 14, fontWeight: '500' }}>{t.exportCsv.button}</ThemedText>
    </Pressable>
  );

  if (wide) {
    // Desktop: a card of its own; the page scrolls as a whole.
    return (
      <View style={{ backgroundColor: theme.colors.surface, borderRadius: 26, paddingVertical: 8 }}>
        <View style={{ paddingHorizontal: 18, paddingTop: 10 }}>
          <PeriodSwitcher extra={<>{exportButton}{searchButton}</>} compact />
        </View>
        {totalsLine}
        {active && <View style={{ paddingHorizontal: 18 }}>{filterChip}</View>}
        <View style={{ borderTopWidth: 1, borderTopColor: theme.colors.surface2 }}>{content}</View>
        {sheet}
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.background }} contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ paddingHorizontal: 14 }}>
        <PeriodSwitcher extra={searchButton} />
      </View>
      <View style={{ paddingHorizontal: 14 }}>
        {totalsLine}
        {filterChip}
        {header}
      </View>
      <View
        style={{
          flexGrow: 1,
          backgroundColor: theme.colors.surface,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          paddingTop: 6,
          paddingBottom: 96,
        }}
      >
        {content}
      </View>
      {sheet}
      {opened && <TransactionSheet key={opened.id} initial={opened} accountById={accountById} categories={categories} onClose={() => setOpened(null)} />}
    </ScrollView>
  );
}
