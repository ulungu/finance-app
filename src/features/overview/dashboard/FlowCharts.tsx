import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Rect } from 'react-native-svg';

import { compact, niceTicks, type CapitalPoint, type MonthFlow, type Pace } from '@/domain/analytics';
import type { CurrencyCode } from '@/domain/currency';
import { formatMoneyWhole } from '@/domain/money';
import { fmt, t } from '@/i18n';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { AxisText, HoverNote, Legend, Panel, monthLong, monthShort, useWidth } from './Panel';

const AXIS = 40;

/** Horizontal grid lines with labels on the left. */
function Grid({ ticks, y, width, hideLabels = false }: { ticks: number[]; y: (v: number) => number; width: number; hideLabels?: boolean }) {
  const theme = useTheme();
  return (
    <>
      {ticks.map((v) => (
        <Line key={v} x1={AXIS} x2={width} y1={y(v)} y2={y(v)} stroke={theme.colors.border} strokeWidth={1} />
      ))}
      {!hideLabels && ticks.map((v) => (
        <AxisText key={`l${v}`} x={AXIS - 6} y={y(v) + 4} anchor="end">
          {compact(v)}
        </AxisText>
      ))}
    </>
  );
}

/** Invisible hover/tap columns over a chart, one per item. */
function HoverColumns({ count, left, width, height, onHover }: { count: number; left: number; width: number; height: number; onHover: (i: number | null) => void }) {
  const step = (width - left) / count;
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Pressable
          key={i}
          onHoverIn={() => onHover(i)}
          onHoverOut={() => onHover(null)}
          onPressIn={() => onHover(i)}
          style={{ position: 'absolute', left: left + i * step, top: 0, width: step, height }}
        />
      ))}
    </>
  );
}

export function MonthsChart({ flow: all, main, today }: { flow: MonthFlow[]; main: CurrencyCode; today: string }) {
  const theme = useTheme();
  const { mask, hidden } = useMoneyMask();
  const [w, onLayout] = useWidth();
  // A phone-wide card fits only half a year legibly.
  const flow = w > 0 && w < 520 ? all.slice(-6) : all;
  const [hover, setHover] = useState<number | null>(null);
  const H = 250;
  const y0 = H - 40;
  const ticks = niceTicks(Math.max(1, ...flow.map((f) => Math.max(f.income, f.expense))));
  const top = ticks.at(-1)!;
  const y = (v: number) => y0 - (v / top) * (y0 - 8);
  const step = (w - AXIS) / Math.max(1, flow.length);
  const bw = Math.max(4, Math.min(18, step / 2 - 4));
  const nowMonth = today.slice(0, 7);
  const h = hover != null ? flow[hover] : undefined;

  return (
    <Panel
      title={t.overview.dash.months}
      note={
        <HoverNote
          fallback={t.overview.dash.monthsNote}
          text={h ? fmt(t.overview.dash.monthsHover, { month: monthLong(h.month), income: mask(formatMoneyWhole(h.income, main)), expense: formatMoneyWhole(h.expense, main) }) : null}
        />
      }
      style={{ flex: 1 }}
    >
      <View onLayout={onLayout} style={{ height: H }}>
        {w > 0 && (
          <Svg width={w} height={H}>
            <Grid ticks={ticks} y={y} width={w} hideLabels={hidden} />
            {flow.map((f, i) => {
              const cx = AXIS + step * i + step / 2;
              const dim = f.month >= nowMonth || (hover != null && hover !== i) ? 0.55 : 1;
              const net = f.income - f.expense;
              return (
                <G key={f.month}>
                  <Rect x={cx - bw - 1} y={y(f.income)} width={bw} height={y0 - y(f.income)} rx={4} fill={theme.colors.income} opacity={dim} />
                  <Rect x={cx + 1} y={y(f.expense)} width={bw} height={y0 - y(f.expense)} rx={4} fill={theme.colors.expense} opacity={dim} />
                  <AxisText x={cx} y={y0 + 16} anchor="middle">{monthShort(f.month)}</AxisText>
                  {(f.income > 0 || f.expense > 0) && (
                    <AxisText x={cx} y={y0 + 32} anchor="middle" weight="600" color={net < 0 ? theme.colors.expense : theme.colors.income}>
                      {(net >= 0 ? '+' : '') + compact(net)}
                    </AxisText>
                  )}
                </G>
              );
            })}
          </Svg>
        )}
        {w > 0 && <HoverColumns count={flow.length} left={AXIS} width={w} height={H} onHover={setHover} />}
      </View>
      <Legend
        items={[
          { color: theme.colors.income, label: t.categories.income },
          { color: theme.colors.expense, label: t.categories.expense },
        ]}
      />
    </Panel>
  );
}

export function PaceChart({ pace, plan, month, main }: { pace: Pace; plan: number; month: string; main: CurrencyCode }) {
  const theme = useTheme();
  const [w, onLayout] = useWidth();
  const H = 250;
  const y0 = H - 24;
  const ticks = niceTicks(Math.max(1, ...pace.cur, ...pace.prev, plan, pace.forecast ?? 0));
  const top = ticks.at(-1)!;
  const y = (v: number) => y0 - (v / top) * (y0 - 8);
  const x = (d: number) => AXIS + ((d - 1) / Math.max(1, pace.days - 1)) * (w - AXIS - 8);
  const pts = (arr: number[]) => arr.map((v, i) => `${x(i + 1)},${y(v)}`).join(' ');
  const last = pace.cur.length;
  const spent = pace.cur.at(-1) ?? 0;
  const forecastOver = plan > 0 && pace.forecast != null && pace.forecast > plan;
  const marks = [1, 10, 20, pace.days].filter((d, i, a) => a.indexOf(d) === i);

  return (
    <Panel
      title={t.overview.dash.pace}
      note={last > 0 && last < pace.days ? fmt(t.overview.dash.paceDays, { n: last, total: pace.days }) : monthLong(month)}
      style={{ flex: 1 }}
    >
      <View onLayout={onLayout} style={{ height: H }}>
        {w > 0 && (
          <Svg width={w} height={H}>
            <Grid ticks={ticks} y={y} width={w} />
            {plan > 0 && <Line x1={AXIS} x2={w - 8} y1={y(plan)} y2={y(plan)} stroke={theme.colors.expense} strokeWidth={1.5} strokeDasharray="5 4" />}
            {plan > 0 && <AxisText x={AXIS + 4} y={y(plan) - 6}>{fmt(t.overview.dash.plan, { amount: formatMoneyWhole(plan, main) })}</AxisText>}
            <Polyline points={pts(pace.prev)} fill="none" stroke={theme.colors.textMuted} strokeWidth={2} opacity={0.6} />
            {pace.forecast != null && last > 0 && (
              <Line x1={x(last)} y1={y(spent)} x2={x(pace.days)} y2={y(pace.forecast)} stroke={theme.colors.primary} strokeWidth={1.5} strokeDasharray="3 4" />
            )}
            {last > 0 && <Polyline points={pts(pace.cur)} fill="none" stroke={theme.colors.primary} strokeWidth={2.5} strokeLinejoin="round" />}
            {last > 0 && <Circle cx={x(last)} cy={y(spent)} r={5} fill={theme.colors.primary} stroke={theme.colors.surface} strokeWidth={2} />}
            {pace.forecast != null && (
              <>
                <Circle cx={x(pace.days)} cy={y(pace.forecast)} r={4} fill={theme.colors.surface} stroke={theme.colors.primary} strokeWidth={2} />
                <AxisText x={x(pace.days) - 2} y={y(pace.forecast) - 10} anchor="end" weight="600" size={12} color={forecastOver ? theme.colors.expense : theme.colors.text}>
                  {fmt(t.overview.dash.forecast, { amount: compact(pace.forecast) })}
                </AxisText>
              </>
            )}
            {marks.map((d) => (
              <AxisText key={d} x={x(d)} y={y0 + 16} anchor="middle">{String(d)}</AxisText>
            ))}
          </Svg>
        )}
      </View>
      <Legend
        items={[
          { color: theme.colors.primary, label: t.overview.dash.thisMonth, kind: 'line' },
          { color: theme.colors.textMuted, label: t.overview.dash.prevMonth, kind: 'line' },
          ...(plan > 0 ? [{ color: theme.colors.expense, label: t.overview.dash.planLegend, kind: 'dash' as const }] : []),
        ]}
      />
    </Panel>
  );
}

export function CapitalChart({ points, main }: { points: CapitalPoint[]; main: CurrencyCode }) {
  const theme = useTheme();
  const { mask, hidden } = useMoneyMask();
  const [w, onLayout] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const H = 230;
  const maxA = Math.max(1, ...points.map((p) => p.assets));
  const maxD = Math.max(0, ...points.map((p) => p.debts));
  const ticks = niceTicks(maxA, 2);
  const top = ticks.at(-1)!;
  // Assets above the zero line, debts below it, on one scale that fits both.
  const scale = (H - 24 - 10 - (maxD > 0 ? 6 : 0)) / (top + maxD);
  const mid = 10 + top * scale;
  const y = (v: number) => mid - v * scale;
  const step = (w - AXIS) / Math.max(1, points.length);
  const bw = Math.max(6, Math.min(24, step - 12));
  const net = points.map((p, i) => [AXIS + step * i + step / 2, y(p.assets - p.debts)] as const);
  const h = hover != null ? points[hover] : undefined;
  const lastNet = points.at(-1) ? points.at(-1)!.assets - points.at(-1)!.debts : 0;

  return (
    <Panel
      title={t.overview.dash.capital}
      note={
        <HoverNote
          fallback={t.overview.dash.capitalNote}
          text={h ? fmt(t.overview.dash.capitalHover, { month: monthLong(h.month), net: mask(formatMoneyWhole(h.assets - h.debts, main)), debts: mask(formatMoneyWhole(h.debts, main)) }) : null}
        />
      }
      style={{ flex: 1 }}
    >
      <View onLayout={onLayout} style={{ height: H }}>
        {w > 0 && (
          <Svg width={w} height={H}>
            <Grid ticks={ticks.slice(1)} y={y} width={w} hideLabels={hidden} />
            <Line x1={AXIS} x2={w} y1={mid} y2={mid} stroke={theme.colors.textMuted} strokeWidth={1} />
            {points.map((p, i) => {
              const cx = AXIS + step * i + step / 2;
              const dim = hover != null && hover !== i ? 0.5 : 0.85;
              return (
                <G key={p.month}>
                  <Rect x={cx - bw / 2} y={y(p.assets)} width={bw} height={mid - y(p.assets)} rx={4} fill={theme.colors.income} opacity={dim} />
                  {p.debts > 0 && <Rect x={cx - bw / 2} y={mid + 3} width={bw} height={Math.max(2, p.debts * scale)} rx={3} fill={theme.colors.expense} opacity={dim} />}
                  <AxisText x={cx} y={H - 6} anchor="middle">{monthShort(p.month)}</AxisText>
                </G>
              );
            })}
            <Polyline points={net.map((p) => p.join(',')).join(' ')} fill="none" stroke={theme.colors.text} strokeWidth={2} />
            {net.map(([cx, cy], i) => (
              <Circle key={i} cx={cx} cy={cy} r={i === net.length - 1 ? 5 : 3} fill={theme.colors.text} stroke={theme.colors.surface} strokeWidth={1.5} />
            ))}
            {net.length > 0 && (
              <AxisText x={net.at(-1)![0]} y={net.at(-1)![1] - 12} anchor="end" weight="600" size={12} color={theme.colors.text}>
                {mask(formatMoneyWhole(lastNet, main))}
              </AxisText>
            )}
          </Svg>
        )}
        {w > 0 && <HoverColumns count={points.length} left={AXIS} width={w} height={H} onHover={setHover} />}
      </View>
      <Legend
        items={[
          { color: theme.colors.income, label: t.finances.assets },
          { color: theme.colors.expense, label: t.finances.debts },
          { color: theme.colors.text, label: t.overview.dash.netLegend, kind: 'line' },
        ]}
      />
    </Panel>
  );
}
