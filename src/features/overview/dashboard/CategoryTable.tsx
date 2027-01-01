import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ThemedText } from '@/components';
import { formatMoneyWhole } from '@/domain/money';
import { useFilters } from '@/state/FiltersProvider';
import { useTheme } from '@/theme';
import type { Analytics } from '../useAnalytics';
import { Panel } from './Panel';
import { periodWords } from './words';

const NUM = { fontVariant: ['tabular-nums' as const] };
const COLLAPSED = 8;

interface Row {
  id: string;
  name: string;
  color: string;
  cur: number;
  change: number | null;
}

/** «+51 %» red when spending grew, green when it fell. */
function Change({ value }: { value: number | null }) {
  const theme = useTheme();
  const text = value == null ? 'новое' : value === 0 ? '0 %' : `${value > 0 ? '+' : '−'}${Math.abs(value)} %`;
  const color = value == null || value === 0 ? theme.colors.textMuted : value > 0 ? theme.colors.expense : theme.colors.positive;
  return <ThemedText style={[NUM, { fontSize: 13, color, textAlign: 'right' }]}>{text}</ThemedText>;
}

/** Expense categories of the period: amount, bar and change against the same days before. */
export function CategoryTable({ a }: { a: Analytics }) {
  const theme = useTheme();
  const { period } = useFilters();
  const words = periodWords(period);
  const [all, setAll] = useState(false);

  const byId = new Map(a.compare.map((r) => [r.categoryId, r]));
  const rows: Row[] = a.tree.map((n) => {
    const c = a.categoryById.get(n.id);
    const cmp = byId.get(n.id);
    return {
      id: n.id || 'none',
      name: c?.name ?? 'Без категории',
      color: theme.cat(c?.color ?? theme.colors.transfer),
      cur: n.value,
      change: a.windows ? (cmp ? cmp.change : null) : null,
    };
  });
  const comparing = !!a.windows;
  const max = Math.max(1, ...rows.map((r) => r.cur));
  const shown = all ? rows : rows.slice(0, COLLAPSED);
  const money = (v: number) => formatMoneyWhole(v);

  const more = rows.length > COLLAPSED && (
    <Pressable onPress={() => setAll((v) => !v)} accessibilityRole="button" style={{ paddingTop: 10, alignSelf: 'flex-start' }}>
      <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.primary }}>{all ? 'Свернуть' : `Показать все ${rows.length}`}</ThemedText>
    </Pressable>
  );

  if (rows.length === 0) {
    return (
      <Panel title="Категории">
        <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>Расходов за этот период нет.</ThemedText>
      </Panel>
    );
  }

  return (
    <Panel title="Категории" note={comparing ? words.toPrev.toLowerCase() : undefined} style={{ paddingBottom: 8 }}>
      <View style={{ marginTop: -4 }}>
        {shown.map((r) => (
          <View key={r.id} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: theme.colors.surface2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: r.color }} />
              <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>{r.name}</ThemedText>
              <ThemedText style={[NUM, { fontSize: 15, fontWeight: '600' }]}>{money(r.cur)}</ThemedText>
              {comparing && (
                <View style={{ width: 56 }}>
                  <Change value={r.change} />
                </View>
              )}
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.colors.surface2, marginTop: 8, marginLeft: 20 }}>
              <View style={{ width: `${(r.cur / max) * 100}%`, height: 6, borderRadius: 3, backgroundColor: r.color }} />
            </View>
          </View>
        ))}
        <View>{more}</View>
      </View>
    </Panel>
  );
}
