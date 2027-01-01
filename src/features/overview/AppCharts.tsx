import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Card, EmptyState, LineIcon, ThemedText } from '@/components';
import { compact, monthShare } from '@/domain/analytics';
import { formatMoneyWhole } from '@/domain/money';
import type { OverviewKind } from '@/domain/overview';
import type { PeriodKind } from '@/domain/period';
import { fmt, t } from '@/i18n';
import { settingsRepository } from '@/repositories/settings';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { PlanFact } from './dashboard/Categories';
import { CategoryShares } from './dashboard/CategoryShares';
import { CapitalChart, MonthsChart, PaceChart } from './dashboard/FlowCharts';
import { KpiTiles } from './dashboard/KpiTiles';
import { Compare, DaysCard } from './dashboard/OverviewDashboard';
import { PanelEmbedded } from './dashboard/Panel';
import { periodWords } from './dashboard/words';
import type { Analytics } from './useAnalytics';

const BAR_HEIGHT = 28;

/** Ids of the folded charts, remembered on this phone; null until loaded. */
function useFolded(): [string[] | null, (next: string[]) => void] {
  const [folded, setFolded] = useState<string[] | null>(null);
  useEffect(() => {
    let alive = true;
    settingsRepository
      .get('overviewFolded')
      .catch(() => undefined)
      .then((saved) => {
        if (alive) setFolded(Array.isArray(saved) ? saved : []);
      });
    return () => {
      alive = false;
    };
  }, []);
  const save = (next: string[]) => {
    setFolded(next);
    void settingsRepository.set('overviewFolded', next);
  };
  return [folded, save];
}

/** A card whose header folds and unfolds the chart under it; the hint stays readable when folded. */
function FoldCard({ title, hint, open, onToggle, children }: { title: string; hint: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Card style={{ paddingVertical: 0 }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={{ minHeight: 52, paddingHorizontal: theme.spacing.lg, flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <ThemedText style={{ flex: 1, fontSize: 15, fontWeight: '600' }}>{title}</ThemedText>
        <ThemedText numberOfLines={1} style={{ flexShrink: 1, fontSize: 12, color: theme.colors.textMuted, fontVariant: ['tabular-nums'] }}>{hint}</ThemedText>
        <LineIcon name={open ? 'chevronUp' : 'chevronDown'} size={16} strokeWidth={2} color={theme.colors.textMuted} />
      </Pressable>
      {open && (
        <View style={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.lg }}>
          <PanelEmbedded.Provider value={true}>{children}</PanelEmbedded.Provider>
        </View>
      )}
    </Card>
  );
}

/** Stands in for a chart whose proportions would give the income away while the lock is closed. */
function LockedBar() {
  const theme = useTheme();
  return (
    <View style={{ height: BAR_HEIGHT, borderRadius: 9, backgroundColor: theme.colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialCommunityIcons name="lock-outline" size={16} color={theme.colors.textMuted} />
    </View>
  );
}

/** Расходы / Доходы switch above the ring. */
function KindSwitch({ kind, onChange }: { kind: OverviewKind; onChange: (k: OverviewKind) => void }) {
  const theme = useTheme();
  const pill = (k: OverviewKind) => (
    <Pressable
      onPress={() => onChange(k)}
      accessibilityRole="tab"
      accessibilityState={{ selected: kind === k }}
      style={{ flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: kind === k ? theme.colors.surface : 'transparent' }}
    >
      <ThemedText style={{ fontSize: 14, fontWeight: '600', color: kind === k ? theme.colors[k] : theme.colors.textMuted }}>{t.categories[k]}</ThemedText>
    </Pressable>
  );
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 3, padding: 3, borderRadius: 17, backgroundColor: theme.colors.surface2, marginBottom: 14 }}>
      {pill('expense')}
      {pill('income')}
    </View>
  );
}

/** «Обзор» of the app: the website's four figures on top, then its charts, one foldable card each, all open until folded. */
export function AppCharts({ a, budget, onCategory }: { a: Analytics; budget: ReactNode; onCategory: (id: string) => void }) {
  const theme = useTheme();
  const { mask, hidden } = useMoneyMask();
  const { period } = useFilters();
  const [folded, setFolded] = useFolded();
  const [kind, setKind] = useState<OverviewKind>('expense');
  if (!folded) return null;
  if (a.income === 0 && a.expense === 0 && a.flow.every((f) => f.income === 0 && f.expense === 0))
    return (
      <View style={{ gap: 12 }}>
        <KpiTiles a={a} columns={2} compact />
        <EmptyState compact icon="chart-bar" title={t.overview.emptyTitle} text={t.overview.empty} />
      </View>
    );

  const words = periodWords(period);
  const s = t.overview.charts;
  const last = a.flow.at(-1);
  const net = last ? last.income - last.expense : 0;
  const perDay = a.passedDays > 0 ? Math.round(a.expense / a.passedDays) : 0;
  const paceTotal = a.pace.forecast ?? a.pace.cur.at(-1) ?? 0;

  const prev = (t.overview.dash.prev as Partial<Record<PeriodKind, { with: string }>>)[period.kind];
  const compareTitle = prev ? fmt(t.overview.dash.compare, { with: prev.with }) : t.overview.dash.compareTitle;

  const charts: { id: string; title: string; hint: string; body: ReactNode }[] = [
    {
      id: 'shares',
      title: t.overview.dash.shares,
      hint: '',
      body: (
        <>
          <KindSwitch kind={kind} onChange={setKind} />
          <CategoryShares key={kind} a={a} kind={kind} onLongPress={onCategory} />
        </>
      ),
    },
    { id: 'compare', title: compareTitle, hint: '', body: <Compare a={a} /> },
    {
      id: 'pace',
      title: s.pace,
      hint: a.pace.forecast != null ? fmt(s.forecast, { amount: formatMoneyWhole(paceTotal) }) : formatMoneyWhole(paceTotal),
      body: <PaceChart pace={a.pace} plan={a.planTotal} month={a.month} main={a.main} prevWords={words.prevMonth} />,
    },
    {
      id: 'months',
      title: s.months,
      hint: last ? mask(`${net >= 0 ? '+' : ''}${compact(net)}`) : '',
      body: hidden ? <LockedBar /> : <MonthsChart flow={a.flow} main={a.main} today={a.today} ongoing={a.ongoing} />,
    },
    {
      id: 'plan',
      title: s.plan,
      hint: a.plans.length ? fmt(s.withLimit, { n: String(a.plans.length) }) : s.noLimits,
      body: <PlanFact rows={a.plans} share={monthShare(a.month, a.today)} categoryById={a.categoryById} main={a.main} month={a.month} />,
    },
    { id: 'capital', title: s.capital, hint: mask(formatMoneyWhole(a.net)), body: hidden ? <LockedBar /> : <CapitalChart points={a.capital} main={a.main} /> },
    { id: 'days', title: s.days, hint: perDay > 0 ? fmt(s.perDay, { amount: formatMoneyWhole(perDay) }) : '', body: <DaysCard a={a} embedded /> },
  ];
  const allFolded = charts.every((c) => folded.includes(c.id));
  const toggle = (id: string) => setFolded(folded.includes(id) ? folded.filter((f) => f !== id) : [...folded, id]);

  return (
    <View>
      <KpiTiles a={a} columns={2} compact />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, minHeight: 44, marginTop: 6 }}>
        <ThemedText style={{ fontSize: 17, fontWeight: '600' }}>{s.title}</ThemedText>
        <Pressable onPress={() => setFolded(allFolded ? [] : charts.map((c) => c.id))} accessibilityRole="button" hitSlop={8} style={{ paddingVertical: 8 }}>
          <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.primary }}>{allFolded ? s.unfoldAll : s.foldAll}</ThemedText>
        </Pressable>
      </View>
      {charts.map((c) => (
        <Fragment key={c.id}>
          {/* The month's budget as a whole, right above its categories. */}
          {c.id === 'plan' && budget}
          <FoldCard title={c.title} hint={c.hint} open={!folded.includes(c.id)} onToggle={() => toggle(c.id)}>
            {c.body}
          </FoldCard>
        </Fragment>
      ))}
    </View>
  );
}
