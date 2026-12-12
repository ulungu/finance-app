import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { ThemedText } from '@/components';
import type { Category } from '@/db/schema';
import type { CompareRow, PlanRow, TreeNode } from '@/domain/analytics';
import type { CurrencyCode } from '@/domain/currency';
import { formatMoneyWhole } from '@/domain/money';
import { fmt, t } from '@/i18n';
import { useTheme } from '@/theme';
import { Panel, useWidth } from './Panel';
import { monthNom } from './words';

interface Tile {
  id: string;
  value: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Squarified treemap: rows of tiles whose sides stay as close to square as possible. */
function squarify(items: { id: string; value: number }[], W: number, H: number): Tile[] {
  const list = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  let rest = list.reduce((s, i) => s + i.value, 0);
  const out: Tile[] = [];
  let x = 0;
  let y = 0;
  let w = W;
  let h = H;
  let idx = 0;
  while (idx < list.length && rest > 0) {
    const vertical = w >= h;
    const side = vertical ? h : w;
    let row: typeof list = [];
    let sum = 0;
    let best = Infinity;
    for (let j = idx; j < list.length; j++) {
      const next = [...row, list[j]!];
      const s2 = sum + list[j]!.value;
      const thick = (s2 / rest) * (vertical ? w : h);
      const worst = Math.max(...next.map((it) => {
        const l = (it.value / s2) * side;
        return Math.max(thick / l, l / thick);
      }));
      if (worst > best && row.length) break;
      best = worst;
      row = next;
      sum = s2;
    }
    const thick = (sum / rest) * (vertical ? w : h);
    let off = 0;
    for (const it of row) {
      const l = (it.value / sum) * side;
      out.push(vertical ? { ...it, x, y: y + off, w: thick, h: l } : { ...it, x: x + off, y, w: l, h: thick });
      off += l;
    }
    if (vertical) {
      x += thick;
      w -= thick;
    } else {
      y += thick;
      h -= thick;
    }
    rest -= sum;
    idx += row.length;
  }
  return out;
}

/** «Куда ушли деньги»: categories as tiles sized by the amount; a click opens the subcategories. */
export function CategoryTiles({ tree, categoryById, main }: { tree: TreeNode[]; categoryById: Map<string, Category>; main: CurrencyCode }) {
  const theme = useTheme();
  const [w, onLayout] = useWidth();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = tree.find((n) => n.id === openId);
  const H = 280;
  const items = open ? open.children : tree;
  const total = items.reduce((s, i) => s + i.value, 0);
  const tiles = w > 0 ? squarify(items, w, H) : [];
  const nameOf = (id: string) => (id ? categoryById.get(id)?.name ?? t.overview.noCategory : open ? t.overview.dash.noSub : t.overview.noCategory);
  const colorOf = (id: string) => theme.cat(categoryById.get(open ? open.id : id)?.color ?? theme.colors.transfer);
  const biggest = items[0]?.value ?? 1;

  return (
    <Panel
      title={t.overview.dash.tiles}
      note={
        open ? (
          <Pressable onPress={() => setOpenId(null)} accessibilityRole="button">
            <ThemedText style={{ fontSize: 13, color: theme.colors.primary, fontWeight: '500' }}>
              {fmt(t.overview.dash.back, { name: nameOf(open.id) })}
            </ThemedText>
          </Pressable>
        ) : (
          t.overview.dash.tilesNote
        )
      }
      style={{ flex: 1 }}
    >
      {tree.length === 0 ? (
        <ThemedText variant="caption">{t.overview.empty}</ThemedText>
      ) : (
        <View onLayout={onLayout} style={{ height: H }}>
          {tiles.map((tile) => {
            const node = open ? undefined : tree.find((n) => n.id === tile.id);
            const canOpen = !!node && node.children.length > 1;
            const pct = Math.round((tile.value / total) * 100);
            const big = tile.w > 96 && tile.h > 46;
            const opacity = open ? 0.55 + 0.45 * (tile.value / biggest) : 1;
            return (
              <Pressable
                key={tile.id || 'none'}
                disabled={!canOpen}
                onPress={() => setOpenId(tile.id)}
                accessibilityLabel={`${nameOf(tile.id)}: ${formatMoneyWhole(tile.value, main)}, ${pct} %`}
                style={({ hovered }) => ({
                  position: 'absolute',
                  left: tile.x + 1.5,
                  top: tile.y + 1.5,
                  width: Math.max(0, tile.w - 3),
                  height: Math.max(0, tile.h - 3),
                  borderRadius: 10,
                  padding: big ? 10 : 6,
                  backgroundColor: colorOf(tile.id),
                  opacity: hovered && canOpen ? opacity * 0.85 : opacity,
                  overflow: 'hidden',
                  cursor: canOpen ? 'pointer' : 'auto',
                })}
              >
                {big ? (
                  <>
                    <ThemedText numberOfLines={1} style={{ color: theme.colors.surface, fontWeight: '600', fontSize: 14 }}>{nameOf(tile.id)}</ThemedText>
                    <ThemedText numberOfLines={1} style={{ color: theme.colors.surface, fontSize: 12 }}>
                      {formatMoneyWhole(tile.value, main)} · {pct} %
                    </ThemedText>
                  </>
                ) : tile.w > 34 && tile.h > 20 ? (
                  <ThemedText numberOfLines={1} style={{ color: theme.colors.surface, fontSize: 11, fontWeight: '600' }}>{pct}%</ThemedText>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      )}
    </Panel>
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

/** Each category this period next to the same days of the previous one, with a half-year trend. */
export function CompareTable({
  rows,
  categoryById,
  main,
  title,
}: {
  rows: CompareRow[] | null;
  categoryById: Map<string, Category>;
  main: CurrencyCode;
  title: string;
}) {
  const theme = useTheme();
  const [w, onLayout] = useWidth();
  // On a phone-wide card the half-year trend would squeeze the names away.
  const trend = w === 0 || w >= 420;
  const cell = { fontSize: 14 } as const;
  return (
    <Panel title={title} note={rows ? t.overview.dash.compareNote : undefined} style={{ flex: 1 }}>
      <View onLayout={onLayout} style={{ marginBottom: -12 }} />
      {rows == null ? (
        <ThemedText variant="caption">{t.overview.dash.compareNone}</ThemedText>
      ) : rows.length === 0 ? (
        <ThemedText variant="caption">{t.overview.empty}</ThemedText>
      ) : (
        <View>
          <View style={{ flexDirection: 'row', paddingBottom: 6, gap: 10 }}>
            <ThemedText variant="caption" style={{ flex: 1, fontSize: 12 }}>{t.overview.dash.colCategory}</ThemedText>
            <ThemedText variant="caption" style={{ width: 96, fontSize: 12, textAlign: 'right' }}>{t.overview.dash.colNow}</ThemedText>
            <ThemedText variant="caption" style={{ width: 70, fontSize: 12, textAlign: 'right' }}>{t.overview.dash.colChange}</ThemedText>
            {trend && <ThemedText variant="caption" style={{ width: 80, fontSize: 12 }}>{t.overview.dash.colTrend}</ThemedText>}
          </View>
          {rows.slice(0, 7).map((r) => {
            const c = categoryById.get(r.categoryId);
            const color = theme.cat(c?.color ?? theme.colors.transfer);
            const ch = r.change;
            return (
              <View key={r.categoryId || 'none'} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color }} />
                  <ThemedText numberOfLines={1} style={[cell, { flex: 1 }]}>{c?.name ?? t.overview.noCategory}</ThemedText>
                </View>
                <ThemedText style={[cell, { width: 96, textAlign: 'right' }]}>{formatMoneyWhole(r.cur, main)}</ThemedText>
                <ThemedText
                  style={[
                    cell,
                    { width: 70, textAlign: 'right', fontWeight: '600', color: ch == null || ch === 0 ? theme.colors.textMuted : ch > 0 ? theme.colors.expense : theme.colors.income },
                  ]}
                >
                  {ch == null ? t.overview.dash.new : ch === 0 ? '0 %' : `${ch > 0 ? '▲ +' : '▼ −'}${Math.abs(ch)} %`}
                </ThemedText>
                {trend && (
                  <View style={{ width: 80 }}>
                    <Spark values={r.trend} color={color} />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </Panel>
  );
}

/** Budget categories: spent of the plan, with a mark where the spending should be by today. */
export function PlanFact({ rows, share, categoryById, main, month }: { rows: PlanRow[]; share: number; categoryById: Map<string, Category>; main: CurrencyCode; month: string }) {
  const theme = useTheme();
  const status = { ok: t.overview.dash.ok, fast: t.overview.dash.fast, over: t.overview.dash.over };
  return (
    <Panel title={t.overview.dash.planFact} note={rows.length ? 'черта: где надо быть сегодня' : undefined}>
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
        rows.slice(0, 8).map((r) => {
          const c = categoryById.get(r.categoryId);
          const m = Math.max(r.plan, r.spent);
          const color = r.status === 'over' ? theme.colors.expense : theme.cat(c?.color ?? theme.colors.transfer);
          return (
            <View key={r.categoryId} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 118 }}>
                <ThemedText numberOfLines={1} style={{ fontSize: 14 }}>{c?.name ?? t.overview.noCategory}</ThemedText>
                <ThemedText variant="caption" numberOfLines={1} style={{ fontSize: 12 }}>
                  {fmt(t.overview.dash.ofPlan, { spent: formatMoneyWhole(r.spent, main), plan: formatMoneyWhole(r.plan, main) })}
                </ThemedText>
              </View>
              <View style={{ flex: 1, height: 24, justifyContent: 'center' }}>
                <View style={{ width: `${(r.plan / m) * 100}%`, height: 14, borderRadius: 7, backgroundColor: theme.colors.surface2 }}>
                  <View style={{ width: `${(r.spent / r.plan) * 100}%`, height: 14, borderRadius: 7, backgroundColor: color }} />
                  {share > 0 && share < 1 && (
                    <View style={{ position: 'absolute', left: `${share * 100}%`, top: -5, bottom: -5, width: 2, marginLeft: -1, borderRadius: 1, backgroundColor: theme.colors.text }} />
                  )}
                </View>
              </View>
              <ThemedText
                style={{ width: 92, textAlign: 'right', fontSize: 12, color: r.status === 'ok' ? theme.colors.textMuted : theme.colors.expense, fontWeight: r.status === 'ok' ? '400' : '600' }}
              >
                {status[r.status]}
              </ThemedText>
            </View>
          );
        })
      )}
    </Panel>
  );
}
