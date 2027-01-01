import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Donut, LockedRingCenter, ThemedText } from '@/components';
import { changePercent } from '@/domain/analytics';
import { formatMoneyWhole } from '@/domain/money';
import type { PeriodKind } from '@/domain/period';
import { fmt, t } from '@/i18n';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import type { Analytics } from '../useAnalytics';

const PREV: Partial<Record<PeriodKind, { vs: string; in: string }>> = t.overview.dash.prev;

function Tile({ label, value, color, sub, aside, compact }: { label: string; value: string; color?: string; sub?: ReactNode; aside?: ReactNode; compact: boolean }) {
  const theme = useTheme();
  // A long sum gets smaller type instead of being cut.
  const size = (compact ? 20 : 26) - (value.length > 15 ? 7 : value.length > 12 ? 4 : 0);
  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: compact ? 10 : 14,
        backgroundColor: theme.colors.surface,
        borderRadius: 18,
        paddingVertical: compact ? 14 : 18,
        paddingHorizontal: compact ? 14 : 20,
      }}
    >
      {aside}
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{label}</ThemedText>
        <ThemedText numberOfLines={1} style={{ fontSize: size, lineHeight: compact ? 26 : 32, fontWeight: '600', letterSpacing: -0.5, color: color ?? theme.colors.text }}>
          {value}
        </ThemedText>
        {sub ? <ThemedText style={{ fontSize: compact ? 12 : 13, color: theme.colors.textMuted }}>{sub}</ThemedText> : null}
      </View>
    </View>
  );
}

/** «▲ 6 %» coloured by whether the change is good. */
function Delta({ pct, goodWhenUp }: { pct: number; goodWhenUp: boolean }) {
  const theme = useTheme();
  const color = pct === 0 ? theme.colors.textMuted : pct > 0 === goodWhenUp ? theme.colors.positive : theme.colors.expense;
  return <ThemedText style={{ fontSize: 13, fontWeight: '600', color }}>{pct === 0 ? '0 %' : `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)} %`} </ThemedText>;
}

/** Top of the web «Обзор»: income, expenses, the share of income left (with a ring) and capital, each in its own card. */
export function KpiTiles({ a, columns, compact = false }: { a: Analytics; columns: 2 | 4; compact?: boolean }) {
  const theme = useTheme();
  const { mask, hidden } = useMoneyMask();
  const { period } = useFilters();
  const prev = PREV[period.kind];
  const money = (v: number) => formatMoneyWhole(v, a.main);
  const deltaNote = prev ? prev.vs + (a.ongoing ? ' ' + t.overview.dash.sameDays : '') : '';

  const signed = (sign: string, v: number) => (v === 0 ? '' : sign) + money(v);

  const delta = (kind: 'income' | 'expense') => {
    // On the first days «−100 %» would only mean that nothing is recorded yet.
    if (a.ongoing && a[kind] === 0) return 'пока не записано';
    const pct = a.curInWindow && a.prev ? changePercent(a.curInWindow[kind], a.prev[kind]) : null;
    return pct == null ? null : <><Delta pct={pct} goodWhenUp={kind === 'income'} />{deltaNote}</>;
  };

  const left = a.income - a.expense;
  const share = (income: number, expense: number) => (income > 0 ? Math.max(0, Math.round(((income - expense) / income) * 100)) : null);
  const kept = share(a.income, a.expense);
  const prevKept = a.prev ? share(a.prev.income, a.prev.expense) : null;
  let keptSub: string;
  if (a.income === 0) keptSub = 'доходов пока нет';
  else if (left < 0) keptSub = `расходы больше доходов на ${mask(money(-left))}`;
  else keptSub = mask(money(left)) + (!hidden && !compact && prevKept != null && prev ? ' · ' + fmt(t.overview.dash.keptBefore, { pct: prevKept, when: prev.in }) : '');

  const cap = a.capital;
  const netOf = (i: number) => cap.at(i)!.assets - cap.at(i)!.debts;
  const capChange = cap.length >= 2 ? netOf(-1) - netOf(-2) : null;
  // A finished period shows the capital at its end, the current one shows today's.
  const capital = a.ongoing || cap.length === 0 ? a.net : netOf(-1);
  const ring = compact ? 44 : 56;

  const tiles = [
    <Tile key="i" compact={compact} label={t.categories.income} value={mask(signed('+', a.income))} color={theme.colors.income} sub={hidden ? null : delta('income')} />,
    <Tile key="e" compact={compact} label={t.categories.expense} value={signed('−', a.expense)} color={theme.colors.expense} sub={delta('expense')} />,
    <Tile
      key="k"
      compact={compact}
      label={t.overview.kept}
      // The closed amounts lock hides the share too: with the expenses visible it would give the income away.
      value={hidden ? mask('') : kept == null ? '—' : `${kept} %`}
      color={left < 0 && !hidden ? theme.colors.expense : undefined}
      aside={
        <Donut
          size={ring}
          stroke={7}
          segments={hidden || !kept ? [] : [{ value: kept, color: theme.colors.income }, { value: 100 - kept, color: theme.colors.surface2 }]}
        >
          {hidden ? <LockedRingCenter size={ring / 2} /> : null}
        </Donut>
      }
      sub={keptSub}
    />,
    <Tile
      key="c"
      compact={compact}
      label={t.overview.dash.capital}
      value={mask(money(capital))}
      sub={
        capChange == null ? null : capChange === 0 ? (
          'за месяц не изменился'
        ) : (
          <>
            <ThemedText style={{ fontSize: 13, fontWeight: '600', color: capChange < 0 ? theme.colors.expense : theme.colors.positive }}>
              {mask(`${capChange < 0 ? '▼' : '▲'} ${money(Math.abs(capChange))}`)}{' '}
            </ThemedText>
            {t.overview.dash.capitalChange}
          </>
        )
      }
    />,
  ];
  const gap = compact ? 12 : 20;
  const rows = columns === 4 ? [tiles] : [tiles.slice(0, 2), tiles.slice(2)];
  return (
    <View style={{ gap }}>
      {rows.map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap }}>{row}</View>
      ))}
    </View>
  );
}
