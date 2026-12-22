import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMoneyMask } from '@/state/LockProvider';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, IconBadge, LineIcon, ListRow, PeriodSwitcher, SquareIconButton, ThemedText, lineIcon } from '@/components';
import type { Category } from '@/db/schema';
import { sharePercent } from '@/domain/categoryBreakdown';
import { formatMoneyWhole, type Minor } from '@/domain/money';
import { useDbQuery } from '@/hooks';
import { fmt, t } from '@/i18n';
import { categoriesRepository } from '@/repositories/categories';
import { useTheme, withAlpha } from '@/theme';
import { CategoryActionsSheet } from './CategoryActionsSheet';
import { useCategoryTotals } from './useCategoryTotals';
import { RATES_AUTOLOAD } from '@/services/rates/ratesService';

const TILE_HEIGHT = 88;
const GAP = 8;

/**
 * Expense category tile (style Б): icon and share on top, name and amount below,
 * the tile fills from the bottom by the amount relative to the biggest category.
 */
function CategoryTile({
  category,
  spent,
  share,
  fill,
  editing,
  onDetails,
}: {
  category: Category;
  spent: Minor;
  share: number;
  fill: number;
  editing: boolean;
  /** Long press outside edit mode. */
  onDetails: () => void;
}) {
  const theme = useTheme();
  const color = theme.cat(category.color);
  const openEdit = () => router.push({ pathname: '/category/[id]', params: { id: category.id } });
  const openNewOp = () =>
    router.push({ pathname: '/transaction/new', params: { type: category.kind, categoryId: category.id } });
  return (
    <Pressable
      onPress={editing ? openEdit : openNewOp}
      onLongPress={editing ? undefined : onDetails}
      accessibilityRole="button"
      accessibilityLabel={`${category.name}, ${formatMoneyWhole(spent)}`}
      style={{
        height: TILE_HEIGHT,
        borderRadius: 20,
        backgroundColor: theme.colors.surface,
        paddingVertical: 10,
        paddingHorizontal: 12,
        justifyContent: 'space-between',
        overflow: 'hidden',
        borderWidth: editing ? 1.5 : 0,
        borderStyle: 'dashed',
        borderColor: theme.colors.outline,
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: `${fill}%`,
          backgroundColor: withAlpha(color, theme.colors.fillAlpha),
        }}
      />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <MaterialCommunityIcons name={editing ? 'pencil-outline' : lineIcon(category.icon)} size={22} color={color} />
        {share > 0 && (
          <ThemedText style={{ fontSize: 12, fontWeight: '500', color: theme.colors.textMuted }}>{share} %</ThemedText>
        )}
      </View>
      <View>
        <ThemedText numberOfLines={1} style={{ fontSize: 13, color: theme.colors.textMuted }}>
          {category.name}
        </ThemedText>
        <ThemedText numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: spent > 0 ? theme.colors.text : theme.colors.textMuted }}>
          {formatMoneyWhole(spent)}
        </ThemedText>
      </View>
    </Pressable>
  );
}

function AddTile() {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/category/[id]', params: { id: 'new', kind: 'expense' } })}
      accessibilityRole="button"
      accessibilityLabel={t.categories.add}
      style={{
        height: TILE_HEIGHT,
        borderRadius: 20,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: theme.colors.outline,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
      }}
    >
      <LineIcon name="plus" size={22} strokeWidth={2} color={theme.colors.primary} />
      <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.primary }}>{t.categories.newShort}</ThemedText>
    </Pressable>
  );
}

/** Three tiles per row; the last row is padded with empty cells so tiles keep their width. */
function TileGrid({ children }: { children: React.ReactNode[] }) {
  const rows: React.ReactNode[][] = [];
  for (let i = 0; i < children.length; i += 3) rows.push(children.slice(i, i + 3));
  return (
    <View style={{ gap: GAP }}>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: GAP }}>
          {[0, 1, 2].map((j) => (
            <View key={j} style={{ flex: 1, minWidth: 0 }}>
              {r[j] ?? null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** «Потрачено 8 420 из 14 283 · осталось 41 %» with a colour strip of the categories. */
function MonthSummary({ list, byCategory, spent, income }: { list: Category[]; byCategory: Map<string, Minor>; spent: Minor; income: Minor }) {
  const theme = useTheme();
  const { mask, hidden } = useMoneyMask();
  const base = Math.max(spent, income);
  const leftPct = income > 0 ? Math.round(((income - spent) / income) * 100) : null;
  const parts = list.map((c) => ({ id: c.id, value: byCategory.get(c.id) ?? 0, color: theme.cat(c.color) })).filter((p) => p.value > 0);
  return (
    <View style={{ backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, paddingTop: 14, paddingBottom: 16, paddingHorizontal: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted, flexShrink: 1 }}>
          {t.categories.spent}{' '}
          <ThemedText style={{ fontSize: 22, fontWeight: '600' }}>{formatMoneyWhole(spent)}</ThemedText>
          {income > 0 ? ` ${t.categories.of} ${mask(formatMoneyWhole(income))}` : ''}
        </ThemedText>
        {leftPct != null && !hidden && (
          <ThemedText style={{ fontSize: 14, fontWeight: '600', color: leftPct >= 0 ? theme.colors.income : theme.colors.expense }}>
            {leftPct >= 0 ? fmt(t.categories.left, { pct: leftPct }) : t.categories.over}
          </ThemedText>
        )}
      </View>
      <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 2, backgroundColor: theme.colors.surface2 }}>
        {parts.map((p) => (
          <View key={p.id} style={{ flex: p.value, backgroundColor: p.color }} />
        ))}
        {base > spent && <View style={{ flex: base - spent, backgroundColor: theme.colors.surface2 }} />}
      </View>
    </View>
  );
}

export function CategoriesView({ editing, onToggleEdit }: { editing: boolean; onToggleEdit: () => void }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const [showArchive, setShowArchive] = useState(false);
  const [details, setDetails] = useState<Category | null>(null);

  const { data: expense } = useDbQuery(() => categoriesRepository.listTopLevel('expense', { includeArchived: true }));
  const { data: income } = useDbQuery(() => categoriesRepository.listTopLevel('income', { includeArchived: true }));
  const list = expense?.filter((c) => !c.archived) ?? [];
  const incomeList = income?.filter((c) => !c.archived) ?? [];
  const archived = [...(expense ?? []), ...(income ?? [])].filter((c) => c.archived);
  const totals = useCategoryTotals('expense');
  const incomeTotals = useCategoryTotals('income');

  const max = Math.max(0, ...list.map((c) => totals.byCategory.get(c.id) ?? 0));
  const missing = [...new Set([...totals.missingRates, ...incomeTotals.missingRates])];

  return (
    <View style={{ gap: 10 }}>
      <PeriodSwitcher
        extra={
          <SquareIconButton
            icon={editing ? 'check' : 'pencil'}
            label={editing ? t.categories.done : t.categories.editAction}
            active={editing}
            color={theme.colors.text}
            onPress={onToggleEdit}
          />
        }
      />

      {missing.length > 0 && (
        <ThemedText variant="caption" style={{ color: theme.colors.debt, textAlign: 'center' }}>
          {fmt(RATES_AUTOLOAD ? t.accounts.missingRates : t.accounts.missingRatesWeb, { list: missing.join(', ') })}
        </ThemedText>
      )}

      <MonthSummary list={list} byCategory={totals.byCategory} spent={totals.total} income={incomeTotals.total} />

      {expense && (
        <TileGrid>
          {[
            ...list.map((c) => {
              const spent = totals.byCategory.get(c.id) ?? 0;
              return (
                <CategoryTile
                  key={c.id}
                  category={c}
                  spent={spent}
                  share={sharePercent(spent, totals.total)}
                  fill={max > 0 ? Math.round((spent / max) * 100) : 0}
                  editing={editing}
                  onDetails={() => setDetails(c)}
                />
              );
            }),
            // «+ Новая» only while editing (or when there is nothing yet), so a tap outside edit mode never creates a category by surprise.
            ...(editing || list.length === 0 ? [<AddTile key="__add" />] : []),
          ]}
        </TileGrid>
      )}

      {income && (editing || incomeList.length > 0) && (
        <View style={{ backgroundColor: theme.colors.surface, borderRadius: 20, paddingVertical: 4 }}>
          {incomeList.map((c) => {
            const got = incomeTotals.byCategory.get(c.id) ?? 0;
            return (
              <Pressable
                key={c.id}
                onPress={() =>
                  editing
                    ? router.push({ pathname: '/category/[id]', params: { id: c.id } })
                    : router.push({ pathname: '/transaction/new', params: { type: 'income', categoryId: c.id } })
                }
                onLongPress={editing ? undefined : () => setDetails(c)}
                accessibilityRole="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, minHeight: 60 }}
              >
                <MaterialCommunityIcons name={editing ? 'pencil-outline' : lineIcon(c.icon)} size={22} color={theme.cat(c.color)} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{t.categories.incomeLabel}</ThemedText>
                  <ThemedText numberOfLines={1} style={{ fontSize: 15, fontWeight: '600' }}>{c.name}</ThemedText>
                </View>
                <ThemedText style={{ fontSize: 18, fontWeight: '600', color: got > 0 ? theme.colors.income : theme.colors.textMuted }}>
                  {mask((got > 0 ? '+' : '') + formatMoneyWhole(got))}
                </ThemedText>
              </Pressable>
            );
          })}
          {editing && (
          <Pressable
            onPress={() => router.push({ pathname: '/category/[id]', params: { id: 'new', kind: 'income' } })}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 48 }}
          >
            <LineIcon name="plus" size={20} strokeWidth={2} color={theme.colors.primary} />
            <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.primary }}>{t.categories.addIncome}</ThemedText>
          </Pressable>
          )}
        </View>
      )}

      <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted, textAlign: 'center', paddingHorizontal: theme.spacing.lg }}>
        {editing ? t.categories.hintEdit : t.categories.hintTiles}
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

      {details && (
        <CategoryActionsSheet
          category={details}
          periodTotal={(details.kind === 'income' ? incomeTotals : totals).total}
          onClose={() => setDetails(null)}
        />
      )}
    </View>
  );
}
