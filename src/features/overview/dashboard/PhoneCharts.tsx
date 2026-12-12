import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Children, useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Donut, ThemedText, lineIcon } from '@/components';
import { formatMoneyWhole } from '@/domain/money';
import { computeOverview, type OverviewKind } from '@/domain/overview';
import { useMainCurrency, useRates } from '@/hooks';
import { t } from '@/i18n';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { useFeedData } from '../../transactions/useFeedData';
import { BarChart } from '../BarChart';
import { Panel } from './Panel';

const TOP_COLLAPSED = 6;

/** Расход / Доход pills, as on the phone. */
function KindSwitch({ kind, onChange }: { kind: OverviewKind; onChange: (k: OverviewKind) => void }) {
  const theme = useTheme();
  const pill = (k: OverviewKind, label: string) => (
    <Pressable
      key={k}
      onPress={() => onChange(k)}
      accessibilityRole="tab"
      accessibilityState={{ selected: kind === k }}
      style={{ paddingVertical: 5, paddingHorizontal: 14, borderRadius: 14, backgroundColor: kind === k ? theme.colors.surface : 'transparent' }}
    >
      <ThemedText style={{ fontSize: 13, fontWeight: '600', color: kind === k ? (k === 'expense' ? theme.colors.expense : theme.colors.income) : theme.colors.textMuted }}>
        {label}
      </ThemedText>
    </Pressable>
  );
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 2, padding: 3, borderRadius: 17, backgroundColor: theme.colors.surface2 }}>
      {pill('expense', t.categories.expense)}
      {pill('income', t.categories.income)}
    </View>
  );
}

/**
 * The phone «Обзор» charts for the wide dashboard: the period's bars split by category
 * and the categories' shares (ring + list). One Расход / Доход switch drives both.
 */
export function PhoneCharts({ wide, gap }: { wide: boolean; gap: number }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const main = useMainCurrency();
  const rates = useRates();
  const { period } = useFilters();
  const { txs, categoryById } = useFeedData();
  const [kind, setKind] = useState<OverviewKind>('expense');
  const [more, setMore] = useState(false);

  const o = useMemo(() => computeOverview(txs ?? [], kind, period, main, rates), [txs, kind, period, main, rates]);
  const colorOf = (id: string) => theme.cat(categoryById.get(id)?.color ?? theme.colors.transfer);
  const total = kind === 'expense' ? o.expense : o.income;
  // The closed lock hides incomes: every figure of the income view.
  const mi = (text: string) => mask(text, kind === 'income');
  const top = more ? o.top : o.top.slice(0, TOP_COLLAPSED);

  const bars = (
    <Panel
      title={(o.byMonth ? t.overview.dash.byMonths : t.overview.dash.byDays)[kind]}
      note={<KindSwitch kind={kind} onChange={setKind} />}
      style={{ flex: 1 }}
    >
      <ThemedText variant="caption">{t.overview.dash.barsNote}</ThemedText>
      <BarChart buckets={o.buckets} colorOf={colorOf} height={200} mask={mi} />
      <View style={{ flexDirection: 'row', marginTop: 4 }}>
        {(
          [
            [t.overview.avgDay, o.avgDay],
            [o.byMonth ? t.overview.avgMonth : t.overview.today, o.secondary],
            [t.overview.avgWeek, o.avgWeek],
          ] as const
        ).map(([label, value]) => (
          <View key={label} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
            <ThemedText variant="caption">{label}</ThemedText>
            <ThemedText style={{ fontWeight: '600' }}>{mi(formatMoneyWhole(value, main))}</ThemedText>
          </View>
        ))}
      </View>
    </Panel>
  );

  const shares = (
    <Panel title={t.overview.dash.shares} note={wide ? undefined : <KindSwitch kind={kind} onChange={setKind} />} style={{ flex: 1 }}>
      {o.top.length === 0 ? (
        <ThemedText variant="caption">{t.overview.empty}</ThemedText>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
          <Donut size={150} stroke={18} segments={o.top.map((r) => ({ value: r.value, color: colorOf(r.categoryId) }))}>
            <ThemedText variant="caption">{t.categories[kind]}</ThemedText>
            <ThemedText style={{ fontWeight: '600', color: kind === 'expense' ? theme.colors.expense : theme.colors.income }}>
              {mi(formatMoneyWhole(total, main))}
            </ThemedText>
          </Donut>
          <View style={{ flex: 1, minWidth: 220 }}>
            {top.map((row) => {
              const c = categoryById.get(row.categoryId);
              const color = colorOf(row.categoryId);
              return (
                <View key={row.categoryId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                  <MaterialCommunityIcons name={lineIcon(c?.icon ?? 'help-circle-outline')} size={18} color={color} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{c?.name ?? t.overview.noCategory}</ThemedText>
                      <ThemedText style={{ fontSize: 14, fontWeight: '600' }}>{mi(formatMoneyWhole(row.value, main))}</ThemedText>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: theme.colors.surface2, overflow: 'hidden' }}>
                        <View style={{ width: `${row.share * 100}%`, height: 6, backgroundColor: color }} />
                      </View>
                      <ThemedText variant="caption" style={{ width: 36, textAlign: 'right' }}>{Math.round(row.share * 100)}%</ThemedText>
                    </View>
                  </View>
                </View>
              );
            })}
            {o.top.length > TOP_COLLAPSED && (
              <Pressable onPress={() => setMore((v) => !v)} style={{ paddingTop: 8, alignItems: 'center' }}>
                <ThemedText style={{ color: theme.colors.primary }}>{more ? t.overview.less : t.overview.more}</ThemedText>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </Panel>
  );

  return (
    <SideBySide wide={wide} gap={gap}>
      {bars}
      {shares}
    </SideBySide>
  );
}

function SideBySide({ wide, gap, children }: { wide: boolean; gap: number; children: ReactNode }) {
  return (
    <View style={{ flexDirection: wide ? 'row' : 'column', gap, alignItems: 'stretch' }}>
      {Children.toArray(children).map((child, i) => (
        <View key={i} style={wide ? { flex: i === 0 ? 7 : 5, flexBasis: 0, minWidth: 0 } : undefined}>
          {child}
        </View>
      ))}
    </View>
  );
}
