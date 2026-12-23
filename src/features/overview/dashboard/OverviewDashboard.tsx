import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { EmptyState, LineIcon, PeriodSwitcher, ThemedText, WebPeriodBar, WebSegmented } from '@/components';
import { compact, monthShare } from '@/domain/analytics';
import { formatMoneyWhole } from '@/domain/money';
import { periodContaining, toIsoDate, type Period } from '@/domain/period';
import { useIsWide } from '@/hooks/useIsWide';
import { t } from '@/i18n';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { CALENDAR_WEEKS, useAnalytics, type Analytics } from '../useAnalytics';
import { PlanFact } from './Categories';
import { CategoryTable } from './CategoryTable';
import { CapitalArea, MonthsChart, PaceChart } from './FlowCharts';
import { Hero } from './Hero';
import { MonthCalendar } from './MonthCalendar';
import { useWidth } from './Panel';
import { RecentOps } from './RecentOps';
import { SpendCalendar } from './SpendCalendar';
import { periodWords } from './words';

const GAP = 20;

/** Cards side by side on a 12-column grid (spans per child); one column below 900 px. */
function Row({ wide, span, children }: { wide: boolean; span: number[]; children: ReactNode[] }) {
  return (
    <View style={{ flexDirection: wide ? 'row' : 'column', gap: GAP, alignItems: 'stretch' }}>
      {children.map((child, i) => (
        <View key={i} style={wide ? { flex: span[i] ?? 1, flexBasis: 0, minWidth: 0, gap: GAP } : { gap: GAP }}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** Date inside the period used to switch between Месяц and Год without jumping away from it. */
function anchorOf(p: Period, today: string): Date {
  const iso = p.from && p.to && today >= p.from && today <= p.to ? today : (p.from ?? today);
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

function MonthYearSwitch() {
  const { period, setPeriod } = useFilters();
  const today = toIsoDate(new Date());
  return (
    <WebSegmented<'month' | 'year' | 'other'>
      value={period.kind === 'month' || period.kind === 'year' ? period.kind : 'other'}
      options={[
        { value: 'month', label: t.web.periodMonth },
        { value: 'year', label: t.web.periodYear },
      ]}
      onChange={(k) => {
        if (k !== 'other') setPeriod(periodContaining(k, anchorOf(period, today)));
      }}
    />
  );
}

/** Month view: calendar of the month; other periods: the year heatmap. */
export function DaysCard({ a, embedded = false }: { a: Analytics; embedded?: boolean }) {
  const { period } = useFilters();
  const avg = a.passedDays > 0 ? Math.round(a.expense / a.passedDays) : 0;
  if (period.kind === 'month' && period.from && period.to)
    return <MonthCalendar daily={a.calendar} from={period.from} to={period.to} today={a.today} average={avg} embedded={embedded} />;
  return <SpendCalendar daily={a.calendar} end={a.calEnd} weeks={CALENDAR_WEEKS} main={a.main} />;
}

/** Web «Обзор», wide window: hero, then cards on a 12-column grid. */
function WideOverview({ a }: { a: Analytics }) {
  const { period } = useFilters();
  const words = periodWords(period);
  const [w, onLayout] = useWidth();
  const cols = w === 0 || w >= 836;
  const empty = a.income === 0 && a.expense === 0 && a.flow.every((f) => f.income === 0 && f.expense === 0);

  return (
    <View onLayout={onLayout} style={{ gap: GAP }}>
      <Hero a={a} />
      {empty ? (
        <EmptyState icon="chart-bar" title={t.overview.emptyTitle} text={t.overview.empty} />
      ) : (
        <>
          <Row wide={cols} span={[8, 4]}>
            <MonthsChart flow={a.flow} main={a.main} today={a.today} ongoing={a.ongoing || period.kind !== 'month'} />
            <PaceChart pace={a.pace} plan={a.planTotal} month={a.month} main={a.main} prevWords={words.prevMonth} />
          </Row>
          <Row wide={cols} span={[8, 4]}>
            <CategoryTable a={a} />
            {[
              <PlanFact key="p" rows={a.plans} share={monthShare(a.month, a.today)} categoryById={a.categoryById} main={a.main} month={a.month} />,
              <CapitalArea key="c" points={a.capital} main={a.main} net={a.net} />,
            ]}
          </Row>
          <Row wide={cols} span={[7, 5]}>
            <DaysCard a={a} />
            <RecentOps items={a.recent} categoryById={a.categoryById} accountById={a.accountById} />
          </Row>
        </>
      )}
    </View>
  );
}

/** A row of the phone Overview that opens its chart on tap. */
function Collapsible({ title, hint, children, first = false }: { title: string; hint: string; children: ReactNode; first?: boolean }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: theme.colors.surface2 }}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={{ height: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <ThemedText style={{ flex: 1, fontSize: 15 }}>{title}</ThemedText>
        <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted, fontVariant: ['tabular-nums'] }}>{hint}</ThemedText>
        <LineIcon name={open ? 'chevronUp' : 'chevronDown'} size={16} strokeWidth={2} color={theme.colors.textMuted} />
      </Pressable>
      {open && <View style={{ paddingHorizontal: 4, paddingBottom: 12 }}>{children}</View>}
    </View>
  );
}

/** Web «Обзор» on a phone-wide window: hero, pace sentence, categories, then charts folded into rows. */
function NarrowOverview({ a }: { a: Analytics }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const { period } = useFilters();
  const words = periodWords(period);
  const cur = a.flow.at(-1);
  const net = cur ? cur.income - cur.expense : 0;
  const avg = a.passedDays > 0 ? Math.round(a.expense / a.passedDays) : 0;
  return (
    <View style={{ gap: 12 }}>
      <Hero a={a} compact />
      <PaceChart pace={a.pace} plan={a.planTotal} month={a.month} main={a.main} prevWords={words.prevMonth} chart={false} />
      <CategoryTable a={a} compact />
      <View style={{ backgroundColor: theme.colors.surface, borderRadius: 18, paddingVertical: 4, overflow: 'hidden' }}>
        <Collapsible first title="По месяцам" hint={cur ? mask(`${net >= 0 ? '+' : ''}${compact(net)}`) : ''}>
          <MonthsChart flow={a.flow} main={a.main} today={a.today} ongoing={a.ongoing} />
        </Collapsible>
        <Collapsible title="Траты по дням" hint={`${formatMoneyWhole(avg)} в среднем`}>
          <View style={{ paddingHorizontal: 12 }}>
            <DaysCard a={a} embedded />
          </View>
        </Collapsible>
        <Collapsible title="Капитал" hint={mask(formatMoneyWhole(a.net))}>
          <View style={{ paddingHorizontal: 12 }}>
            <CapitalArea points={a.capital} main={a.main} net={a.net} embedded />
          </View>
        </Collapsible>
        <Collapsible title="План и факт" hint={a.plans.length ? `${a.plans.length} с лимитом` : 'задать лимиты'}>
          <PlanFact rows={a.plans} share={monthShare(a.month, a.today)} categoryById={a.categoryById} main={a.main} month={a.month} />
        </Collapsible>
      </View>
    </View>
  );
}

/** Web «Обзор» (any width; the app keeps its own OverviewView). */
export function OverviewDashboard() {
  const a = useAnalytics();
  const wide = useIsWide();
  if (wide)
    return (
      <View>
        <WebPeriodBar middle={<MonthYearSwitch />} />
        {a ? <WideOverview a={a} /> : null}
      </View>
    );
  return (
    <View>
      <PeriodSwitcher />
      {a ? <NarrowOverview a={a} /> : null}
    </View>
  );
}

