import { Children, type ReactNode } from 'react';
import { View } from 'react-native';

import { Donut, EmptyState, LockedRingCenter, PeriodSwitcher, ThemedText } from '@/components';
import { changePercent, monthShare } from '@/domain/analytics';
import { formatMoneyWhole } from '@/domain/money';
import type { PeriodKind } from '@/domain/period';
import { fmt, t } from '@/i18n';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { CALENDAR_WEEKS, useAnalytics } from '../useAnalytics';
import { CategoryTiles, CompareTable, PlanFact } from './Categories';
import { CapitalChart, MonthsChart, PaceChart } from './FlowCharts';
import { useWidth } from './Panel';
import { PhoneCharts } from './PhoneCharts';
import { SpendCalendar } from './SpendCalendar';

const GAP = 16;

/** Side-by-side cards with the given widths on a wide screen, stacked otherwise. */
function Row({ wide, flex, children }: { wide: boolean; flex: number[]; children: ReactNode }) {
  return (
    <View style={{ flexDirection: wide ? 'row' : 'column', gap: GAP, alignItems: 'stretch' }}>
      {Children.toArray(children).map((child, i) => (
        <View key={i} style={wide ? { flex: flex[i] ?? 1, flexBasis: 0, minWidth: 0 } : undefined}>
          {child}
        </View>
      ))}
    </View>
  );
}

type PrevForms = { vs: string; with: string; in: string };
const PREV: Partial<Record<PeriodKind, PrevForms>> = t.overview.dash.prev;

function Kpi({ label, value, color, sub, aside }: { label: string; value: string; color?: string; sub?: ReactNode; aside?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 220, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, paddingVertical: 16, paddingHorizontal: 20 }}>
      {aside}
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <ThemedText variant="caption">{label}</ThemedText>
        <ThemedText numberOfLines={1} style={{ fontSize: 26, fontWeight: '600', letterSpacing: -0.5, color: color ?? theme.colors.text }}>{value}</ThemedText>
        {sub ? <ThemedText variant="caption">{sub}</ThemedText> : null}
      </View>
    </View>
  );
}

/** «▲ 6 %» coloured by whether the change is good. */
function Delta({ pct, goodWhenUp }: { pct: number | null; goodWhenUp: boolean }) {
  const theme = useTheme();
  if (pct == null) return null;
  const good = pct === 0 ? null : pct > 0 === goodWhenUp;
  return (
    <ThemedText style={{ fontSize: 13, fontWeight: '600', color: good == null ? theme.colors.textMuted : good ? theme.colors.income : theme.colors.expense }}>
      {pct === 0 ? '0 %' : `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)} %`}{' '}
    </ThemedText>
  );
}

/** Web «Обзор»: a dashboard of the period on a wide screen. */
export function OverviewDashboard() {
  const theme = useTheme();
  const { mask, hidden } = useMoneyMask();
  const { period } = useFilters();
  const a = useAnalytics();
  const [w, onLayout] = useWidth();
  const wide = w >= 1100;

  if (!a) return <PeriodSwitcher />;

  const prev = PREV[period.kind];
  const ongoing = !!a.prev && a.prev.cur.to === a.today && period.to !== a.today;
  const deltaNote = prev ? prev.vs + (ongoing ? ' ' + t.overview.dash.sameDays : '') : '';
  const kept = a.income > 0 ? Math.max(0, Math.round(((a.income - a.expense) / a.income) * 100)) : null;
  const prevKept = a.prev && a.prev.income > 0 ? Math.max(0, Math.round(((a.prev.income - a.prev.expense) / a.prev.income) * 100)) : null;
  const cap = a.capital;
  const capChange = cap.length >= 2 ? cap.at(-1)!.assets - cap.at(-1)!.debts - (cap.at(-2)!.assets - cap.at(-2)!.debts) : null;
  const empty = a.income === 0 && a.expense === 0 && a.flow.every((f) => f.income === 0 && f.expense === 0);

  return (
    <View onLayout={onLayout} style={{ gap: GAP }}>
      <PeriodSwitcher />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
        <Kpi
          label={t.categories.income}
          value={mask('+' + formatMoneyWhole(a.income, a.main))}
          color={theme.colors.income}
          sub={a.prev && a.curInWindow ? <><Delta pct={changePercent(a.curInWindow.income, a.prev.income)} goodWhenUp />{changePercent(a.curInWindow.income, a.prev.income) != null ? deltaNote : ''}</> : undefined}
        />
        <Kpi
          label={t.categories.expense}
          value={'−' + formatMoneyWhole(a.expense, a.main)}
          color={theme.colors.expense}
          sub={a.prev && a.curInWindow ? <><Delta pct={changePercent(a.curInWindow.expense, a.prev.expense)} goodWhenUp={false} />{changePercent(a.curInWindow.expense, a.prev.expense) != null ? deltaNote : ''}</> : undefined}
        />
        <Kpi
          label={t.overview.kept}
          value={kept == null ? '—' : mask(`${kept} %`)}
          aside={
            <Donut
              size={56}
              stroke={7}
              segments={
                hidden
                  ? []
                  : [
                      { value: Math.min(kept ?? 0, 100), color: theme.colors.income },
                      { value: 100 - Math.min(kept ?? 0, 100), color: theme.colors.surface2 },
                    ]
              }
            >
              {hidden ? <LockedRingCenter size={30} /> : null}
            </Donut>
          }
          sub={
            mask(formatMoneyWhole(a.income - a.expense, a.main)) +
            (prevKept != null && prev && !hidden ? ' · ' + fmt(t.overview.dash.keptBefore, { pct: prevKept, when: prev.in }) : '')
          }
        />
        <Kpi
          label={t.overview.dash.capital}
          value={mask(formatMoneyWhole(a.net, a.main))}
          sub={
            capChange != null ? (
              <>
                <ThemedText style={{ fontSize: 13, fontWeight: '600', color: capChange < 0 ? theme.colors.expense : theme.colors.income }}>
                  {`${capChange < 0 ? '▼' : '▲'} ${mask(formatMoneyWhole(Math.abs(capChange), a.main))} `}
                </ThemedText>
                {t.overview.dash.capitalChange}
              </>
            ) : undefined
          }
        />
      </View>

      {empty ? (
        <EmptyState icon="chart-bar" title={t.overview.emptyTitle} text={t.overview.empty} />
      ) : (
        <>
          <Row wide={wide} flex={[8, 4]}>
            <MonthsChart flow={a.flow} main={a.main} today={a.today} />
            <PaceChart pace={a.pace} plan={a.planTotal} month={a.month} main={a.main} />
          </Row>
          <PhoneCharts wide={wide} gap={GAP} />
          <Row wide={wide} flex={[7, 5]}>
            <CategoryTiles tree={a.tree} categoryById={a.categoryById} main={a.main} />
            <CompareTable rows={a.prev ? a.compare : null} categoryById={a.categoryById} main={a.main} title={prev ? fmt(t.overview.dash.compare, { with: prev.with }) : t.overview.dash.compareTitle} />
          </Row>
          <Row wide={wide} flex={[6, 6]}>
            <PlanFact rows={a.plans} share={monthShare(a.month, a.today)} categoryById={a.categoryById} main={a.main} />
            <CapitalChart points={a.capital} main={a.main} />
          </Row>
          <SpendCalendar daily={a.calendar} end={a.calEnd} weeks={CALENDAR_WEEKS} main={a.main} />
        </>
      )}
    </View>
  );
}
