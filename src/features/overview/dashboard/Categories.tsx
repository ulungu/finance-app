import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { ThemedText } from '@/components';
import type { Category } from '@/db/schema';
import type { CompareRow, PlanRow } from '@/domain/analytics';
import type { CurrencyCode } from '@/domain/currency';
import { formatMoneyWhole } from '@/domain/money';
import { fmt, t } from '@/i18n';
import { useTheme } from '@/theme';
import { Panel, useWidth } from './Panel';
import { monthNom } from './words';

/** «Показать все 12» / «Свернуть» under a shortened list. */
export function ShowAll({ all, count, onPress }: { all: boolean; count: number; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ paddingTop: 10, alignSelf: 'flex-start' }}>
      <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.primary }}>{all ? 'Свернуть' : `Показать все ${count}`}</ThemedText>
    </Pressable>
  );
}

function Spark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const pts = values.map((v, i) => `${2 + i * 14},${max === min ? 9 : 16 - ((v - min) / (max - min)) * 14}`).join(' ');
  return (
    <Svg width={2 + (values.length - 1) * 14 + 4} height={18}>
      <Polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  );
}

const COMPARE_COLLAPSED = 7;

/** Each category this period next to the previous one, with the difference and a half-year trend. */
export function CompareTable({
  rows,
  categoryById,
  title,
  sameDays = false,
  trend = true,
}: {
  rows: CompareRow[] | null;
  categoryById: Map<string, Category>;
  title: string;
  /** The period is not over: both columns cover the same number of days. */
  sameDays?: boolean;
  /** False while there is only one month of data: a trend would be a flat line with a jump. */
  trend?: boolean;
}) {
  const theme = useTheme();
  const [w, onLayout] = useWidth();
  const [all, setAll] = useState(false);
  // On a narrow card the extra columns would squeeze the names away.
  const showPrev = w >= 400;
  const showTrend = trend && w >= 506;
  const nothingBefore = !!rows && rows.length > 0 && rows.every((r) => r.prev === 0);
  const head = { fontSize: 12, color: theme.colors.textMuted } as const;
  const num = { fontSize: 14, textAlign: 'right', fontVariant: ['tabular-nums' as const] } as const;
  const W = { money: 84, change: 92, trend: 76 };
  const shown = all ? rows : rows?.slice(0, COMPARE_COLLAPSED);
  return (
    <Panel title={title} note={rows && sameDays && !nothingBefore ? t.overview.dash.compareNote : undefined} style={{ flexGrow: 1 }}>
      <View onLayout={onLayout}>
        {rows == null ? (
          <ThemedText variant="caption">{t.overview.dash.compareNone}</ThemedText>
        ) : rows.length === 0 ? (
          <ThemedText variant="caption">{t.overview.empty}</ThemedText>
        ) : (
          <>
            {nothingBefore && (
              <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted, marginBottom: 12 }}>
                Сравнивать пока не с чем: за прошлый период трат не записано. Разница появится здесь сама.
              </ThemedText>
            )}
            <View style={{ flexDirection: 'row', paddingBottom: 6, gap: 10 }}>
              <ThemedText style={[head, { flex: 1 }]}>{t.overview.dash.colCategory}</ThemedText>
              <ThemedText style={[head, { width: W.money, textAlign: 'right' }]}>{t.overview.dash.colNow}</ThemedText>
              {showPrev && <ThemedText style={[head, { width: W.money, textAlign: 'right' }]}>Было</ThemedText>}
              <ThemedText style={[head, { width: W.change, textAlign: 'right' }]}>{t.overview.dash.colChange}</ThemedText>
              {showTrend && <ThemedText style={[head, { width: W.trend }]}>{t.overview.dash.colTrend}</ThemedText>}
            </View>
            {shown!.map((r) => {
              const c = categoryById.get(r.categoryId);
              const color = theme.cat(c?.color ?? theme.colors.transfer);
              const ch = r.change;
              return (
                <View key={r.categoryId || 'none'} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
                  <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color }} />
                    <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{c?.name ?? t.overview.noCategory}</ThemedText>
                  </View>
                  <ThemedText style={[num, { width: W.money }]}>{formatMoneyWhole(r.cur)}</ThemedText>
                  {showPrev && <ThemedText style={[num, { width: W.money, color: theme.colors.textMuted }]}>{r.prev > 0 ? formatMoneyWhole(r.prev) : '—'}</ThemedText>}
                  <ThemedText
                    style={[num, { width: W.change, fontWeight: '600', color: ch == null || ch === 0 ? theme.colors.textMuted : ch > 0 ? theme.colors.expense : theme.colors.positive }]}
                  >
                    {ch == null ? (nothingBefore ? '—' : t.overview.dash.new) : ch === 0 ? '0 %' : `${ch > 0 ? '▲ +' : '▼ −'}${Math.abs(ch)} %`}
                  </ThemedText>
                  {showTrend && (
                    <View style={{ width: W.trend }}>
                      <Spark values={r.trend} color={color} />
                    </View>
                  )}
                </View>
              );
            })}
            {rows.length > COMPARE_COLLAPSED && <ShowAll all={all} count={rows.length} onPress={() => setAll((v) => !v)} />}
          </>
        )}
      </View>
    </Panel>
  );
}

const PLANS_COLLAPSED = 5;

/** Budget categories: spent of the plan, with a mark where the spending should be by today. */
export function PlanFact({ rows, share, categoryById, main, month }: { rows: PlanRow[]; share: number; categoryById: Map<string, Category>; main: CurrencyCode; month: string }) {
  const theme = useTheme();
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, PLANS_COLLAPSED);
  const num = { fontSize: 13, fontVariant: ['tabular-nums' as const] };
  const status = { ok: t.overview.dash.ok, fast: t.overview.dash.fast, over: t.overview.dash.over };
  return (
    <Panel title={t.overview.dash.planFact} note={rows.length && share > 0 && share < 1 ? 'черта: где надо быть сегодня' : undefined} style={{ flexGrow: 1 }}>
      {rows.length === 0 ? (
        <View style={{ gap: 14, alignItems: 'flex-start' }}>
          <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>
            {`Лимитов на ${monthNom(month)} нет. Задайте их, и здесь будет видно, где тратите быстрее плана.`}
          </ThemedText>
          <Pressable
            onPress={() => router.navigate('/budget')}
            accessibilityRole="button"
            style={({ hovered }) => ({ height: 38, paddingHorizontal: 16, borderRadius: 10, justifyContent: 'center', backgroundColor: hovered ? theme.colors.surface2 : theme.colors.primarySoft })}
          >
            <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.primaryInk }}>Задать лимиты</ThemedText>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: 18 }}>
          {shown.map((r) => {
            const c = categoryById.get(r.categoryId);
            const over = r.status === 'over';
            const color = over ? theme.colors.expense : theme.cat(c?.color ?? theme.colors.transfer);
            const left = r.plan - r.spent;
            return (
              <View key={r.categoryId} style={{ gap: 7 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
                  <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 15, fontWeight: '500' }}>{c?.name ?? t.overview.noCategory}</ThemedText>
                  <ThemedText style={{ fontSize: 13, color: r.status === 'ok' ? theme.colors.textMuted : theme.colors.expense, fontWeight: r.status === 'ok' ? '400' : '600' }}>
                    {status[r.status]}
                  </ThemedText>
                </View>
                <View style={{ height: 12, borderRadius: 6, backgroundColor: theme.colors.surface2 }}>
                  <View style={{ width: `${Math.min(1, r.spent / r.plan) * 100}%`, height: 12, borderRadius: 6, backgroundColor: color }} />
                  {share > 0 && share < 1 && (
                    <View style={{ position: 'absolute', left: `${share * 100}%`, top: -4, bottom: -4, width: 2, marginLeft: -1, borderRadius: 1, backgroundColor: theme.colors.text }} />
                  )}
                </View>
                {/* The sums have a line of their own and wrap, so a long plan is never cut. */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12, rowGap: 2 }}>
                  <ThemedText style={[num, { color: theme.colors.text }]}>
                    {fmt(t.overview.dash.ofPlan, { spent: formatMoneyWhole(r.spent), plan: formatMoneyWhole(r.plan, main) })}
                  </ThemedText>
                  <ThemedText style={[num, { color: theme.colors.textMuted }]}>
                    {left >= 0 ? `осталось ${formatMoneyWhole(left, main)}` : `сверх плана ${formatMoneyWhole(-left, main)}`}
                  </ThemedText>
                </View>
              </View>
            );
          })}
          {rows.length > PLANS_COLLAPSED && <ShowAll all={all} count={rows.length} onPress={() => setAll((v) => !v)} />}
        </View>
      )}
    </Panel>
  );
}
