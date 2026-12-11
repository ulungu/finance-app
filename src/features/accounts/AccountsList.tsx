import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, CardHeader, EmptyState, IconBadge, LineIcon, ThemedText } from '@/components';
import { ACCOUNT_GROUPS, goalProgress, sumInCurrency } from '@/domain/accounts';
import { dayMonth } from '@/domain/calendar';
import { CURRENCY_INFO, type CurrencyCode } from '@/domain/currency';
import { expectedInterest, type AccountInterest } from '@/domain/interest';
import { formatMoney, formatNumber, toMajor } from '@/domain/money';
import type { RateTable } from '@/domain/rates';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { accountsRepository, type AccountWithBalance } from '@/repositories/accounts';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { AccountActionsSheet } from './AccountActionsSheet';
import { RATES_AUTOLOAD } from '@/services/rates/ratesService';
import { useInterest } from './useInterest';

/** «≈ 1 250 в месяц по процентам» / «≈ 9 000 процентов к 1 марта». */
export function interestLine(a: AccountWithBalance, cfg: AccountInterest | undefined, mask: (text: string) => string = (x) => x): string | null {
  if (!cfg || a.type !== 'savings' || !(cfg.rate > 0)) return null;
  const e = expectedInterest(cfg, a.balance);
  if (e.amount <= 0) return null;
  const amount = mask(formatMoney(e.amount, a.currency));
  return e.perMonth ? fmt(t.accounts.interest.perMonth, { amount }) : fmt(t.accounts.interest.atEnd, { amount, date: dayMonth(e.date!) });
}

function subtitle(a: AccountWithBalance, mask: (text: string) => string): string {
  const parts: string[] = [];
  if (a.type === 'savings' && a.goalAmount) parts.push(`${t.accounts.goal} ${mask(formatMoney(a.goalAmount, a.currency))}`);
  else parts.push(CURRENCY_INFO[a.currency].name);
  if (!a.includeInTotal) parts.push(t.accounts.notInTotal);
  return parts.join(' · ');
}

/** Savings goal: «Цель 15 000, накоплено 30 %» and a thin progress bar in the account colour. */
function GoalProgress({ a, pct }: { a: AccountWithBalance; pct: number }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const reached = pct >= 100;
  return (
    <View style={{ gap: 3 }}>
      <ThemedText numberOfLines={1} style={{ fontSize: 13, color: theme.colors.textMuted }}>
        {reached ? t.accounts.goalReached : `${pct} %`} · {t.accounts.goal} {mask(formatMoney(a.goalAmount ?? 0, a.currency))}
        {a.includeInTotal ? '' : ` · ${t.accounts.notInTotal}`}
      </ThemedText>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.colors.surface2, overflow: 'hidden' }}>
        <View style={{ width: `${pct}%`, height: 6, borderRadius: 3, backgroundColor: reached ? theme.colors.income : theme.cat(a.color) }} />
      </View>
    </View>
  );
}

/** Account row (style Б): tinted icon with the gold star for the main account, amount with its currency under it. */
function AccountRow({ a, onPress, interest }: { a: AccountWithBalance; onPress?: () => void; interest?: string | null }) {
  const theme = useTheme();
  const pct = a.type === 'savings' ? goalProgress(a.balance, a.goalAmount) : null;
  const { mask } = useMoneyMask();
  return (
    <Pressable
      onPress={onPress ?? (() => router.push({ pathname: '/account/[id]', params: { id: a.id } }))}
      accessibilityRole="button"
      android_ripple={{ color: theme.colors.border }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8, minHeight: 60 }}
    >
      <IconBadge icon={a.icon} color={a.color} star={a.isMain} />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <ThemedText numberOfLines={1} style={{ fontSize: 15, fontWeight: '500' }}>{a.name}</ThemedText>
        {pct === null ? (
          <ThemedText numberOfLines={1} style={{ fontSize: 13, color: theme.colors.textMuted }}>{subtitle(a, mask)}</ThemedText>
        ) : (
          <GoalProgress a={a} pct={pct} />
        )}
        {interest ? <ThemedText numberOfLines={1} style={{ fontSize: 13, color: theme.colors.income }}>{interest}</ThemedText> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <ThemedText style={{ fontSize: 16, fontWeight: '600', color: a.balance < 0 ? theme.colors.expense : theme.colors.text }}>
          {mask((a.balance < 0 ? '−' : '') + formatNumber(toMajor(Math.abs(a.balance))))}
        </ThemedText>
        <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>{CURRENCY_INFO[a.currency].symbol}</ThemedText>
      </View>
    </Pressable>
  );
}

/** Dashed «+ Добавить счёт» button under the groups (style Б). */
export function DashedAddButton({ title, onPress }: { title: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{
        height: 48,
        borderRadius: 18,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: theme.colors.outline,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        marginBottom: 10,
      }}
    >
      <LineIcon name="plus" size={18} strokeWidth={2} color={theme.colors.primary} />
      <ThemedText style={{ fontSize: 15, fontWeight: '600', color: theme.colors.primary }}>{title}</ThemedText>
    </Pressable>
  );
}

/** «+ Добавить …» row: tinted avatar and primary-colored label (prototype `.row.add`). */
export function AddRow({ title, onPress, shape = 'square' }: { title: string; onPress: () => void; shape?: 'round' | 'square' }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: theme.colors.border }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: theme.spacing.lg, paddingVertical: 9, minHeight: 56 }}
    >
      <IconBadge icon="plus" color={theme.colors.primarySoft} iconColor={theme.colors.primary} shape={shape} />
      <ThemedText style={{ color: theme.colors.primary, fontWeight: '600' }}>{title}</ThemedText>
    </Pressable>
  );
}

function groupSum(list: AccountWithBalance[], main: CurrencyCode, rates: RateTable) {
  return sumInCurrency(list.map((a) => ({ amount: a.balance, currency: a.currency })), main, rates);
}

export function AccountsList() {
  const theme = useTheme();
  const main = useMainCurrency();
  const rates = useRates();
  const { data: all } = useDbQuery(() => accountsRepository.listWithBalances());
  const { map: interestMap } = useInterest();
  const { mask } = useMoneyMask();
  const [showArchive, setShowArchive] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { active, archived, total } = useMemo(() => {
    const list = all ?? [];
    const act = list.filter((a) => !a.archived);
    return {
      active: act,
      archived: list.filter((a) => a.archived),
      total: groupSum(act.filter((a) => a.includeInTotal), main, rates),
    };
  }, [all, main, rates]);

  if (!all) return null;
  const selected = active.find((a) => a.id === selectedId);

  return (
    <View>
      {total.missingRates.length > 0 && (
        <ThemedText variant="caption" style={{ color: theme.colors.debt, textAlign: 'center', marginBottom: theme.spacing.sm }}>
          {fmt(RATES_AUTOLOAD ? t.accounts.missingRates : t.accounts.missingRatesWeb, { list: total.missingRates.join(', ') })}
        </ThemedText>
      )}

      {active.length === 0 && (
        <EmptyState
          icon="wallet-outline"
          title={t.accounts.emptyTitle}
          text={t.accounts.empty}
          action={t.accounts.add}
          onAction={() => router.push({ pathname: '/account/[id]', params: { id: 'new' } })}
        />
      )}

      {ACCOUNT_GROUPS.map(({ type, title }) => {
        const list = active.filter((a) => a.type === type);
        if (list.length === 0) return null;
        const sum = groupSum(list, main, rates);
        return (
          <Card key={type}>
            <CardHeader
              title={title}
              right={list.some((a) => a.includeInTotal) ? mask(formatNumber(toMajor(sum.total))) : t.accounts.notInTotal}
              rightColor={!list.some((a) => a.includeInTotal) ? theme.colors.textMuted : sum.total < 0 ? theme.colors.expense : theme.colors.text}
            />
            {list.map((a) => (
              <AccountRow key={a.id} a={a} onPress={() => setSelectedId(a.id)} interest={interestLine(a, interestMap[a.id], mask)} />
            ))}
          </Card>
        );
      })}

      {active.length > 0 && (
        <DashedAddButton title={t.accounts.add} onPress={() => router.push({ pathname: '/account/[id]', params: { id: 'new' } })} />
      )}

      {archived.length > 0 && (
        <View>
          <Pressable onPress={() => setShowArchive((v) => !v)} style={{ paddingVertical: theme.spacing.md }}>
            <ThemedText variant="caption">
              {t.accounts.archive} ({archived.length}) {showArchive ? '▴' : '▾'}
            </ThemedText>
          </Pressable>
          {showArchive && (
            <Card style={{ opacity: 0.7 }}>
              {archived.map((a) => (
                <AccountRow key={a.id} a={a} />
              ))}
            </Card>
          )}
        </View>
      )}

      {selected && (
        <AccountActionsSheet account={selected} canTransfer={active.length > 1} onClose={() => setSelectedId(null)} />
      )}
    </View>
  );
}
