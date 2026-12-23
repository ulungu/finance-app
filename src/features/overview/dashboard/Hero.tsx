import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';
import Svg, { ClipPath, Defs, G, Line, Pattern, Rect } from 'react-native-svg';

import { ThemedText } from '@/components';
import { changePercent } from '@/domain/analytics';
import { formatMoneyWhole, type Minor } from '@/domain/money';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import type { Analytics } from '../useAnalytics';
import { useWidth } from './Panel';
import { periodWords } from './words';

const NUM = { fontVariant: ['tabular-nums' as const] };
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

/** «на 11 % меньше, чем в ноябре» / «как в ноябре»; null when there is nothing to compare with. */
function compareText(cur: number, prev: number, inPrev: string): { text: string; dir: -1 | 0 | 1 } | null {
  const pct = changePercent(cur, prev);
  if (pct == null) return null;
  if (pct === 0) return { text: `как ${inPrev}`, dir: 0 };
  return { text: `на ${Math.abs(pct)} % ${pct > 0 ? 'больше' : 'меньше'}, чем ${inPrev}`, dir: pct > 0 ? 1 : -1 };
}

function Stat({ label, value, color, sub, subColor, compact }: { label: string; value: string; color?: string; sub?: string | null; subColor?: string; compact: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>{label}</ThemedText>
      <ThemedText numberOfLines={1} style={[NUM, { fontSize: compact ? 16 : 20, fontWeight: '600', color: color ?? theme.colors.text }]}>{value}</ThemedText>
      {sub ? <ThemedText style={{ fontSize: 12, color: subColor ?? theme.colors.textMuted }}>{sub}</ThemedText> : null}
    </View>
  );
}

/**
 * Hero of «Обзор»: how much of the period's income is left, the income bar split by expense categories,
 * and a strip with income, expenses and capital. `compact` is the phone-wide version (bar 28 px, no legend).
 */
export function Hero({ a, compact = false }: { a: Analytics; compact?: boolean }) {
  const theme = useTheme();
  const { mask, hidden } = useMoneyMask();
  const { period } = useFilters();
  const words = periodWords(period);
  const segments = useHeroSegments(a);
  const [w, onLayout] = useWidth();
  const side = !compact && w >= 760;

  const left = a.income - a.expense;
  const over = left < 0;
  const kept = a.income > 0 ? Math.round((left / a.income) * 100) : null;
  const prevKept = a.prev && a.prev.income > 0 ? Math.round(((a.prev.income - a.prev.expense) / a.prev.income) * 100) : null;
  const money = (v: Minor) => formatMoneyWhole(v, a.main);

  let title: string;
  let big: string;
  let bigColor: string;
  let line: string | null;
  if (a.income === 0) {
    title = `Доходов ${words.of} пока нет, расходы`;
    big = '−' + money(a.expense);
    bigColor = a.expense > 0 ? theme.colors.expense : theme.colors.text;
    line = null;
  } else if (over) {
    title = `Расходы ${words.of} больше дохода на`;
    big = mask(money(-left));
    bigColor = theme.colors.expense;
    line = hidden ? null : `Потрачено ${Math.round((a.expense / a.income) * 100)} % дохода`;
  } else {
    title = compact ? 'Из дохода осталось' : `Из дохода ${words.of} осталось`;
    big = mask(money(left));
    bigColor = theme.colors.income;
    const before = prevKept != null ? `${words.inPrev}${a.ongoing ? ' к этому дню' : ''} было ${Math.max(0, prevKept)} %` : null;
    // The closed amounts lock hides the share of income too: it would give the income away.
    line = hidden ? null : compact ? `${kept} %${before ? ', ' + before : ''}` : `${kept} % дохода${before ? ', ' + before : ''}`;
  }

  const inc = a.curInWindow && a.prev ? compareText(a.curInWindow.income, a.prev.income, words.inPrev) : null;
  const exp = a.curInWindow && a.prev ? compareText(a.curInWindow.expense, a.prev.expense, words.inPrev) : null;
  const cap = a.capital;
  const capChange = cap.length >= 2 ? cap.at(-1)!.assets - cap.at(-1)!.debts - (cap.at(-2)!.assets - cap.at(-2)!.debts) : null;
  const capitalNow = a.ongoing || !cap.length ? a.net : cap.at(-1)!.assets - cap.at(-1)!.debts;
  // The phone-wide strip has three narrow columns: sums there go without the currency.
  const short = (v: Minor) => (compact ? formatMoneyWhole(v) : money(v));
  const signed = (v: Minor) => (v < 0 ? '−' : '+') + money(Math.abs(v));

  const stats = (
    <View
      style={{
        flexDirection: 'row',
        gap: 12,
        marginTop: compact ? 14 : 22,
        paddingTop: compact ? 12 : 16,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
      }}
    >
      <Stat compact={compact} label="Доходы" value={mask('+' + short(a.income))} color={theme.colors.income} sub={compact || hidden ? null : inc?.text} />
      <Stat
        compact={compact}
        label="Расходы"
        value={'−' + short(a.expense)}
        color={theme.colors.expense}
        sub={compact ? null : exp?.text}
        subColor={exp ? (exp.dir < 0 ? theme.colors.positive : exp.dir > 0 ? theme.colors.expense : undefined) : undefined}
      />
      <Stat
        compact={compact}
        label="Капитал"
        value={mask(short(capitalNow))}
        sub={compact || capChange == null ? null : mask(signed(capChange)) + ' за месяц'}
        subColor={capChange != null ? (capChange < 0 ? theme.colors.expense : theme.colors.positive) : undefined}
      />
    </View>
  );

  const head = (
    <View style={side ? { width: 320, flexShrink: 0 } : undefined}>
      <ThemedText style={{ fontSize: compact ? 14 : 15, color: theme.colors.textMuted, marginBottom: compact ? 2 : 6 }}>{title}</ThemedText>
      <ThemedText style={[NUM, { fontSize: compact ? 40 : 52, lineHeight: compact ? 44 : 56, fontWeight: '600', letterSpacing: compact ? -1 : -1.5, color: bigColor }]}>
        {big}
      </ThemedText>
      {line ? <ThemedText style={{ fontSize: compact ? 14 : 15, marginTop: compact ? 4 : 10 }}>{line}</ThemedText> : null}
    </View>
  );

  const scale = Math.max(a.income, a.expense);
  const barCaption = !compact && scale > 0 && (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
      <ThemedText style={[NUM, { fontSize: 13, color: theme.colors.textMuted }]}>
        {a.income > 0 ? `Расходы съели ${money(a.expense)} из ${mask(money(a.income))}` : `Расходы ${money(a.expense)}`}
      </ThemedText>
      {a.income > 0 && (
        <ThemedText style={[NUM, { fontSize: 13, fontWeight: over ? '600' : '400', color: over ? theme.colors.expense : theme.colors.textMuted }]}>
          {over ? `Перерасход ${mask(money(-left))}` : `Осталось ${mask(money(left))}`}
        </ThemedText>
      )}
    </View>
  );

  const legend = !compact && segments.length > 0 && (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6, marginTop: 12 }}>
      {segments.map((s) => (
        <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: s.color }} />
          <ThemedText style={{ fontSize: 13 }}>{s.name}</ThemedText>
          <ThemedText style={[NUM, { fontSize: 13, color: theme.colors.textMuted }]}>{money(s.value)}</ThemedText>
        </View>
      ))}
    </View>
  );

  return (
    <View
      onLayout={onLayout}
      accessibilityLabel="Итог периода"
      style={{
        backgroundColor: theme.colors.surface,
        borderRadius: 22,
        padding: compact ? 18 : 28,
        paddingHorizontal: compact ? 18 : 30,
        flexDirection: side ? 'row' : 'column',
        alignItems: side ? 'center' : 'stretch',
        gap: side ? 40 : compact ? 14 : 22,
      }}
    >
      {head}
      <View style={{ flex: side ? 1 : undefined, minWidth: 0 }}>
        {barCaption}
        {scale > 0 &&
          (hidden && a.income > 0 ? (
            // Locked: the bar's proportions would show the income, so a plain grey bar with a lock instead.
            <View
              accessibilityLabel="Полоса дохода скрыта"
              style={{ height: compact ? 28 : 44, borderRadius: compact ? 9 : 12, backgroundColor: theme.colors.surface2, alignItems: 'center', justifyContent: 'center' }}
            >
              <MaterialCommunityIcons name="lock-outline" size={compact ? 16 : 20} color={theme.colors.textMuted} />
            </View>
          ) : (
            <IncomeBar segments={segments} income={a.income} expense={a.expense} height={compact ? 28 : 44} />
          ))}
        {legend}
        {stats}
      </View>
    </View>
  );
}
