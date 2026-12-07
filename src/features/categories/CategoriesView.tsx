import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Card, Donut, IconBadge, ListRow, PeriodSwitcher, ThemedText, type IconName } from '@/components';
import type { Category } from '@/db/schema';
import { CURRENCY_INFO, type CurrencyCode } from '@/domain/currency';
import { formatMoneyWhole } from '@/domain/money';
import { monthOf, toIsoDate } from '@/domain/period';
import type { CategoryKind } from '@/domain/types';
import { useDbQuery } from '@/hooks';
import { fmt, t } from '@/i18n';
import { budgetsRepository } from '@/repositories/budgets';
import { categoriesRepository } from '@/repositories/categories';
import { useFilters } from '@/state/FiltersProvider';
import { useTheme } from '@/theme';
import { useCategoryTotals } from './useCategoryTotals';

const TILE_HEIGHT = 132;
const RING = 54;

/** Category tile: name, budget, ring filled from the bottom by the share of budget spent, amount. */
function CategoryTile({
  category,
  spent,
  budget,
  currency,
  editing,
}: {
  category: Category;
  spent: number;
  budget: number;
  currency: CurrencyCode;
  editing: boolean;
}) {
  const theme = useTheme();
  const pct = budget > 0 ? Math.min(spent / budget, 1) * 100 : spent > 0 ? 100 : 0;
  const openEdit = () => router.push({ pathname: '/category/[id]', params: { id: category.id } });
  const openNewOp = () =>
    router.push({ pathname: '/transaction/new', params: { type: category.kind, categoryId: category.id } });
  return (
    <Pressable
      onPress={editing ? openEdit : openNewOp}
      onLongPress={openEdit}
      style={{ flex: 1, minHeight: TILE_HEIGHT, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 2 }}
    >
      <ThemedText numberOfLines={1} style={{ fontSize: 15, maxWidth: '100%' }}>
        {category.name}
      </ThemedText>
      <Amount minor={budget} currency={currency} color={`${theme.colors.textMuted}B3`} />
      <View
        style={{
          width: RING + (editing ? 10 : 0),
          height: RING + (editing ? 10 : 0),
          marginVertical: editing ? -1 : 4,
          borderRadius: RING,
          borderWidth: editing ? 2 : 0,
          borderStyle: 'dashed',
          borderColor: theme.colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: RING,
            height: RING,
            borderRadius: RING / 2,
            borderWidth: 2.5,
            borderColor: category.color,
            backgroundColor: `${category.color}59`,
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${pct}%`, backgroundColor: category.color }} />
          <MaterialCommunityIcons name={category.icon as IconName} size={28} color="#FFFFFF" />
        </View>
      </View>
      <Amount minor={spent} currency={currency} color={spent > 0 ? category.color : theme.colors.textMuted} />
    </Pressable>
  );
}

/** "863 PRB": bold number, lighter currency, as on the reference screen. */
function Amount({ minor, currency, color }: { minor: number; currency: CurrencyCode; color: string }) {
  return (
    <ThemedText numberOfLines={1} style={{ fontSize: 14, fontWeight: '700', color }}>
      {formatMoneyWhole(minor)}
      <ThemedText style={{ fontSize: 13, fontWeight: '400', color }}> {CURRENCY_INFO[currency].symbol}</ThemedText>
    </ThemedText>
  );
}

function AddTile({ kind }: { kind: CategoryKind }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/category/[id]', params: { id: 'new', kind } })}
      style={{ flex: 1, minHeight: TILE_HEIGHT, alignItems: 'center', justifyContent: 'center' }}
    >
      <View
        style={{
          width: RING,
          height: RING,
          borderRadius: RING / 2,
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: theme.colors.outline,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <MaterialCommunityIcons name="plus" size={26} color={theme.colors.textMuted} />
      </View>
    </Pressable>
  );
}

const Empty = () => <View style={{ flex: 1, minHeight: TILE_HEIGHT }} />;

function Row({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row' }}>{children}</View>;
}

/**
 * Prototype grid: four tiles on top, then the donut in the middle two columns with three tiles on each side,
 * then the rest four per row.
 */
function CategoryGrid({ tiles, donut }: { tiles: ReactNode[]; donut: ReactNode }) {
  const at = (i: number) => tiles[i] ?? <Empty key={`e${i}`} />;
  const rest = tiles.slice(10);
  const restRows: ReactNode[][] = [];
  for (let i = 0; i < rest.length; i += 4) restRows.push(rest.slice(i, i + 4));
  return (
    <View>
      <Row>{[0, 1, 2, 3].map(at)}</Row>
      <Row>
        <View style={{ flex: 1 }}>{[4, 6, 8].map(at)}</View>
        <View style={{ flex: 2, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 20 }}>{donut}</View>
        <View style={{ flex: 1 }}>{[5, 7, 9].map(at)}</View>
      </Row>
      {restRows.map((r, i) => (
        <Row key={i}>
          {r}
          {Array.from({ length: 4 - r.length }, (_, j) => (
            <Empty key={`p${j}`} />
          ))}
        </Row>
      ))}
    </View>
  );
}

export function CategoriesView({ editing }: { editing: boolean }) {
  const theme = useTheme();
  const { period } = useFilters();
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [showArchive, setShowArchive] = useState(false);
  const [donutSize, setDonutSize] = useState(170);
  const other: CategoryKind = kind === 'expense' ? 'income' : 'expense';

  const { data: all } = useDbQuery(() => categoriesRepository.listTopLevel(kind, { includeArchived: true }), [kind]);
  // Budgets are monthly: use the month the selected period starts in (or the current one for «всё время»).
  const month = monthOf(period.from ?? toIsoDate(new Date()));
  const { data: budgets } = useDbQuery(() => budgetsRepository.limitsFor(month), [month]);
  const list = all?.filter((c) => !c.archived) ?? [];
  const archived = all?.filter((c) => c.archived) ?? [];
  const totals = useCategoryTotals(kind);
  const otherTotals = useCategoryTotals(other);

  const kindColor = kind === 'expense' ? theme.colors.expense : theme.colors.income;
  const otherColor = kind === 'expense' ? theme.colors.income : theme.colors.expense;
  const big = formatMoneyWhole(totals.total, totals.main);
  const small = formatMoneyWhole(otherTotals.total, totals.main);

  const tiles: ReactNode[] = [
    ...list.map((c) => (
      <CategoryTile
        key={c.id}
        category={c}
        spent={totals.byCategory.get(c.id) ?? 0}
        budget={budgets?.get(c.id) ?? 0}
        currency={totals.main}
        editing={editing}
      />
    )),
    <AddTile key="__add" kind={kind} />,
  ];

  const donut = (
    <Pressable
      onPress={() => setKind(other)}
      onLayout={(e) => setDonutSize(Math.min(210, Math.floor(e.nativeEvent.layout.width) - 4))}
      style={{ width: '100%', aspectRatio: 1, maxHeight: TILE_HEIGHT * 3, alignItems: 'center', justifyContent: 'center' }}
    >
      <Donut
        size={donutSize}
        stroke={Math.round(donutSize / 15)}
        segments={list.map((c) => ({ value: totals.byCategory.get(c.id) ?? 0, color: c.color }))}
      >
        <ThemedText style={{ fontSize: 17 }}>
          {kind === 'expense' ? t.categories.expense : t.categories.income}
        </ThemedText>
        <ThemedText style={{ fontSize: big.length > 11 ? 18 : 22, fontWeight: '600', color: kindColor }}>{big}</ThemedText>
        <ThemedText style={{ fontSize: small.length > 11 ? 15 : 18, fontWeight: '500', color: otherColor }}>{small}</ThemedText>
        <MaterialCommunityIcons name="swap-horizontal" size={16} color={theme.colors.textMuted} style={{ marginTop: 4 }} />
      </Donut>
    </Pressable>
  );

  return (
    <View>
      <PeriodSwitcher />

      {totals.missingRates.length > 0 && (
        <ThemedText variant="caption" style={{ color: theme.colors.debt, textAlign: 'center', marginBottom: theme.spacing.sm }}>
          {fmt(t.accounts.missingRates, { list: totals.missingRates.join(', ') })}
        </ThemedText>
      )}

      {all && <CategoryGrid tiles={tiles} donut={donut} />}

      <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted, textAlign: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: 4, paddingBottom: theme.spacing.md }}>
        {editing
          ? t.categories.hintEdit
          : fmt(t.categories.hintTap, {
              other: kind === 'expense' ? t.categories.hintOtherIncome : t.categories.hintOtherExpense,
              done: kind === 'expense' ? t.categories.hintSpent : t.categories.hintReceived,
            })}
      </ThemedText>

      {archived.length > 0 && (
        <View>
          <Pressable onPress={() => setShowArchive((v) => !v)} style={{ paddingVertical: theme.spacing.md, paddingHorizontal: theme.spacing.sm }}>
            <ThemedText variant="caption">
              {t.accounts.archive} ({archived.length}) {showArchive ? '▴' : '▾'}
            </ThemedText>
          </Pressable>
          {showArchive && (
            <Card style={{ opacity: 0.7 }}>
              {archived.map((c) => (
                <ListRow
                  key={c.id}
                  left={<IconBadge icon={c.icon} color={c.color} />}
                  title={c.name}
                  onPress={() => router.push({ pathname: '/category/[id]', params: { id: c.id } })}
                />
              ))}
            </Card>
          )}
        </View>
      )}
    </View>
  );
}
