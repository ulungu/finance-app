import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMoneyMask } from '@/state/LockProvider';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { ThemedText } from '@/components';
import { accountMovement, dailyExpenses, inMain, type AnTx, type Money } from '@/domain/analytics';
import { dayMonth, monthGrid, monthTitle, shiftMonth, WEEKDAYS_SHORT, daysInMonth } from '@/domain/calendar';
import { remaining } from '@/domain/debts';
import { formatMoneyWhole, type Minor } from '@/domain/money';
import { toIsoDate } from '@/domain/period';
import { convert } from '@/domain/rates';
import { dueDate, isHandled, lowestAhead, matchesRegular, monthForecast, type PlannedItem, type RegularPayment } from '@/domain/regular';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { categoriesRepository } from '@/repositories/categories';
import { debtsRepository } from '@/repositories/debts';
import { transactionsRepository } from '@/repositories/transactions';
import { fontFamilyFor, useTheme, withAlpha } from '@/theme';
import { useWidth } from '../overview/dashboard/Panel';
import { RegularForm } from './RegularForm';
import { regularActions, useRegular } from './useRegular';

const c = t.calendar;

interface DayItem {
  key: string;
  label: string;
  amount: Minor;
  kind: 'expense' | 'income' | 'debt';
  future: boolean;
}

function Card({ children, style }: { children: React.ReactNode; style?: object }) {
  const theme = useTheme();
  return <View style={[{ backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, padding: 16, gap: 10 }, style]}>{children}</View>;
}

function money(v: Minor, main: Parameters<typeof formatMoneyWhole>[1]): string {
  return (v < 0 ? '−' : '') + formatMoneyWhole(Math.abs(v), main);
}

/** Web «Календарь»: month grid with spending and planned items, balance forecast, regular payments. */
export function CalendarDesktop() {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const main = useMainCurrency();
  const rates = useRates();
  const today = toIsoDate(new Date());
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [editing, setEditing] = useState<RegularPayment | 'new' | null>(null);

  const { data: txs } = useDbQuery(() => transactionsRepository.list({}), []);
  const { data: accounts } = useDbQuery(() => accountsRepository.listWithBalances());
  const { data: debts } = useDbQuery(() => debtsRepository.list({ closed: false }));
  const { data: categories } = useDbQuery(() => categoriesRepository.listAll());
  const { payments, handled } = useRegular();

  const data = useMemo(() => {
    if (!txs || !accounts || !debts) return null;
    const m: Money = { main, rates };
    const accById = new Map(accounts.map((a) => [a.id, a]));
    const toMain = (v: Minor, cur: Parameters<typeof convert>[2]) => convert(rates, v, cur, main) ?? 0;
    const from = `${month}-01`;
    const to = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;

    const spent = dailyExpenses(txs as AnTx[], m, { from, to });
    const earned = dailyExpenses(txs as AnTx[], m, { from, to }, 'income');

    // Items per day: regular payments and debt due dates.
    const items = new Map<string, DayItem[]>();
    const push = (iso: string, it: DayItem) => items.set(iso, [...(items.get(iso) ?? []), it]);
    for (const p of payments) {
      if (!p.active) continue;
      const iso = dueDate(p, month);
      const acc = accById.get(p.accountId);
      const future = iso > today || (month === thisMonth && !isHandled(p, month, handled));
      push(iso, { key: p.id, label: p.name, amount: acc ? toMain(p.amount, acc.currency) : p.amount, kind: p.type, future });
    }
    for (const d of debts) {
      if (!d.dueDate || d.dueDate.slice(0, 7) !== month) continue;
      push(d.dueDate, {
        key: d.id,
        label: fmt(d.direction === 'i_owe' ? c.debtTo : c.debtFrom, { person: d.person }),
        amount: toMain(remaining(d), d.currency),
        kind: 'debt',
        future: d.dueDate >= today,
      });
    }

    // Balance of the accounts in the total, today, and at the end of each earlier day.
    const live = accounts.filter((a) => !a.archived && a.includeInTotal);
    const balanceNow = live.reduce((s, a) => s + toMain(a.balance, a.currency), 0);
    const moveOf = (tx: AnTx) => live.reduce((s, a) => s + toMain(accountMovement(tx, a.id), a.currency), 0);
    const monthTx = (txs as (AnTx & { note: string | null })[]).filter((tx) => tx.date >= from);
    const endOfDay = (iso: string) => monthTx.reduce((bal, tx) => (tx.date > iso ? bal - moveOf(tx) : bal), balanceNow);

    let forecast = null as null | { points: ReturnType<typeof monthForecast>; avgDaily: Minor };
    if (month <= thisMonth) {
      const lastActual = month === thisMonth ? today : to;
      const dayN = Number(lastActual.slice(8));
      let spentSoFar = 0;
      for (const tx of monthTx)
        if (tx.type === 'expense' && tx.date <= lastActual && !matchesRegular(tx, payments)) spentSoFar += inMain(tx, m);
      const avgDaily = Math.round(spentSoFar / dayN);
      const planned: PlannedItem[] = [];
      if (month === thisMonth) {
        for (const p of payments) {
          const acc = accById.get(p.accountId);
          if (!p.active || !acc || isHandled(p, month, handled)) continue;
          const v = toMain(p.amount, acc.currency);
          planned.push({ date: dueDate(p, month), amount: p.type === 'income' ? v : -v });
        }
        for (const d of debts)
          if (d.dueDate && d.dueDate > today && d.dueDate <= to) {
            const v = toMain(remaining(d), d.currency);
            planned.push({ date: d.dueDate, amount: d.direction === 'owed_to_me' ? v : -v });
          }
      }
      forecast = { points: monthForecast({ month, today: lastActual, endOfDayBalance: endOfDay, avgDaily, planned }), avgDaily };
    }
    return { spent, earned, items, forecast };
  }, [txs, accounts, debts, payments, handled, month, main, rates, today, thisMonth]);

  const weeks = monthGrid(month);
  const maxSpent = data ? Math.max(1, ...data.spent.values()) : 1;

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
      <Card style={{ flexGrow: 1.7, flexBasis: 560, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ThemedText style={{ flex: 1, fontSize: 18, fontWeight: '600' }}>{monthTitle(month)}</ThemedText>
          {month !== thisMonth && (
            <Pressable onPress={() => setMonth(thisMonth)} accessibilityRole="button" style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: theme.colors.primarySoft }}>
              <ThemedText style={{ fontSize: 13, color: theme.colors.primaryInk, fontWeight: '500' }}>{c.today}</ThemedText>
            </Pressable>
          )}
          {([-1, 1] as const).map((step) => (
            <Pressable
              key={step}
              onPress={() => setMonth((mo) => shiftMonth(mo, step))}
              accessibilityRole="button"
              accessibilityLabel={step < 0 ? t.palette.prevMonth : monthTitle(shiftMonth(month, 1))}
              style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background }}
            >
              <MaterialCommunityIcons name={step < 0 ? 'chevron-left' : 'chevron-right'} size={20} color={theme.colors.text} />
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {WEEKDAYS_SHORT.map((w) => (
            <ThemedText key={w} variant="caption" style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>{w}</ThemedText>
          ))}
        </View>
        {weeks.map((week) => (
          <View key={week[0]} style={{ flexDirection: 'row', gap: 6 }}>
            {week.map((iso) => {
              const inMonth = iso.startsWith(month);
              const isToday = iso === today;
              const spent = inMonth ? data?.spent.get(iso) ?? 0 : 0;
              const earned = inMonth ? data?.earned.get(iso) ?? 0 : 0;
              const dayItems = inMonth ? data?.items.get(iso) ?? [] : [];
              return (
                <View
                  key={iso}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    minHeight: 96,
                    borderRadius: 12,
                    padding: 6,
                    gap: 3,
                    opacity: inMonth ? 1 : 0.35,
                    backgroundColor: spent > 0 ? withAlpha(theme.colors.expense, 0.05 + 0.18 * (spent / maxSpent)) : theme.colors.background,
                    borderWidth: isToday ? 2 : 0,
                    borderColor: theme.colors.primary,
                  }}
                >
                  <ThemedText style={{ fontSize: 13, fontWeight: isToday ? '700' : '500' }}>{Number(iso.slice(8))}</ThemedText>
                  {spent > 0 && (
                    <ThemedText numberOfLines={1} style={{ fontSize: 12, color: theme.colors.expense, fontWeight: '600' }}>
                      −{formatMoneyWhole(spent)}
                    </ThemedText>
                  )}
                  {earned > 0 && (
                    <ThemedText numberOfLines={1} style={{ fontSize: 12, color: theme.colors.income, fontWeight: '600' }}>
                      {mask('+' + formatMoneyWhole(earned))}
                    </ThemedText>
                  )}
                  {dayItems.map((it) => {
                    const color = it.kind === 'income' ? theme.colors.income : it.kind === 'debt' ? theme.colors.debt : theme.colors.expense;
                    return (
                      <View
                        key={it.key}
                        style={{
                          borderRadius: 6,
                          paddingHorizontal: 4,
                          paddingVertical: 1,
                          borderWidth: 1,
                          borderStyle: it.future ? 'dashed' : 'solid',
                          borderColor: color,
                          backgroundColor: it.future ? undefined : withAlpha(color, 0.12),
                        }}
                      >
                        <ThemedText numberOfLines={1} style={{ fontSize: 11, color }}>
                          {it.label}
                        </ThemedText>
                        <ThemedText numberOfLines={1} style={{ fontSize: 11, color, fontWeight: '600' }}>
                          {mask((it.kind === 'income' ? '+' : it.kind === 'expense' ? '−' : '') + formatMoneyWhole(it.amount), it.kind === 'income')}
                        </ThemedText>
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </View>
        ))}
        <Legend />
      </Card>

      <View style={{ flexGrow: 1, flexBasis: 360, minWidth: 0, gap: 16 }}>
        <Card>
          <ThemedText style={{ fontSize: 16, fontWeight: '600' }}>{c.balanceTitle}</ThemedText>
          {data?.forecast ? (
            <ForecastChart points={data.forecast.points} today={month === thisMonth ? today : null} main={main} />
          ) : (
            <ThemedText variant="caption">{c.onlyCurrent}</ThemedText>
          )}
          {data?.forecast && month === thisMonth ? (
            <>
              <LowestLine points={data.forecast.points} today={today} main={main} />
              <ThemedText variant="caption">{fmt(c.avgDaily, { amount: formatMoneyWhole(data.forecast.avgDaily, main) })}</ThemedText>
              <ThemedText variant="caption">{c.balanceHint}</ThemedText>
            </>
          ) : null}
        </Card>

        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <ThemedText style={{ fontSize: 16, fontWeight: '600' }}>{c.regular.title}</ThemedText>
            <Pressable onPress={() => setEditing('new')} accessibilityRole="button" style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center', backgroundColor: theme.colors.primarySoft }}>
              <ThemedText style={{ fontSize: 13, color: theme.colors.primaryInk, fontWeight: '500' }}>{c.regular.add}</ThemedText>
            </Pressable>
          </View>
          {payments.length === 0 && <ThemedText variant="caption">{c.regular.empty}</ThemedText>}
          {[...payments].sort((a, b) => a.day - b.day).map((p) => {
            const acc = accounts?.find((a) => a.id === p.accountId);
            const cat = categories?.find((x) => x.id === p.categoryId);
            return (
              <Pressable
                key={p.id}
                onPress={() => setEditing(p)}
                accessibilityRole="button"
                style={({ hovered }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingVertical: 8,
                  paddingHorizontal: 6,
                  borderRadius: 10,
                  borderTopWidth: 1,
                  borderTopColor: theme.colors.border,
                  backgroundColor: hovered ? theme.colors.background : undefined,
                  opacity: p.active ? 1 : 0.5,
                })}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <ThemedText numberOfLines={1} style={{ fontSize: 14, fontWeight: '500' }}>{p.name}</ThemedText>
                  <ThemedText numberOfLines={1} variant="caption" style={{ fontSize: 12 }}>
                    {[fmt(c.regular.every, { day: p.day }), acc?.name, cat?.name, p.active ? null : c.regular.off].filter(Boolean).join(' · ')}
                  </ThemedText>
                </View>
                <ThemedText style={{ fontSize: 14, fontWeight: '600', color: p.type === 'income' ? theme.colors.income : theme.colors.expense }}>
                  {mask((p.type === 'income' ? '+' : '−') + formatMoneyWhole(p.amount, acc?.currency), p.type === 'income')}
                </ThemedText>
                <Pressable
                  onPress={() => void regularActions.setActive(p.id, !p.active)}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: p.active }}
                  accessibilityLabel={c.regular.active}
                  hitSlop={6}
                >
                  <MaterialCommunityIcons name={p.active ? 'toggle-switch' : 'toggle-switch-off-outline'} size={30} color={p.active ? theme.colors.primary : theme.colors.textMuted} />
                </Pressable>
              </Pressable>
            );
          })}
        </Card>
      </View>

      {editing && accounts && categories && (
        <RegularForm payment={editing === 'new' ? null : editing} accounts={accounts} categories={categories} onClose={() => setEditing(null)} />
      )}
    </View>
  );
}

function Legend() {
  const theme = useTheme();
  const chip = (label: string, color: string, dashed = false) => (
    <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 14, height: 10, borderRadius: 3, borderWidth: 1, borderStyle: dashed ? 'dashed' : 'solid', borderColor: color, backgroundColor: dashed ? undefined : withAlpha(color, 0.2) }} />
      <ThemedText variant="caption" style={{ fontSize: 12 }}>{label}</ThemedText>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4 }}>
      {chip(c.legendSpent, theme.colors.expense)}
      {chip(c.legendEarned, theme.colors.income)}
      {chip(c.legendRegular, theme.colors.expense)}
      {chip(c.legendIncome, theme.colors.income)}
      {chip(c.legendDebt, theme.colors.debt)}
      {chip(c.legendFuture, theme.colors.textMuted, true)}
    </View>
  );
}

function LowestLine({ points, today, main }: { points: ReturnType<typeof monthForecast>; today: string; main: Parameters<typeof formatMoneyWhole>[1] }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const low = lowestAhead(points, today);
  if (!low) return null;
  return (
    <ThemedText style={{ fontSize: 14, fontWeight: '500', color: low.balance < 0 ? theme.colors.expense : theme.colors.text }}>
      {fmt(c.lowest, { date: dayMonth(low.date), amount: mask(money(low.balance, main)) })}
    </ThemedText>
  );
}

function ForecastChart({ points, today, main }: { points: ReturnType<typeof monthForecast>; today: string | null; main: Parameters<typeof formatMoneyWhole>[1] }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const [w, onLayout] = useWidth();
  const H = 190;
  const PAD_L = 8;
  const PAD_R = 8;
  const values = points.map((p) => p.balance);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = Math.max(1, (hi - lo) * 0.12);
  const min = lo - pad;
  const max = hi + pad;
  const x = (i: number) => PAD_L + (i / Math.max(1, points.length - 1)) * (w - PAD_L - PAD_R);
  const y = (v: number) => 14 + (1 - (v - min) / (max - min || 1)) * (H - 40);
  const lastActual = points.reduce((k, p, i) => (p.forecast ? k : i), 0);
  const actual = points.slice(0, lastActual + 1).map((p, i) => `${x(i)},${y(p.balance)}`).join(' ');
  const ahead = points.slice(lastActual).map((p, i) => `${x(i + lastActual)},${y(p.balance)}`).join(' ');
  const low = today ? lowestAhead(points, today) : null;
  const lowIdx = low ? points.findIndex((p) => p.date === low.date) : -1;
  const ticks = [0, 9, 19, points.length - 1].filter((i, k, arr) => i < points.length && arr.indexOf(i) === k);
  return (
    <View onLayout={onLayout} style={{ height: H }}>
      {w > 0 && (
        <Svg width={w} height={H}>
          <SvgText fontFamily={fontFamilyFor('400')} x={w - PAD_R} y={y(hi) - 6} fontSize={11} fill={theme.colors.textMuted} textAnchor="end">{mask(money(hi, main))}</SvgText>
          {min < 0 && max > 0 && <Line x1={PAD_L} x2={w - PAD_R} y1={y(0)} y2={y(0)} stroke={theme.colors.border} strokeWidth={1} />}
          <Polyline points={actual} fill="none" stroke={theme.colors.primary} strokeWidth={2.5} strokeLinejoin="round" />
          {points.length - 1 > lastActual && (
            <Polyline points={ahead} fill="none" stroke={theme.colors.primary} strokeWidth={2.5} strokeDasharray="6 5" strokeLinejoin="round" opacity={0.8} />
          )}
          {today && <Circle cx={x(lastActual)} cy={y(points[lastActual]!.balance)} r={5} fill={theme.colors.primary} stroke={theme.colors.surface} strokeWidth={2} />}
          {lowIdx >= 0 && lowIdx !== lastActual && (
            <>
              <Circle cx={x(lowIdx)} cy={y(points[lowIdx]!.balance)} r={5} fill={theme.colors.expense} stroke={theme.colors.surface} strokeWidth={2} />
              <SvgText fontFamily={fontFamilyFor('400')}
                x={Math.min(Math.max(x(lowIdx), 40), w - 40)}
                y={Math.min(y(points[lowIdx]!.balance) + 18, H - 22)}
                fontSize={11}
                fill={theme.colors.expense}
                textAnchor="middle"
              >
                {mask(money(points[lowIdx]!.balance, main))}
              </SvgText>
            </>
          )}
          {ticks.map((i) => (
            <SvgText fontFamily={fontFamilyFor('400')} key={i} x={x(i)} y={H - 4} fontSize={11} fill={theme.colors.textMuted} textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}>
              {Number(points[i]!.date.slice(8))}
            </SvgText>
          ))}
        </Svg>
      )}
    </View>
  );
}
