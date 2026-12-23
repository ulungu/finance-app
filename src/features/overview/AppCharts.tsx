import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Card, LineIcon, ThemedText } from '@/components';
import { compact, monthShare } from '@/domain/analytics';
import { formatMoneyWhole } from '@/domain/money';
import { fmt, t } from '@/i18n';
import { settingsRepository } from '@/repositories/settings';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { PlanFact } from './dashboard/Categories';
import { CategoryTable } from './dashboard/CategoryTable';
import { CapitalArea, MonthsChart, PaceChart } from './dashboard/FlowCharts';
import { IncomeBar, useHeroSegments } from './dashboard/Hero';
import { DaysCard } from './dashboard/OverviewDashboard';
import { PanelEmbedded } from './dashboard/Panel';
import { periodWords } from './dashboard/words';
import { useAnalytics, type Analytics } from './useAnalytics';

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

/** The period's income as a bar split by expense categories, with the amounts listed below. */
function IncomeSplit({ a }: { a: Analytics }) {
  const theme = useTheme();
  const { mask, hidden } = useMoneyMask();
  const segments = useHeroSegments(a);
  if (a.income === 0 && a.expense === 0) return <ThemedText variant="caption">{t.overview.charts.noData}</ThemedText>;

  const left = a.income - a.expense;
  const row = (key: string, color: string, name: string, value: string) => (
    <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{name}</ThemedText>
      <ThemedText style={{ fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{value}</ThemedText>
    </View>
  );
  return (
    <View style={{ gap: 14 }}>
      {hidden && a.income > 0 ? (
        <LockedBar />
      ) : (
        <IncomeBar segments={segments} income={a.income} expense={a.expense} height={BAR_HEIGHT} />
      )}
      <View style={{ gap: 8 }}>
        {segments.map((s) => row(s.id, s.color, s.name, formatMoneyWhole(s.value, a.main)))}
        {left > 0 && row('left', theme.colors.incomeSoft, t.overview.charts.left, mask(formatMoneyWhole(left, a.main)))}
      </View>
    </View>
  );
}

/** The website's «Обзор» charts for the app: one foldable card each, all open until folded. */
export function AppCharts() {
  const theme = useTheme();
  const { mask, hidden } = useMoneyMask();
  const { period } = useFilters();
  const a = useAnalytics();
  const [folded, setFolded] = useFolded();
  if (!a || !folded) return null;
  if (a.income === 0 && a.expense === 0 && a.flow.every((f) => f.income === 0 && f.expense === 0)) return null;

  const words = periodWords(period);
  const s = t.overview.charts;
  const last = a.flow.at(-1);
  const net = last ? last.income - last.expense : 0;
  const perDay = a.passedDays > 0 ? Math.round(a.expense / a.passedDays) : 0;
  const paceTotal = a.pace.forecast ?? a.pace.cur.at(-1) ?? 0;

  const charts: { id: string; title: string; hint: string; body: ReactNode }[] = [
    { id: 'income', title: s.income, hint: a.income > 0 ? mask(formatMoneyWhole(a.income, a.main)) : '', body: <IncomeSplit a={a} /> },
    {
      id: 'pace',
      title: s.pace,
      hint: a.pace.forecast != null ? fmt(s.forecast, { amount: formatMoneyWhole(paceTotal) }) : formatMoneyWhole(paceTotal),
      body: <PaceChart pace={a.pace} plan={a.planTotal} month={a.month} main={a.main} prevWords={words.prevMonth} />,
    },
    { id: 'compare', title: s.compare, hint: '', body: <CategoryTable a={a} compact /> },
    {
      id: 'months',
      title: s.months,
      hint: last ? mask(`${net >= 0 ? '+' : ''}${compact(net)}`) : '',
      body: hidden ? <LockedBar /> : <MonthsChart flow={a.flow} main={a.main} today={a.today} ongoing={a.ongoing} />,
    },
    { id: 'days', title: s.days, hint: perDay > 0 ? fmt(s.perDay, { amount: formatMoneyWhole(perDay) }) : '', body: <DaysCard a={a} embedded /> },
    { id: 'capital', title: s.capital, hint: mask(formatMoneyWhole(a.net)), body: hidden ? <LockedBar /> : <CapitalArea points={a.capital} main={a.main} net={a.net} embedded /> },
    {
      id: 'plan',
      title: s.plan,
      hint: a.plans.length ? fmt(s.withLimit, { n: String(a.plans.length) }) : s.noLimits,
      body: <PlanFact rows={a.plans} share={monthShare(a.month, a.today)} categoryById={a.categoryById} main={a.main} month={a.month} />,
    },
  ];
  const allFolded = charts.every((c) => folded.includes(c.id));
  const toggle = (id: string) => setFolded(folded.includes(id) ? folded.filter((f) => f !== id) : [...folded, id]);

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, minHeight: 44 }}>
        <ThemedText style={{ fontSize: 17, fontWeight: '600' }}>{s.title}</ThemedText>
        <Pressable onPress={() => setFolded(allFolded ? [] : charts.map((c) => c.id))} accessibilityRole="button" hitSlop={8} style={{ paddingVertical: 8 }}>
          <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.primary }}>{allFolded ? s.unfoldAll : s.foldAll}</ThemedText>
        </Pressable>
      </View>
      {charts.map((c) => (
        <FoldCard key={c.id} title={c.title} hint={c.hint} open={!folded.includes(c.id)} onToggle={() => toggle(c.id)}>
          {c.body}
        </FoldCard>
      ))}
    </View>
  );
}
