import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMoneyMask } from '@/state/LockProvider';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { ThemedText, lineIcon } from '@/components';
import { shiftMonth } from '@/domain/budget';
import { convert } from '@/domain/rates';
import { exprFromAmount, parseAmountExpr } from '@/domain/calculator';
import { formatMoneyWhole, toMajor, toMinor, type Minor } from '@/domain/money';
import { monthRange } from '@/domain/period';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { categoriesRepository } from '@/repositories/categories';
import { transactionsRepository } from '@/repositories/transactions';
import { openEntry } from '@/state/entryModal';
import { fontFamilyFor, useTheme, withAlpha } from '@/theme';
import { monthShort, useWidth } from '../overview/dashboard/Panel';

export interface BoardRow {
  key: string;
  icon: string;
  color: string;
  name: string;
  done: Minor;
  plan: Minor;
  onPress: () => void;
  /** Web: saves the plan typed into the inline field (0 = no plan). */
  setPlan?: (amount: Minor) => void;
}

/**
 * «План на месяц» as a small keyboard field: click, type (120+45 works), Enter saves, Esc cancels,
 * an empty field removes the plan.
 */
function PlanInput({ plan, label, onSave, m = (x: string) => x }: { plan: Minor; label: string; onSave: (amount: Minor) => void; m?: (text: string) => string }) {
  const theme = useTheme();
  const main = useMainCurrency();
  const [text, setText] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const commit = () => {
    if (text === null) return;
    const trimmed = text.trim();
    if (!trimmed) {
      onSave(0);
      setText(null);
      return;
    }
    const v = parseAmountExpr(trimmed.replace(/\s/g, ''));
    if (v == null) return setBad(true);
    onSave(toMinor(v));
    setText(null);
  };
  if (text === null) {
    return (
      <Pressable
        onPress={() => setText(plan > 0 ? exprFromAmount(toMajor(plan)) : '')}
        accessibilityRole="button"
        style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: hovered ? theme.colors.surface2 : theme.colors.background })}
      >
        <ThemedText style={{ flex: 1, fontSize: 13, color: theme.colors.textMuted }}>{label}</ThemedText>
        <ThemedText style={{ fontWeight: '600' }}>{plan > 0 ? m(formatMoneyWhole(plan, main)) : '—'}</ThemedText>
        <MaterialCommunityIcons name="pencil-outline" size={16} color={theme.colors.primary} />
      </Pressable>
    );
  }
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingRight: 6, borderRadius: 14, backgroundColor: theme.colors.background, borderWidth: 1.5, borderColor: bad ? theme.colors.expense : theme.colors.primary }}>
        <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{label}</ThemedText>
        <TextInput
          value={text}
          autoFocus
          onChangeText={(v) => {
            setText(v);
            setBad(false);
          }}
          onSubmitEditing={commit}
          onKeyPress={(e) => {
            if (e.nativeEvent.key === 'Escape') setText(null);
          }}
          onBlur={() => setText(null)}
          placeholder="0"
          placeholderTextColor={theme.colors.textMuted}
          accessibilityLabel={label}
          style={{ flex: 1, minWidth: 0, height: 40, textAlign: 'right', fontSize: 16, color: theme.colors.text, fontFamily: fontFamilyFor('600') }}
        />
        <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{main}</ThemedText>
      </View>
      <ThemedText variant="caption" style={{ fontSize: 12 }}>{t.budget.inlineHint}</ThemedText>
    </View>
  );
}

export type BoardSection = 'expense' | 'savings' | 'income';

const TILE = 200;
const GAP = 10;

function Tile({ r, section, share, selected, width, onPress }: { r: BoardRow; section: BoardSection; share: number; selected: boolean; width: number; onPress: () => void }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  // The closed lock hides the income plan and what came in.
  const m = (text: string) => mask(text, section === 'income');
  const color = theme.cat(r.color);
  const over = r.plan > 0 && r.done > r.plan;
  const bad = over && section === 'expense';
  const fast = section === 'expense' && !over && r.plan > 0 && share < 1 && r.done > r.plan * share * 1.1;
  const note =
    r.plan === 0
      ? section === 'expense'
        ? t.budget.rowSet
        : t.budget.rowSetPlan
      : bad
        ? fmt(t.budget.rowOver, { amount: m(formatMoneyWhole(r.done - r.plan)) })
        : over
          ? t.budget.rowDone
          : fast
            ? fmt(t.desk.fast, { plan: m(formatMoneyWhole(r.plan)) })
            : fmt(t.desk.ofLeft, { plan: m(formatMoneyWhole(r.plan)), left: m(formatMoneyWhole(r.plan - r.done)) });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ hovered }) => ({
        width,
        padding: 12,
        paddingHorizontal: 14,
        gap: 6,
        borderRadius: 18,
        backgroundColor: theme.colors.surface,
        borderWidth: 2,
        borderColor: selected ? theme.colors.primary : hovered ? theme.colors.border : 'transparent',
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(color, 0.18) }}>
          <MaterialCommunityIcons name={lineIcon(r.icon)} size={17} color={color} />
        </View>
        <ThemedText numberOfLines={1} style={{ flex: 1, fontWeight: '500' }}>{r.name}</ThemedText>
      </View>
      <ThemedText style={{ fontSize: 18, fontWeight: '600' }}>{m(formatMoneyWhole(r.done))}</ThemedText>
      {r.plan > 0 && (
        <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.colors.surface2 }}>
          <View style={{ width: `${Math.min(1, r.done / r.plan) * 100}%`, height: 8, borderRadius: 4, backgroundColor: bad ? theme.colors.expense : color }} />
          {section === 'expense' && share > 0 && share < 1 && (
            <View style={{ position: 'absolute', left: `${share * 100}%`, top: -4, bottom: -4, width: 2, marginLeft: -1, borderRadius: 1, backgroundColor: theme.colors.text }} />
          )}
        </View>
      )}
      <ThemedText
        numberOfLines={1}
        style={{ fontSize: 12, color: r.plan === 0 ? theme.colors.primary : bad || fast ? theme.colors.expense : theme.colors.textMuted, fontWeight: bad ? '600' : '400' }}
      >
        {note}
      </ThemedText>
    </Pressable>
  );
}

/** Right panel: the selected category (or savings account) in detail. */
function Detail({ r, section, month }: { r: BoardRow; section: BoardSection; month: string }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  // The closed lock hides the income plan and what came in.
  const m = (text: string) => mask(text, section === 'income');
  const main = useMainCurrency();
  const rates = useRates();
  const color = theme.cat(r.color);
  const isAccount = section === 'savings';
  const from = monthRange(shiftMonth(month, -5)).from;
  const to = monthRange(month).to;
  const { data: txs } = useDbQuery(
    () =>
      transactionsRepository.list({
        period: { kind: 'range', from, to },
        categoryId: isAccount ? null : r.key,
        accountId: isAccount ? r.key : null,
      }),
    [r.key, from, to, isAccount],
  );
  const { data: all } = useDbQuery(() => categoriesRepository.listAll());
  const names = useMemo(() => new Map((all ?? []).map((c) => [c.id, c.name])), [all]);

  const info = useMemo(() => {
    const months = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5));
    const ranges = months.map((m) => monthRange(m));
    const sums = months.map(() => 0);
    const subs = new Map<string, Minor>();
    const recent: { id: string; date: string; label: string; value: Minor }[] = [];
    const cur = ranges[5]!;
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
      if (i >= 0) sums[i]! += v;
      if (tx.date >= cur.from && tx.date <= cur.to) {
        if (!isAccount && tx.subcategoryId) subs.set(tx.subcategoryId, (subs.get(tx.subcategoryId) ?? 0) + v);
        if (recent.length < 5) recent.push({ id: tx.id, date: tx.date, label: (tx.subcategoryId && names.get(tx.subcategoryId)) || tx.note || r.name, value: v });
      }
    }
    return { months, sums, subs: [...subs.entries()].sort((a, b) => b[1] - a[1]), recent };
  }, [txs, isAccount, r.key, r.name, section, month, main, rates, names]);

  const max = Math.max(1, ...info.sums);
  const sign = section === 'expense' ? '−' : '+';
  const valueColor = section === 'expense' ? theme.colors.expense : theme.colors.income;

  return (
    <View style={{ backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, padding: 18, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <MaterialCommunityIcons name={lineIcon(r.icon)} size={22} color={color} />
        <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 17, fontWeight: '600' }}>{r.name}</ThemedText>
        {!isAccount && (
          <Pressable onPress={() => router.push({ pathname: '/category/[id]', params: { id: r.key } })} accessibilityRole="button" style={pill(theme)}>
            <ThemedText style={{ fontSize: 13, color: theme.colors.primaryInk, fontWeight: '500' }}>{t.desk.settings}</ThemedText>
          </Pressable>
        )}
      </View>
      <ThemedText style={{ fontSize: 30, fontWeight: '600', letterSpacing: -0.5 }}>
        {m(formatMoneyWhole(r.done, main))}
      </ThemedText>
      {r.setPlan ? (
        <PlanInput key={r.key} plan={r.plan} label={t.desk.planMonth} onSave={r.setPlan} m={m} />
      ) : (
        <Pressable onPress={r.onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: theme.colors.background }}>
          <ThemedText style={{ flex: 1, fontSize: 13, color: theme.colors.textMuted }}>{t.desk.planMonth}</ThemedText>
          <ThemedText style={{ fontWeight: '600' }}>{r.plan > 0 ? m(formatMoneyWhole(r.plan, main)) : '—'}</ThemedText>
          <MaterialCommunityIcons name="pencil-outline" size={16} color={theme.colors.primary} />
        </Pressable>
      )}

      <ThemedText variant="caption">{t.desk.byMonths}</ThemedText>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 80 }}>
        {info.sums.map((v, i) => (
          <View key={i} style={{ flex: 1, height: `${Math.max(3, (v / max) * 100)}%`, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderRadius: 2, backgroundColor: color, opacity: i === 5 ? 1 : 0.45 }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: -6 }}>
        {info.months.map((m) => (
          <ThemedText key={m} variant="caption" style={{ flex: 1, textAlign: 'center', fontSize: 11 }}>{monthShort(m)}</ThemedText>
        ))}
      </View>

      {info.subs.length > 0 && (
        <View style={{ gap: 6 }}>
          <ThemedText variant="caption">{t.desk.subcategories}</ThemedText>
          {info.subs.map(([id, v]) => (
            <View key={id} style={{ gap: 3 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <ThemedText numberOfLines={1} style={{ fontSize: 14, flex: 1 }}>{names.get(id) ?? '—'}</ThemedText>
                <ThemedText style={{ fontSize: 14, fontWeight: '600' }}>{m(formatMoneyWhole(v))}</ThemedText>
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.colors.surface2 }}>
                <View style={{ width: `${r.done > 0 ? Math.min(1, v / r.done) * 100 : 0}%`, height: 6, borderRadius: 3, backgroundColor: color }} />
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={{ gap: 2 }}>
        <ThemedText variant="caption">{t.desk.recent}</ThemedText>
        {info.recent.length === 0 ? (
          <ThemedText variant="caption">{t.desk.noOps}</ThemedText>
        ) : (
          info.recent.map((op) => (
            <View key={op.id} style={{ flexDirection: 'row', paddingVertical: 6, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
              <ThemedText variant="caption" style={{ width: 52 }}>{`${op.date.slice(8, 10)}.${op.date.slice(5, 7)}`}</ThemedText>
              <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{op.label}</ThemedText>
              <ThemedText style={{ fontSize: 14, fontWeight: '600', color: valueColor }}>{m(sign + formatMoneyWhole(op.value))}</ThemedText>
            </View>
          ))
        )}
      </View>

      {!isAccount && (
        <Pressable
          onPress={() => openEntry({ type: section === 'income' ? 'income' : 'expense', categoryId: r.key })}
          accessibilityRole="button"
          style={{ height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary }}
        >
          <ThemedText style={{ color: theme.colors.onPrimary, fontWeight: '600' }}>
            {fmt(section === 'income' ? t.desk.addIncome : t.desk.addExpense, { name: r.name })}
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

function pill(theme: ReturnType<typeof useTheme>) {
  return { height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center' as const, backgroundColor: theme.colors.primarySoft };
}

/** Desktop budget: category tiles with their plan, details of the selected one on the right. */
export function BudgetBoard({ rows, section, month, share }: { rows: BoardRow[]; section: BoardSection; month: string; share: number }) {
  const theme = useTheme();
  const [w, onLayout] = useWidth();
  const [selected, setSelected] = useState<string | null>(null);
  const sel = rows.find((r) => r.key === selected) ?? rows[0];
  const cols = Math.max(1, Math.floor((w + GAP) / (TILE + GAP)));
  const tileW = w > 0 ? Math.floor((w - (cols - 1) * GAP) / cols) : TILE;
  const newKind = section === 'income' ? 'income' : 'expense';

  return (
    <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
      <View onLayout={onLayout} style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
        {w > 0 &&
          rows.map((r) => (
            <Tile key={r.key} r={r} section={section} share={share} selected={sel?.key === r.key} width={tileW} onPress={() => setSelected(r.key)} />
          ))}
        {w > 0 && (
          <Pressable
            onPress={() =>
              section === 'savings'
                ? router.push({ pathname: '/account/[id]', params: { id: 'new' } })
                : router.push({ pathname: '/category/[id]', params: { id: 'new', kind: newKind } })
            }
            accessibilityRole="button"
            style={{ width: tileW, minHeight: 110, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <ThemedText style={{ color: theme.colors.primary, fontWeight: '500' }}>
              {section === 'savings' ? t.budget.addSavings : t.desk.newCategory}
            </ThemedText>
          </Pressable>
        )}
      </View>
      {sel && (
        <View style={{ width: 380 }}>
          <Detail key={sel.key} r={sel} section={section} month={month} />
        </View>
      )}
    </View>
  );
}
