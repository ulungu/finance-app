import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { ThemedText } from '@/components';
import { budgetTotals, shiftMonth } from '@/domain/budget';
import { exprFromAmount, parseAmountExpr } from '@/domain/calculator';
import { formatMoneyWhole, toMajor, toMinor, type Minor } from '@/domain/money';
import { monthRange, toIsoDate } from '@/domain/period';
import { convert } from '@/domain/rates';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { budgetsRepository } from '@/repositories/budgets';
import { transactionsRepository } from '@/repositories/transactions';
import { openEntry } from '@/state/entryModal';
import { useMoneyMask } from '@/state/LockProvider';
import { fontFamilyFor, useTheme } from '@/theme';
import { monthShort, useWidth } from '../overview/dashboard/Panel';
import { dayMonth } from '../overview/dashboard/words';

export interface BoardRow {
  key: string;
  icon: string;
  color: string;
  name: string;
  done: Minor;
  plan: Minor;
  onPress: () => void;
  /** Web: saves the plan typed into the field (0 = no plan). */
  setPlan?: (amount: Minor) => void;
}

export type BoardSection = 'expense' | 'savings' | 'income';

const NUM = { fontVariant: ['tabular-nums' as const] };

/** Words that differ between the three budget tabs. */
const WORDS: Record<BoardSection, { left: string; done: string; free: string; freeHint: string; doneShort: string; add: string; limit: string; perDay: boolean }> = {
  expense: { left: 'Можно ещё потратить', done: 'Потрачено по лимитам', free: 'Без лимита', freeHint: 'нажмите, чтобы задать лимит', doneShort: 'Без лимита ещё', add: 'Новая категория', limit: 'Лимит на месяц', perDay: true },
  savings: { left: 'Осталось отложить', done: 'Отложено', free: 'Без плана', freeHint: 'нажмите, чтобы задать план', doneShort: 'Без плана отложено', add: 'Новый счёт', limit: 'План на месяц', perDay: false },
  income: { left: 'Ещё ожидается', done: 'Получено', free: 'Без плана', freeHint: 'нажмите, чтобы задать ожидаемую сумму', doneShort: 'Без плана получено', add: 'Новая категория', limit: 'Ожидаю за месяц', perDay: false },
};

/** Plan field: type a sum (120+45 works), Enter or leaving the field saves, Esc cancels, empty removes the plan. */
function PlanField({ plan, label, onSave }: { plan: Minor; label: string; onSave: (amount: Minor) => void }) {
  const theme = useTheme();
  const main = useMainCurrency();
  const [text, setText] = useState(plan > 0 ? formatMoneyWhole(plan) : '');
  const [bad, setBad] = useState(false);
  const commit = () => {
    const trimmed = text.replace(/\s/g, '');
    if (!trimmed) return onSave(0);
    const v = parseAmountExpr(trimmed);
    if (v == null) return setBad(true);
    setText(formatMoneyWhole(toMinor(v)));
    if (toMinor(v) !== plan) onSave(toMinor(v));
  };
  return (
    <View style={{ gap: 6 }}>
      <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{label}</ThemedText>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 42, borderRadius: 12, borderWidth: 1, borderColor: bad ? theme.colors.expense : theme.colors.border, backgroundColor: theme.colors.background, paddingHorizontal: 12, gap: 8 }}>
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            setBad(false);
          }}
          onFocus={() => setText(plan > 0 ? exprFromAmount(toMajor(plan)) : '')}
          onSubmitEditing={commit}
          onBlur={commit}
          onKeyPress={(e) => {
            if (e.nativeEvent.key === 'Escape') setText(plan > 0 ? formatMoneyWhole(plan) : '');
          }}
          placeholder="нет"
          placeholderTextColor={theme.colors.textMuted}
          accessibilityLabel={label}
          style={[NUM, { flex: 1, minWidth: 0, height: 40, fontSize: 15, color: theme.colors.text, fontFamily: fontFamilyFor('400') }]}
        />
        <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{main}</ThemedText>
      </View>
    </View>
  );
}

/** Status at the right of a row with a plan: «ещё N», amber when ahead of the pace, «сверх N». */
function rowStatus(r: BoardRow, section: BoardSection, share: number, theme: ReturnType<typeof useTheme>, m: (s: string) => string) {
  const over = r.done > r.plan;
  if (section !== 'expense') return over ? { text: 'выполнено', color: theme.colors.positive } : { text: 'ещё ' + m(formatMoneyWhole(r.plan - r.done)), color: theme.colors.textMuted };
  if (over) return { text: 'сверх ' + formatMoneyWhole(r.done - r.plan), color: theme.colors.expense };
  const fast = share > 0 && share < 1 && r.done / r.plan > share + 0.1;
  return { text: 'ещё ' + formatMoneyWhole(r.plan - r.done), color: fast ? theme.colors.debt : theme.colors.positive };
}

/** Right panel: the selected category (or savings account) with its plan and the last six months. */
function Detail({ r, section, month }: { r: BoardRow; section: BoardSection; month: string }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const m = (text: string) => mask(text, section === 'income');
  const main = useMainCurrency();
  const rates = useRates();
  const color = theme.cat(r.color);
  const isAccount = section === 'savings';
  const target = isAccount ? { accountId: r.key } : { categoryId: r.key };
  const key = isAccount ? `a:${r.key}` : r.key;
  const next = shiftMonth(month, 1);
  const from = monthRange(shiftMonth(month, -5)).from;
  const to = monthRange(month).to;
  const { data: txs } = useDbQuery(
    () => transactionsRepository.list({ period: { kind: 'range', from, to }, categoryId: isAccount ? null : r.key, accountId: isAccount ? r.key : null }),
    [r.key, from, to, isAccount],
  );
  const { data: nextLimits } = useDbQuery(() => budgetsRepository.limitsFor(next), [next]);
  const { data: pastLimits } = useDbQuery(async () => Promise.all(Array.from({ length: 6 }, (_, i) => budgetsRepository.limitsFor(shiftMonth(month, i - 5)))), [month]);
  const repeats = r.plan > 0 && (nextLimits?.get(key) ?? 0) > 0;

  const months = useMemo(() => Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5)), [month]);
  const sums = useMemo(() => {
    const ranges = months.map((mo) => monthRange(mo));
    const out = months.map(() => 0);
    for (const tx of txs ?? []) {
      let v: Minor;
      if (isAccount) {
        if (tx.type !== 'transfer' || tx.toAccountId !== r.key) continue;
        v = convert(rates, tx.toAmount ?? tx.amount, tx.currency, main) ?? 0;
      } else {
        if (tx.type !== section) continue;
        v = convert(rates, tx.amount, tx.currency, main) ?? 0;
      }
      const i = ranges.findIndex((rg) => tx.date >= rg.from && tx.date <= rg.to);
      if (i >= 0) out[i]! += v;
    }
    return out;
  }, [txs, months, isAccount, r.key, section, main, rates]);

  const [w, onLayout] = useWidth();
  const H = 96;
  const limitsByMonth = (pastLimits ?? []).map((l) => l.get(key) ?? 0);
  const max = Math.max(1, ...sums, ...limitsByMonth);
  const y = (v: number) => H - 18 - (v / max) * (H - 26);
  const step = w / 6;
  const over = r.plan > 0 && r.done > r.plan;

  return (
    <View accessibilityLabel={r.name} style={{ backgroundColor: theme.colors.surface, borderRadius: 22, padding: 22, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: color }} />
        <ThemedText role="heading" numberOfLines={1} style={{ flex: 1, fontSize: 17, fontWeight: '600' }}>{r.name}</ThemedText>
        {!isAccount && (
          <Pressable onPress={() => router.push({ pathname: '/category/[id]', params: { id: r.key } })} accessibilityRole="link">
            <ThemedText style={{ fontSize: 13, color: theme.colors.primary }}>Настройки</ThemedText>
          </Pressable>
        )}
      </View>
      <ThemedText style={[NUM, { fontSize: 32, fontWeight: '600', letterSpacing: -0.6 }]}>
        {m(formatMoneyWhole(r.done))}
        {r.plan > 0 && <ThemedText style={[NUM, { fontSize: 16, fontWeight: '500', color: theme.colors.textMuted }]}>{' из ' + m(formatMoneyWhole(r.plan))}</ThemedText>}
      </ThemedText>
      {over && section === 'expense' && (
        <ThemedText style={{ padding: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: theme.colors.expenseSoft, color: theme.colors.expenseInk, fontSize: 14 }}>
          {`Сверх плана на ${formatMoneyWhole(r.done - r.plan, main)}.`}
        </ThemedText>
      )}
      {r.setPlan && <PlanField key={r.key + r.plan} plan={r.plan} label={WORDS[section].limit} onSave={r.setPlan} />}
      {r.plan > 0 && (
        <Pressable
          onPress={() => void (repeats ? budgetsRepository.setLimit(next, target, 0) : budgetsRepository.clearLimit(next, target))}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: repeats }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
        >
          <View style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 1.5, borderColor: repeats ? theme.colors.primary : theme.colors.grabber, backgroundColor: repeats ? theme.colors.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {repeats && <ThemedText style={{ fontSize: 11, lineHeight: 12, color: theme.colors.onPrimary, fontWeight: '700' }}>✓</ThemedText>}
          </View>
          <ThemedText style={{ fontSize: 14 }}>Повторять каждый месяц</ThemedText>
        </Pressable>
      )}
      <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>По месяцам</ThemedText>
      <View onLayout={onLayout} style={{ height: H }} accessibilityRole="image" accessibilityLabel={months.map((mo, i) => `${monthShort(mo)} ${m(formatMoneyWhole(sums[i]!))}`).join(', ')}>
        {w > 0 && (
          <Svg width={w} height={H}>
            {sums.map((v, i) => {
              const lim = limitsByMonth[i] ?? 0;
              const bad = section === 'expense' && lim > 0 && v > lim;
              return <Rect key={i} x={i * step + 6} y={y(v)} width={Math.max(4, step - 12)} height={Math.max(2, H - 18 - y(v))} rx={4} fill={bad ? theme.colors.expense : color} opacity={i === 5 ? 1 : 0.7} />;
            })}
            {r.plan > 0 && <Line x1={0} x2={w} y1={y(r.plan)} y2={y(r.plan)} stroke={theme.colors.text} strokeOpacity={0.5} strokeDasharray="4 4" />}
          </Svg>
        )}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row' }}>
          {months.map((mo) => (
            <ThemedText key={mo} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: theme.colors.textMuted }}>{monthShort(mo)}</ThemedText>
          ))}
        </View>
      </View>
      {!isAccount && (
        <Pressable
          onPress={() => openEntry({ type: section === 'income' ? 'income' : 'expense', categoryId: r.key })}
          accessibilityRole="button"
          style={({ hovered }) => ({ height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary, opacity: hovered ? 0.92 : 1 })}
        >
          <ThemedText style={{ fontSize: 15, fontWeight: '600', color: theme.colors.onPrimary }}>{`${section === 'income' ? 'Доход' : 'Расход'} в «${r.name}»`}</ThemedText>
        </Pressable>
      )}
    </View>
  );
}

/** Spent of the plan with a vertical «today by plan» mark. */
function PlanBar({ done, plan, share, color, height }: { done: Minor; plan: Minor; share: number; color: string; height: number }) {
  const theme = useTheme();
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: theme.colors.surface2 }}>
      <View style={{ width: `${Math.min(1, done / Math.max(1, plan)) * 100}%`, height, borderRadius: height / 2, backgroundColor: color }} />
      {share > 0 && share < 1 && (
        <View style={{ position: 'absolute', left: `${share * 100}%`, top: -5, bottom: -5, width: 2, marginLeft: -1, backgroundColor: theme.colors.text, opacity: 0.6 }} />
      )}
    </View>
  );
}

/** Caption under the «today by plan» mark: centred on it, but near the ends of the month it stops at the edge of the bar. */
function MarkCaption({ share, text }: { share: number; text: string }) {
  const theme = useTheme();
  const [barW, onBarLayout] = useWidth();
  const [textW, onTextLayout] = useWidth();
  const left = Math.max(0, Math.min(barW - textW, barW * share - textW / 2));
  return (
    <View onLayout={onBarLayout} style={{ position: 'absolute', top: 20, left: 0, right: 0, flexDirection: 'row' }}>
      <ThemedText
        numberOfLines={1}
        onLayout={onTextLayout}
        style={[NUM, { flexShrink: 0, marginLeft: left, fontSize: 12, color: theme.colors.textMuted, opacity: barW > 0 && textW > 0 ? 1 : 0 }]}
      >
        {text}
      </ThemedText>
    </View>
  );
}

/** Web «Бюджет» on a wide window: summary, categories with a limit as rows, the others as chips, details on the right. */
export function BudgetBoard({ rows, section, month, share }: { rows: BoardRow[]; section: BoardSection; month: string; share: number }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const m = (text: string) => mask(text, section === 'income');
  const [selected, setSelected] = useState<string | null>(null);
  const words = WORDS[section];
  const limited = rows.filter((r) => r.plan > 0);
  const free = rows.filter((r) => r.plan <= 0);
  const sel = rows.find((r) => r.key === selected) ?? limited[0] ?? rows[0];
  const { plan, done, rest } = budgetTotals(rows);
  const doneLimited = limited.reduce((s, r) => s + r.done, 0);
  const freeDone = free.reduce((s, r) => s + r.done, 0);
  const today = toIsoDate(new Date());
  const { to: last } = monthRange(month);
  const current = today >= monthRange(month).from && today <= last;
  const daysLeft = current ? Math.round((Date.parse(last) - Date.parse(today)) / 86400000) + 1 : 0;
  const byToday = Math.round(plan * share);
  const showMark = section === 'expense' && current;

  const addNew = () =>
    section === 'savings'
      ? router.push({ pathname: '/account/[id]', params: { id: 'new' } })
      : router.push({ pathname: '/category/[id]', params: { id: 'new', kind: section === 'income' ? 'income' : 'expense' } });

  const summary = (
    <View accessibilityLabel="Итог бюджета" style={{ backgroundColor: theme.colors.surface, borderRadius: 22, paddingVertical: 24, paddingHorizontal: 26 }}>
      {plan === 0 ? (
        <View style={{ gap: 6 }}>
          <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>{section === 'expense' ? 'Лимитов на этот месяц нет' : 'Плана на этот месяц нет'}</ThemedText>
          <ThemedText style={{ fontSize: 15 }}>{`Нажмите на категорию ниже и задайте сумму. ${section === 'expense' ? 'Потрачено' : words.done} за месяц: ${m(formatMoneyWhole(done))}.`}</ThemedText>
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 32, rowGap: 6 }}>
            <View>
              <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>{rest < 0 && section === 'expense' ? 'Сверх плана' : words.left}</ThemedText>
              <ThemedText style={[NUM, { fontSize: 44, lineHeight: 48, fontWeight: '600', letterSpacing: -1, color: rest < 0 && section === 'expense' ? theme.colors.expense : section === 'expense' ? theme.colors.positive : theme.colors.text }]}>
                {m(formatMoneyWhole(Math.abs(rest), 'PRB'))}
              </ThemedText>
            </View>
            {words.perDay && daysLeft > 0 && rest > 0 && (
              <ThemedText style={{ fontSize: 15, paddingBottom: 6 }}>
                {'около '}
                <ThemedText style={[NUM, { fontSize: 15, fontWeight: '600' }]}>{`${formatMoneyWhole(Math.floor(rest / daysLeft))} в день`}</ThemedText>
                {` до ${dayMonth(last)}`}
              </ThemedText>
            )}
          </View>
          <View style={{ marginTop: 20, marginBottom: showMark ? 22 : 0 }} accessibilityRole="image" accessibilityLabel={`${words.done} ${formatMoneyWhole(doneLimited)} из плана ${formatMoneyWhole(plan)}`}>
            <PlanBar done={doneLimited} plan={plan} share={showMark ? share : 0} height={14} color={rest < 0 && section === 'expense' ? theme.colors.expense : theme.colors.primary} />
            {showMark && <MarkCaption share={share} text={`сегодня по плану ${formatMoneyWhole(byToday)}`} />}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 28, rowGap: 6, marginTop: 14 }}>
            {(
              [
                ['План', plan],
                [words.done, doneLimited],
                ...(freeDone > 0 ? [[words.doneShort, freeDone] as const] : []),
              ] as const
            ).map(([label, v]) => (
              <ThemedText key={label} style={{ fontSize: 14, color: theme.colors.textMuted }}>
                {label + ' '}
                <ThemedText style={[NUM, { fontSize: 14, fontWeight: '600', color: theme.colors.text }]}>{m(formatMoneyWhole(v))}</ThemedText>
              </ThemedText>
            ))}
          </View>
        </>
      )}
    </View>
  );

  const limitedCard = limited.length > 0 && (
    <View accessibilityLabel="С лимитом" style={{ backgroundColor: theme.colors.surface, borderRadius: 18, paddingVertical: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 22, paddingTop: 14, paddingBottom: 8 }}>
        <ThemedText role="heading" style={{ fontSize: 17, fontWeight: '600' }}>{section === 'expense' ? 'С лимитом' : 'С планом'}</ThemedText>
        {showMark && <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>черта на полосе: где надо быть сегодня</ThemedText>}
      </View>
      {limited.map((r) => {
        const on = sel?.key === r.key;
        const st = rowStatus(r, section, share, theme, m);
        const over = r.done > r.plan && section === 'expense';
        return (
          <Pressable
            key={r.key}
            onPress={() => setSelected(r.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={({ hovered }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 18,
              paddingVertical: 12,
              paddingHorizontal: 22,
              backgroundColor: on ? theme.colors.primarySoft : hovered ? theme.colors.background : 'transparent',
            })}
          >
            {on && <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: theme.colors.primary }} />}
            <View style={{ width: 150, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: theme.cat(r.color) }} />
              <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>{r.name}</ThemedText>
            </View>
            <View style={{ flex: 1, minWidth: 80 }}>
              <PlanBar done={r.done} plan={r.plan} share={showMark ? share : 0} height={10} color={over ? theme.colors.expense : theme.cat(r.color)} />
            </View>
            <ThemedText numberOfLines={1} style={[NUM, { width: 140, textAlign: 'right', fontSize: 14 }]}>
              {m(formatMoneyWhole(r.done))}
              <ThemedText style={[NUM, { fontSize: 14, color: theme.colors.textMuted }]}>{' из ' + m(formatMoneyWhole(r.plan))}</ThemedText>
            </ThemedText>
            <ThemedText numberOfLines={1} style={[NUM, { width: 110, textAlign: 'right', fontSize: 14, fontWeight: '600', color: st.color }]}>{st.text}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );

  const freeCard = (
    <View accessibilityLabel={words.free} style={{ backgroundColor: theme.colors.surface, borderRadius: 18, padding: 22, gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <ThemedText role="heading" style={{ fontSize: 17, fontWeight: '600' }}>{words.free}</ThemedText>
        <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>{words.freeHint}</ThemedText>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {free.map((r) => {
          const on = sel?.key === r.key;
          return (
            <Pressable
              key={r.key}
              onPress={() => setSelected(r.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={({ hovered }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingVertical: 8,
                paddingHorizontal: 12,
                borderRadius: 12,
                borderWidth: on ? 2 : 1,
                borderColor: on ? theme.colors.primary : hovered ? theme.colors.grabber : theme.colors.border,
                backgroundColor: on ? theme.colors.primarySoft : theme.colors.background,
              })}
            >
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: theme.cat(r.color) }} />
              <ThemedText style={{ fontSize: 14 }}>{r.name}</ThemedText>
              <ThemedText style={[NUM, { fontSize: 14, fontWeight: '600' }]}>{m(formatMoneyWhole(r.done))}</ThemedText>
            </Pressable>
          );
        })}
        <Pressable
          onPress={addNew}
          accessibilityRole="button"
          style={({ hovered }) => ({ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: theme.colors.outline, backgroundColor: hovered ? theme.colors.primarySoft : 'transparent' })}
        >
          <ThemedText style={{ fontSize: 14, color: theme.colors.primary }}>{words.add}</ThemedText>
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
      <View style={{ flex: 1, minWidth: 0, gap: 20 }}>
        {summary}
        {limitedCard}
        {freeCard}
      </View>
      {sel && (
        <View style={{ width: 360 }}>
          <Detail key={sel.key} r={sel} section={section} month={month} />
        </View>
      )}
    </View>
  );
}
