import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { ThemedText } from '@/components';
import { formatMoneyWhole } from '@/domain/money';
import { useFilters } from '@/state/FiltersProvider';
import { useTheme } from '@/theme';
import type { Analytics } from '../useAnalytics';
import { Panel, useWidth } from './Panel';
import { daysWord, periodWords } from './words';

const NUM = { fontVariant: ['tabular-nums' as const] };
const COLLAPSED = 8;

interface Row {
  id: string;
  name: string;
  color: string;
  cur: number;
  change: number | null;
  trend: number[] | null;
}

function Spark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const pts = values.map((v, i) => `${2 + i * 13.6},${max === min ? 10 : 18 - ((v - min) / (max - min)) * 16}`).join(' ');
  return (
    <Svg width={72} height={20} aria-hidden>
      <Polyline points={pts} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
    </Svg>
  );
}

/** «+51 %» red when spending grew, green when it fell. */
function Change({ value, small = false }: { value: number | null; small?: boolean }) {
  const theme = useTheme();
  const text = value == null ? 'новое' : value === 0 ? '0 %' : `${value > 0 ? '+' : '−'}${Math.abs(value)} %`;
  const color = value == null || value === 0 ? theme.colors.textMuted : value > 0 ? theme.colors.expense : theme.colors.positive;
  return <ThemedText style={[NUM, { fontSize: small ? 13 : 14, fontWeight: small ? '400' : '600', color, textAlign: 'right' }]}>{text}</ThemedText>;
}

/** Expense categories of the period: share, amount, change against the same days before and a half-year trend. */
export function CategoryTable({ a, compact = false }: { a: Analytics; compact?: boolean }) {
  const theme = useTheme();
  const { period } = useFilters();
  const words = periodWords(period);
  const [all, setAll] = useState(false);
  const [w, onLayout] = useWidth();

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
      trend: cmp ? cmp.trend : null,
    };
  });
  const comparing = !!a.windows;
  const max = Math.max(1, ...rows.map((r) => r.cur));
  const shown = all ? rows : rows.slice(0, COLLAPSED);
  const note = !comparing
    ? undefined
    : a.ongoing && a.passedDays > 0
      ? `сравнение за те же ${a.passedDays} ${daysWord(a.passedDays)}`
      : `сравнение ${words.withPrev}`;
  const showTrend = !compact && w >= 640;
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

  if (compact) {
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
                    <Change value={r.change} small />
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

  const head = { fontSize: 12, color: theme.colors.textMuted } as const;
  return (
    <Panel title="Категории" note={note} style={{ flex: 1 }}>
      <View onLayout={onLayout}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingBottom: 8 }}>
          <ThemedText style={[head, { width: 150 }]}>Категория</ThemedText>
          <View style={{ flex: 1 }} />
          <ThemedText style={[head, { width: 130, textAlign: 'right' }]}>Сумма</ThemedText>
          {comparing && <ThemedText style={[head, { width: 84, textAlign: 'right' }]}>{words.toPrev}</ThemedText>}
          {showTrend && <ThemedText style={[head, { width: 72, textAlign: 'right' }]}>Полгода</ThemedText>}
        </View>
        {shown.map((r) => (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 11, borderTopWidth: 1, borderTopColor: theme.colors.surface2 }}>
            <View style={{ width: 150, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: r.color }} />
              <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{r.name}</ThemedText>
            </View>
            <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: theme.colors.surface2 }} aria-hidden>
              <View style={{ width: `${(r.cur / max) * 100}%`, height: 8, borderRadius: 4, backgroundColor: r.color }} />
            </View>
            <ThemedText numberOfLines={1} style={[NUM, { width: 130, textAlign: 'right', fontSize: 14, fontWeight: '600' }]}>
              {money(r.cur)}{' '}
              <ThemedText style={[NUM, { fontSize: 12, fontWeight: '400', color: theme.colors.textMuted }]}>
                {a.expense > 0 ? `${Math.round((r.cur / a.expense) * 100)} %` : ''}
              </ThemedText>
            </ThemedText>
            {comparing && (
              <View style={{ width: 84 }}>
                <Change value={r.change} />
              </View>
            )}
            {showTrend && <View style={{ width: 72, alignItems: 'flex-end' }}>{r.trend ? <Spark values={r.trend} color={theme.colors.textMuted} /> : null}</View>}
          </View>
        ))}
        {more}
      </View>
    </Panel>
  );
}
