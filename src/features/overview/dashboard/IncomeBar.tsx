import { View } from 'react-native';
import Svg, { ClipPath, Defs, G, Line, Pattern, Rect } from 'react-native-svg';

import type { Minor } from '@/domain/money';
import { useTheme } from '@/theme';
import type { Analytics } from '../useAnalytics';
import { useWidth } from './Panel';

/** Categories shown one by one in the bar and its legend; the rest are summed as «Другое». */
const MAX_SEGMENTS = 7;

export interface HeroSegment {
  id: string;
  name: string;
  color: string;
  value: Minor;
}

/** Expense categories for the bar: the biggest ones, the rest as one grey «Другое». */
export function useHeroSegments(a: Analytics): HeroSegment[] {
  const theme = useTheme();
  const top = a.tree.slice(0, MAX_SEGMENTS);
  const rest = a.tree.slice(MAX_SEGMENTS).reduce((s, n) => s + n.value, 0);
  const out: HeroSegment[] = top.map((n) => {
    const c = a.categoryById.get(n.id);
    return { id: n.id || 'none', name: c?.name ?? 'Без категории', color: theme.cat(c?.color ?? theme.colors.transfer), value: n.value };
  });
  if (rest > 0) out.push({ id: 'other', name: 'Другое', color: theme.colors.transfer, value: rest });
  return out;
}

/**
 * Horizontal bar where the whole width is the period's income: one segment per expense category,
 * the hatched rest is what is left. When expenses are bigger than income the bar is all expenses.
 */
export function IncomeBar({ segments, income, expense, height }: { segments: HeroSegment[]; income: Minor; expense: Minor; height: number }) {
  const theme = useTheme();
  const [w, onLayout] = useWidth();
  const scale = Math.max(income, expense, 1);
  const r = height >= 40 ? 12 : 9;
  const gap = 2;
  const starts = segments.map((_, i) => segments.slice(0, i).reduce((sum, s) => sum + (s.value / scale) * w, 0));
  const rects = segments.map((s, i) => ({ ...s, x: starts[i]!, width: Math.max(0, (s.value / scale) * w - gap) }));
  const leftShare = income > expense ? (income - expense) / scale : 0;
  const label = `Полоса дохода: ${Math.round(Math.min(1, expense / scale) * 100)} % ушло на расходы${leftShare > 0 ? `, ${Math.round(leftShare * 100)} % осталось` : ''}`;
  return (
    <View onLayout={onLayout} accessibilityRole="image" accessibilityLabel={label} style={{ height }}>
      {w > 0 && (
        <Svg width={w} height={height}>
          <Defs>
            <ClipPath id="heroClip">
              <Rect x={0} y={0} width={w} height={height} rx={r} ry={r} />
            </ClipPath>
            <Pattern id="heroHatch" patternUnits="userSpaceOnUse" width={11} height={11} patternTransform="rotate(45)">
              <Rect x={0} y={0} width={11} height={11} fill={theme.colors.incomeSoft} />
              <Line x1={0} y1={0} x2={0} y2={11} stroke={theme.colors.income} strokeOpacity={theme.dark ? 0.28 : 0.16} strokeWidth={10} />
            </Pattern>
          </Defs>
          <G clipPath="url(#heroClip)">
            {/* Under the hatch, so the rest stays visible even where patterns are not drawn. */}
            <Rect x={0} y={0} width={w} height={height} fill={theme.colors.incomeSoft} />
            <Rect x={0} y={0} width={w} height={height} fill={leftShare > 0 ? 'url(#heroHatch)' : theme.colors.surface2} />
            {rects.map((s) => (
              <Rect key={s.id} x={s.x} y={0} width={s.width} height={height} fill={s.color} />
            ))}
          </G>
        </Svg>
      )}
    </View>
  );
}
