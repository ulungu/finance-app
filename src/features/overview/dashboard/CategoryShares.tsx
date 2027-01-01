import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Donut, ThemedText, lineIcon } from '@/components';
import { formatMoneyWhole } from '@/domain/money';
import { t } from '@/i18n';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme, withAlpha } from '@/theme';
import type { Analytics } from '../useAnalytics';
import { ShowAll } from './Categories';
import { useHeroSegments } from './categorySegments';
import { Panel, markHandlers, useWidth } from './Panel';

const COLLAPSED = 6;

/** «Доли категорий»: a ring of the period's expenses and, next to it, every category with its sum and share. */
export function CategoryShares({
  a,
  kind = 'expense',
  onLongPress,
}: {
  a: Analytics;
  kind?: 'expense' | 'income';
  /** App: long press on a category opens its sheet. */
  onLongPress?: (categoryId: string) => void;
}) {
  const theme = useTheme();
  const segments = useHeroSegments(a, kind);
  const { mask } = useMoneyMask();
  const total = kind === 'income' ? a.income : a.expense;
  // The closed amounts lock hides every income figure.
  const money = (v: number) => mask(formatMoneyWhole(v, a.main), kind === 'income');
  const [all, setAll] = useState(false);
  const [mark, setMark] = useState<string | null>(null);
  const [w, onLayout] = useWidth();
  const side = w >= 400;
  const rows = (kind === 'income' ? a.incomeTree : a.tree).map((n) => {
    const c = a.categoryById.get(n.id);
    return {
      id: n.id || 'none',
      name: c?.name ?? t.overview.noCategory,
      icon: lineIcon(c?.icon ?? 'help-circle-outline'),
      color: theme.cat(c?.color ?? theme.colors.transfer),
      value: n.value,
      pct: total > 0 ? (n.value / total) * 100 : 0,
    };
  });
  // Small categories share one grey slice of the ring: it marks them all, each of them marks it.
  const sliceOf = (id: string) => (segments.some((s) => s.id === id) ? id : 'other');
  const marked = rows.find((r) => r.id === mark) ?? segments.find((s) => s.id === mark);
  const markedSlice = marked ? sliceOf(marked.id) : null;
  const isMarked = (id: string) => !!marked && (marked.id === id || (marked.id === 'other' && sliceOf(id) === 'other'));
  const pctText = (pct: number) => (pct > 0 && pct < 1 ? '<1 %' : `${Math.round(pct)} %`);

  return (
    <Panel title={t.overview.dash.shares} style={{ flexGrow: 1 }}>
      <View onLayout={onLayout}>
        {rows.length === 0 ? (
          <ThemedText variant="caption">{t.overview.empty}</ThemedText>
        ) : (
          <View style={{ flexDirection: side ? 'row' : 'column', gap: side ? 24 : 16, alignItems: side ? 'flex-start' : 'center' }}>
            <Donut
              size={168}
              stroke={20}
              setMark={setMark}
              segments={segments.map((s) => ({ id: s.id, value: s.value, color: markedSlice && markedSlice !== s.id ? withAlpha(s.color, 0.3) : s.color }))}
            >
              <View style={{ width: 116, alignItems: 'center' }}>
                <ThemedText numberOfLines={1} variant="caption">{marked ? marked.name : t.categories[kind]}</ThemedText>
                <ThemedText numberOfLines={1} style={{ fontSize: 15, fontWeight: '600', color: marked ? theme.colors.text : theme.colors[kind] }}>
                  {money(marked ? marked.value : total)}
                </ThemedText>
                {marked && total > 0 && <ThemedText variant="caption">{pctText((marked.value / total) * 100)}</ThemedText>}
              </View>
            </Donut>
            <View style={side ? { flex: 1, minWidth: 0 } : { alignSelf: 'stretch' }}>
              {(all ? rows : rows.slice(0, COLLAPSED)).map((r) => (
                <Pressable key={r.id} {...markHandlers(r.id, setMark)} onLongPress={onLongPress && r.id !== 'none' ? () => onLongPress(r.id) : undefined} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: 10, backgroundColor: isMarked(r.id) ? theme.colors.surface2 : undefined }}>
                  <MaterialCommunityIcons name={r.icon} size={18} color={r.color} />
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{r.name}</ThemedText>
                      <ThemedText style={{ fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{money(r.value)}</ThemedText>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: isMarked(r.id) ? theme.colors.border : theme.colors.surface2, overflow: 'hidden' }}>
                        <View style={{ width: `${r.pct}%`, height: 6, backgroundColor: r.color }} />
                      </View>
                      <ThemedText style={{ width: 40, textAlign: 'right', fontSize: 13, color: theme.colors.textMuted, fontVariant: ['tabular-nums'] }}>{pctText(r.pct)}</ThemedText>
                    </View>
                  </View>
                </Pressable>
              ))}
              {rows.length > COLLAPSED && <ShowAll all={all} count={rows.length} onPress={() => setAll((v) => !v)} />}
            </View>
          </View>
        )}
      </View>
    </Panel>
  );
}
