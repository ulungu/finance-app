import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { ThemedText, lineIcon, periodLabel } from '@/components';
import { formatMoneyWhole } from '@/domain/money';
import { useDbQuery } from '@/hooks';
import { t } from '@/i18n';
import { categoriesRepository } from '@/repositories/categories';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { useCategoryTotals } from './useCategoryTotals';

/**
 * Desktop left panel (style Б «Веб: операции и ввод»): the period, «Потрачено X из Y» with a colour strip,
 * and the expense categories with their totals, biggest first. A click on a category filters the feed by it.
 */
export function CategoriesPanel({ selectedId, onSelect }: { selectedId: string | null; onSelect: (id: string | null) => void }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const { period } = useFilters();
  const { data: expense } = useDbQuery(() => categoriesRepository.listTopLevel('expense'));
  const totals = useCategoryTotals('expense');
  const income = useCategoryTotals('income');

  const list = [...(expense ?? [])]
    .map((c) => ({ c, spent: totals.byCategory.get(c.id) ?? 0 }))
    .sort((a, b) => b.spent - a.spent);
  const spent = totals.total;
  const base = Math.max(spent, income.total);

  return (
    <View
      accessibilityLabel={t.categories.panelLabel}
      style={{ backgroundColor: theme.colors.surface, borderRadius: 26, padding: 18, gap: 14 }}
    >
      <ThemedText style={{ fontSize: 17, fontWeight: '600' }}>{periodLabel(period)}</ThemedText>
      <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>
        {t.categories.spent}{' '}
        <ThemedText style={{ fontSize: 22, fontWeight: '600' }}>{formatMoneyWhole(spent)}</ThemedText>
        {income.total > 0 ? ` ${t.categories.of} ${mask(formatMoneyWhole(income.total))}` : ''}
      </ThemedText>
      <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 2, backgroundColor: theme.colors.surface2 }}>
        {list
          .filter((x) => x.spent > 0)
          .map((x) => (
            <View key={x.c.id} style={{ flex: x.spent, backgroundColor: theme.cat(x.c.color) }} />
          ))}
        {base > spent && <View style={{ flex: base - spent, backgroundColor: theme.colors.surface2 }} />}
      </View>
      <View>
        {list.map(({ c, spent: amount }, i) => {
          const selected = selectedId === c.id;
          return (
            <Pressable
              key={c.id}
              onPress={() => onSelect(selected ? null : c.id)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${c.name}, ${formatMoneyWhole(amount)}`}
              style={({ hovered }: { hovered?: boolean }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                minHeight: 40,
                paddingVertical: 8,
                paddingHorizontal: 6,
                borderRadius: 12,
                borderTopWidth: i === 0 || selected ? 0 : 1,
                borderTopColor: theme.colors.background,
                backgroundColor: selected ? theme.colors.primarySoft : hovered ? theme.colors.background : 'transparent',
              })}
            >
              <MaterialCommunityIcons name={lineIcon(c.icon)} size={20} color={theme.cat(c.color)} />
              <ThemedText
                numberOfLines={1}
                style={{ flex: 1, fontSize: 14, color: selected ? theme.colors.primaryInk : theme.colors.text }}
              >
                {c.name}
              </ThemedText>
              <ThemedText
                style={{
                  fontSize: 14,
                  fontWeight: '600',
                  color: selected ? theme.colors.primaryInk : amount > 0 ? theme.colors.text : theme.colors.textMuted,
                }}
              >
                {formatMoneyWhole(amount)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      {selectedId && <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>{t.categories.panelHint}</ThemedText>}
    </View>
  );
}
