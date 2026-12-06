import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, Donut, IconBadge, ListRow, PeriodSwitcher, SegmentedControl, ThemedText, type IconName } from '@/components';
import type { Category } from '@/db/schema';
import { formatMoney } from '@/domain/money';
import type { CategoryKind } from '@/domain/types';
import { useDbQuery } from '@/hooks';
import { fmt, t } from '@/i18n';
import { categoriesRepository } from '@/repositories/categories';
import { useTheme } from '@/theme';
import { useCategoryTotals } from './useCategoryTotals';

const TILE = '25%';

function CategoryTile({
  category,
  amount,
  editing,
}: {
  category: Category;
  amount: number;
  editing: boolean;
}) {
  const theme = useTheme();
  const openEdit = () => router.push({ pathname: '/category/[id]', params: { id: category.id } });
  const openNewOp = () =>
    router.push({ pathname: '/transaction/new', params: { type: category.kind, categoryId: category.id } });
  return (
    <Pressable
      onPress={editing ? openEdit : openNewOp}
      onLongPress={openEdit}
      style={{ width: TILE, alignItems: 'center', paddingVertical: theme.spacing.sm, gap: theme.spacing.xs }}
    >
      <ThemedText variant="caption" numberOfLines={1} style={{ maxWidth: '95%' }}>
        {category.name}
      </ThemedText>
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: amount > 0 ? category.color : `${category.color}22`,
          borderWidth: editing ? 2 : 0,
          borderStyle: 'dashed',
          borderColor: theme.colors.textMuted,
        }}
      >
        <MaterialCommunityIcons
          name={category.icon as IconName}
          size={26}
          color={amount > 0 ? '#FFFFFF' : category.color}
        />
      </View>
      <ThemedText
        numberOfLines={1}
        style={{ fontSize: theme.fontSize.sm, color: amount > 0 ? category.color : theme.colors.textMuted }}
      >
        {formatMoney(amount)}
      </ThemedText>
    </Pressable>
  );
}

export function CategoriesView() {
  const theme = useTheme();
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [editing, setEditing] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const other: CategoryKind = kind === 'expense' ? 'income' : 'expense';

  const { data: all } = useDbQuery(() => categoriesRepository.listTopLevel(kind, { includeArchived: true }), [kind]);
  const list = all?.filter((c) => !c.archived);
  const archived = all?.filter((c) => c.archived) ?? [];
  const totals = useCategoryTotals(kind);
  const otherTotals = useCategoryTotals(other);

  const kindColor = kind === 'expense' ? theme.colors.expense : theme.colors.income;
  const otherColor = kind === 'expense' ? theme.colors.income : theme.colors.expense;

  return (
    <View>
      <PeriodSwitcher />
      <SegmentedControl<CategoryKind>
        value={kind}
        onChange={setKind}
        segments={[
          { value: 'expense', label: t.categories.expense },
          { value: 'income', label: t.categories.income },
        ]}
      />

      <Pressable onPress={() => setKind(other)} style={{ alignItems: 'center', marginBottom: theme.spacing.lg }}>
        <Donut segments={(list ?? []).map((c) => ({ value: totals.byCategory.get(c.id) ?? 0, color: c.color }))}>
          <ThemedText variant="caption">{kind === 'expense' ? t.categories.expense : t.categories.income}</ThemedText>
          <ThemedText variant="title" style={{ color: kindColor }}>
            {formatMoney(totals.total, totals.main)}
          </ThemedText>
          <ThemedText style={{ color: otherColor, fontSize: theme.fontSize.sm }}>
            {formatMoney(otherTotals.total, totals.main)}
          </ThemedText>
          <MaterialCommunityIcons name="swap-horizontal" size={18} color={theme.colors.textMuted} />
        </Donut>
      </Pressable>

      {totals.missingRates.length > 0 && (
        <ThemedText variant="caption" style={{ color: theme.colors.debt, textAlign: 'center', marginBottom: theme.spacing.sm }}>
          {fmt(t.accounts.missingRates, { list: totals.missingRates.join(', ') })}
        </ThemedText>
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {(list ?? []).map((c) => (
          <CategoryTile key={c.id} category={c} amount={totals.byCategory.get(c.id) ?? 0} editing={editing} />
        ))}
        <Pressable
          onPress={() => router.push({ pathname: '/category/[id]', params: { id: 'new', kind } })}
          style={{ width: TILE, alignItems: 'center', paddingVertical: theme.spacing.sm, gap: theme.spacing.xs }}
        >
          <ThemedText variant="caption"> </ThemedText>
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2,
              borderStyle: 'dashed',
              borderColor: theme.colors.border,
            }}
          >
            <MaterialCommunityIcons name="plus" size={26} color={theme.colors.textMuted} />
          </View>
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: theme.spacing.lg, gap: theme.spacing.md }}>
        <ThemedText variant="caption" style={{ flex: 1 }}>
          {editing ? t.categories.hintEdit : t.categories.hintTap}
        </ThemedText>
        <Pressable onPress={() => setEditing((v) => !v)} style={{ padding: theme.spacing.sm }}>
          <ThemedText style={{ color: theme.colors.primary }}>{editing ? t.categories.done : t.categories.edit}</ThemedText>
        </Pressable>
      </View>

      {archived.length > 0 && (
        <View style={{ marginTop: theme.spacing.md }}>
          <Pressable onPress={() => setShowArchive((v) => !v)} style={{ paddingVertical: theme.spacing.md }}>
            <ThemedText variant="caption">
              {t.accounts.archive} ({archived.length}) {showArchive ? '▴' : '▾'}
            </ThemedText>
          </Pressable>
          {showArchive && (
            <Card style={{ opacity: 0.7 }}>
              {archived.map((c) => (
                <ListRow
                  key={c.id}
                  left={<IconBadge icon={c.icon} color={c.color} size={32} />}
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
