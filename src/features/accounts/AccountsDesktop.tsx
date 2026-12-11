import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { IconBadge, ThemedText } from '@/components';
import { ACCOUNT_GROUPS, goalEtaMonth, goalProgress } from '@/domain/accounts';
import { MONTH_NAMES_PREP } from '@/domain/calendar';
import { accountMovement, monthsEnding } from '@/domain/analytics';
import { CURRENCY_INFO } from '@/domain/currency';
import { interestGrowsAccount } from '@/domain/interest';
import { formatMoney, type Minor } from '@/domain/money';
import { monthOf, monthRange, toIsoDate } from '@/domain/period';
import { useDbQuery } from '@/hooks';
import { t } from '@/i18n';
import { accountsRepository, type AccountWithBalance } from '@/repositories/accounts';
import { categoriesRepository } from '@/repositories/categories';
import { transactionsRepository } from '@/repositories/transactions';
import { openEntry } from '@/state/entryModal';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { interestLine } from './AccountsList';
import { useInterest } from './useInterest';
import { DebtsView } from '../debts/DebtsView';
import { FinancesView } from '../finances/FinancesView';
import { monthShort, useWidth } from '../overview/dashboard/Panel';

function Box({ children, gap = 10 }: { children: React.ReactNode; gap?: number }) {
  const theme = useTheme();
  return <View style={{ backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, padding: 16, gap }}>{children}</View>;
}

function Head({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <ThemedText style={{ fontSize: 16, fontWeight: '600' }}>{title}</ThemedText>
      {action && (
        <Pressable onPress={onAction} accessibilityRole="button" style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center', backgroundColor: theme.colors.primarySoft }}>
          <ThemedText style={{ fontSize: 13, color: theme.colors.primaryInk, fontWeight: '500' }}>{action}</ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const money = (v: Minor, a: AccountWithBalance) => `${v < 0 ? '−' : ''}${formatMoney(Math.abs(v), a.currency)}`;

function BalanceLine({ values, months, color }: { values: Minor[]; months: string[]; color: string }) {
  const theme = useTheme();
  const [w, onLayout] = useWidth();
  const H = 130;
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const x = (i: number) => 8 + (i / Math.max(1, values.length - 1)) * (w - 16);
  const y = (v: number) => 10 + (1 - (v - min) / (max - min || 1)) * (H - 20);
  return (
    <View>
      <View onLayout={onLayout} style={{ height: H }}>
        {w > 0 && (
          <Svg width={w} height={H}>
            <Polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
            {values.map((v, i) => (
              <Circle key={i} cx={x(i)} cy={y(v)} r={i === values.length - 1 ? 5 : 3} fill={color} stroke={theme.colors.surface} strokeWidth={1.5} />
            ))}
          </Svg>
        )}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {months.map((m) => (
          <ThemedText key={m} variant="caption" style={{ fontSize: 11 }}>{monthShort(m)}</ThemedText>
        ))}
      </View>
    </View>
  );
}

function AccountDetail({ a }: { a: AccountWithBalance }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const color = theme.cat(a.color);
  const today = toIsoDate(new Date());
  const months = monthsEnding(monthOf(today), 6);
  const from = monthRange(months[0]!).from;
  const { data: txs } = useDbQuery(() => transactionsRepository.list({ accountId: a.id }), [a.id]);
  const { data: cats } = useDbQuery(() => categoriesRepository.listAll());
  const names = useMemo(() => new Map((cats ?? []).map((c) => [c.id, c.name])), [cats]);
  const { map: interestMap } = useInterest();
  const interestCfg = a.type === 'savings' ? interestMap[a.id] : undefined;
  const interestText = interestLine(a, interestCfg, mask);

  const info = useMemo(() => {
    const list = txs ?? [];
    const cur = monthRange(months[5]!);
    let inn = 0;
    let out = 0;
    let count = 0;
    for (const tx of list) {
      if (tx.date < cur.from || tx.date > cur.to) continue;
      const v = accountMovement(tx, a.id);
      if (v > 0) inn += v;
      else out += v;
      count++;
    }
    const history = months.map((m) => {
      const end = monthRange(m).to;
      let bal = a.balance;
      for (const tx of list) if (tx.date > end) bal -= accountMovement(tx, a.id);
      return bal;
    });
    const recent = list.slice(0, 8).map((tx) => ({
      id: tx.id,
      date: tx.date,
      label:
        tx.type === 'transfer'
          ? t.desk.transfer
          : (tx.categoryId && names.get(tx.categoryId)) || t.overview.noCategory,
      note: (tx.subcategoryId && names.get(tx.subcategoryId)) || tx.note || '',
      value: accountMovement(tx, a.id),
    }));
    return { inn, out, count, history, recent };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txs, a.id, a.balance, names, from]);

  const pct = a.type === 'savings' ? goalProgress(a.balance, a.goalAmount) : null;
  const eta = pct != null ? goalEtaMonth(a.balance, a.goalAmount, info.history, months[5]!, interestCfg) : null;
  const stat = (label: string, value: string, c?: string) => (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, borderRadius: 14, padding: 10, paddingHorizontal: 12 }}>
      <ThemedText variant="caption">{label}</ThemedText>
      <ThemedText numberOfLines={1} style={{ fontWeight: '600', fontSize: 16, color: c ?? theme.colors.text }}>{value}</ThemedText>
    </View>
  );

  return (
    <Box gap={12}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 17, fontWeight: '600' }}>{a.name}</ThemedText>
        <Pressable onPress={() => openEntry({ accountId: a.id })} accessibilityRole="button" style={pillStyle(theme)}>
          <ThemedText style={pillText(theme)}>{t.desk.operation}</ThemedText>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: '/account/[id]', params: { id: a.id } })} accessibilityRole="button" style={pillStyle(theme)}>
          <ThemedText style={pillText(theme)}>{t.desk.edit}</ThemedText>
        </Pressable>
      </View>
      <View>
        <ThemedText variant="caption">{t.desk.balance}</ThemedText>
        <ThemedText style={{ fontSize: 32, fontWeight: '600', letterSpacing: -0.6, color: a.balance < 0 ? theme.colors.expense : theme.colors.text }}>
          {mask(money(a.balance, a))}
        </ThemedText>
        <ThemedText variant="caption">{CURRENCY_INFO[a.currency].name}</ThemedText>
        {interestText ? <ThemedText variant="caption" style={{ color: theme.colors.income, marginTop: 2 }}>{interestText}</ThemedText> : null}
      </View>
      {pct != null && (
        <View style={{ gap: 4 }}>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.colors.surface2 }}>
            <View style={{ width: `${pct}%`, height: 8, borderRadius: 4, backgroundColor: pct >= 100 ? theme.colors.income : color }} />
          </View>
          <ThemedText variant="caption">
            {pct} % · {t.accounts.goal} {mask(formatMoney(a.goalAmount ?? 0, a.currency))}
          </ThemedText>
          {pct >= 100 ? (
            <ThemedText variant="caption" style={{ color: theme.colors.income }}>{t.accounts.goalReached}</ThemedText>
          ) : eta ? (
            <ThemedText variant="caption" style={{ color: theme.colors.text }}>
              {(interestCfg && interestGrowsAccount(interestCfg) ? t.accounts.goalEtaInterest : t.accounts.goalEta).replace('{month}', `${MONTH_NAMES_PREP[Number(eta.slice(5)) - 1]} ${eta.slice(0, 4)}`)}
            </ThemedText>
          ) : null}
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {stat(t.desk.inMonth, mask('+' + formatMoney(info.inn, a.currency)), theme.colors.income)}
        {stat(t.desk.outMonth, mask(info.out ? '−' + formatMoney(-info.out, a.currency) : '0'), info.out ? theme.colors.expense : undefined)}
        {stat(t.desk.opsMonth, String(info.count))}
      </View>
      <ThemedText variant="caption">{t.desk.balanceHistory}</ThemedText>
      <BalanceLine values={info.history} months={months} color={color} />
      <View>
        <ThemedText variant="caption" style={{ marginBottom: 2 }}>{t.desk.recentAccount}</ThemedText>
        {info.recent.length === 0 ? (
          <ThemedText variant="caption">{t.desk.noOps}</ThemedText>
        ) : (
          info.recent.map((op) => (
            <View key={op.id} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingVertical: 7, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
              <ThemedText variant="caption" style={{ width: 46 }}>{`${op.date.slice(8, 10)}.${op.date.slice(5, 7)}`}</ThemedText>
              <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>
                {op.label}
                {op.note ? <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{'  ' + op.note}</ThemedText> : null}
              </ThemedText>
              <ThemedText style={{ fontSize: 14, fontWeight: '600', color: op.value < 0 ? theme.colors.expense : theme.colors.income }}>
                {mask((op.value < 0 ? '−' : '+') + formatMoney(Math.abs(op.value), a.currency))}
              </ThemedText>
            </View>
          ))
        )}
      </View>
    </Box>
  );
}

const pillStyle = (theme: ReturnType<typeof useTheme>) => ({
  height: 32,
  paddingHorizontal: 12,
  borderRadius: 16,
  justifyContent: 'center' as const,
  backgroundColor: theme.colors.primarySoft,
});
const pillText = (theme: ReturnType<typeof useTheme>) => ({ fontSize: 13, color: theme.colors.primaryInk, fontWeight: '500' as const });

/** Desktop «Счета»: accounts on the left, the selected one in the middle, «Мои финансы» and «Долги» on the right. */
export function AccountsDesktop() {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const { data: all } = useDbQuery(() => accountsRepository.listWithBalances());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const active = (all ?? []).filter((a) => !a.archived);
  const archived = (all ?? []).filter((a) => a.archived);
  const sel = active.find((a) => a.id === selectedId) ?? active[0];
  const newAccount = () => router.push({ pathname: '/account/[id]', params: { id: 'new' } });

  return (
    <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
      <View style={{ width: 320 }}>
        <Box gap={4}>
          <Head title={t.tabs.accounts} action={t.desk.addAccount} onAction={newAccount} />
          {active.length === 0 && <ThemedText variant="caption">{t.accounts.empty}</ThemedText>}
          {ACCOUNT_GROUPS.map(({ type, title }) => {
            const list = active.filter((a) => a.type === type);
            if (list.length === 0) return null;
            return (
              <View key={type}>
                <ThemedText variant="caption" style={{ fontSize: 12, marginTop: 10, marginBottom: 2, marginLeft: 6 }}>{title}</ThemedText>
                {list.map((a) => {
                  const on = a.id === sel?.id;
                  return (
                    <Pressable
                      key={a.id}
                      onPress={() => setSelectedId(a.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={({ hovered }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        padding: 8,
                        borderRadius: 14,
                        backgroundColor: on ? theme.colors.primarySoft : hovered ? theme.colors.background : 'transparent',
                      })}
                    >
                      <IconBadge icon={a.icon} color={a.color} star={a.isMain} size={36} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <ThemedText numberOfLines={1} style={{ fontWeight: '500' }}>{a.name}</ThemedText>
                        <ThemedText variant="caption" style={{ fontSize: 12 }}>{a.currency}</ThemedText>
                      </View>
                      <ThemedText style={{ fontWeight: '600', color: a.balance < 0 ? theme.colors.expense : theme.colors.text }}>{mask(money(a.balance, a))}</ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
          {archived.length > 0 && (
            <ThemedText variant="caption" style={{ marginTop: 8, marginLeft: 6 }}>
              {t.accounts.archive}: {archived.length}
            </ThemedText>
          )}
        </Box>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>{sel ? <AccountDetail key={sel.id} a={sel} /> : null}</View>
      <View style={{ width: 340, gap: 16 }}>
        <Box>
          <Head title={t.accounts.myFinances} />
          <FinancesView />
        </Box>
        <Box>
          <Head title={t.accounts.debts} action={t.desk.addDebt} onAction={() => router.push('/debt/new')} />
          <DebtsView />
        </Box>
      </View>
    </View>
  );
}
