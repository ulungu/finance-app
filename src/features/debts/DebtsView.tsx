import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Card, EmptyState, IconBadge, ListRow, SegmentedControl, ThemedText } from '@/components';
import { sumInCurrency } from '@/domain/accounts';
import { formatRuDate, isOverdue, remaining } from '@/domain/debts';
import { formatMoney } from '@/domain/money';
import { toIsoDate } from '@/domain/period';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { useIsWide } from '@/hooks/useIsWide';
import { fmt, t } from '@/i18n';
import { debtsRepository } from '@/repositories/debts';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { DebtActionsSheet } from './DebtActionsSheet';

type Tab = 'active' | 'closed';

export function DebtsView() {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const main = useMainCurrency();
  const rates = useRates();
  const wide = useIsWide();
  const [tab, setTab] = useState<Tab>('active');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data: all } = useDbQuery(() => debtsRepository.list());
  const today = toIsoDate(new Date());

  const { list, owedToMe, iOwe } = useMemo(() => {
    const active = (all ?? []).filter((d) => !d.closed);
    const sum = (dir: 'owed_to_me' | 'i_owe') =>
      sumInCurrency(
        active.filter((d) => d.direction === dir).map((d) => ({ amount: remaining(d), currency: d.currency })),
        main,
        rates,
      ).total;
    return {
      list: (all ?? []).filter((d) => (tab === 'active' ? !d.closed : d.closed)),
      owedToMe: sum('owed_to_me'),
      iOwe: sum('i_owe'),
    };
  }, [all, tab, main, rates]);

  if (!all) return null;
  const selected = all.find((d) => d.id === selectedId && !d.closed);

  return (
    <View>
      <View style={{ flexDirection: 'row', gap: theme.spacing.md, marginBottom: theme.spacing.md }}>
        <Card style={{ flex: 1, padding: theme.spacing.md, marginBottom: 0 }}>
          <ThemedText variant="caption">{t.debts.owedToMe}</ThemedText>
          <ThemedText style={{ color: theme.colors.income, fontWeight: theme.fontWeight.bold }}>
            {mask(formatMoney(owedToMe, main))}
          </ThemedText>
        </Card>
        <Card style={{ flex: 1, padding: theme.spacing.md, marginBottom: 0 }}>
          <ThemedText variant="caption">{t.debts.iOwe}</ThemedText>
          <ThemedText style={{ color: theme.colors.expense, fontWeight: theme.fontWeight.bold }}>
            {mask(formatMoney(iOwe, main))}
          </ThemedText>
        </Card>
      </View>

      <SegmentedControl<Tab>
        value={tab}
        onChange={setTab}
        segments={[
          { value: 'active', label: t.debts.active },
          { value: 'closed', label: t.debts.closed },
        ]}
      />

      {list.length === 0 ? (
        tab === 'active' ? (
          <EmptyState
            icon="handshake-outline"
            title={t.debts.emptyActiveTitle}
            text={t.debts.emptyActive}
            action={t.debts.add}
            onAction={() => router.push('/debt/new')}
          />
        ) : (
          <EmptyState icon="check-circle-outline" title={t.debts.emptyClosedTitle} text={t.debts.emptyClosed} />
        )
      ) : (
        <Card>
          {list.map((d) => {
            const lent = d.direction === 'owed_to_me';
            const left = remaining(d);
            const overdue = !d.closed && isOverdue(d.dueDate, today);
            const parts: string[] = [lent ? t.debts.owedToMe : t.debts.iOwe];
            if (d.dueDate && !d.closed) parts.push(fmt(overdue ? t.debts.overdue : t.debts.due, { date: formatRuDate(d.dueDate) }));
            if (d.comment) parts.push(d.comment);
            return (
              <ListRow
                key={d.id}
                left={<IconBadge icon="handshake-outline" color={lent ? theme.colors.income : theme.colors.debt} />}
                title={d.person}
                subtitle={parts.join(' · ')}
                // A closed debt has nothing to act on, and the wide web opens the full window at once.
                onPress={() => (d.closed || wide ? router.push({ pathname: '/debt/[id]', params: { id: d.id } }) : setSelectedId(d.id))}
                right={
                  <View style={{ alignItems: 'flex-end' }}>
                    <ThemedText
                      style={{
                        fontWeight: theme.fontWeight.medium,
                        color: d.closed ? theme.colors.textMuted : lent ? theme.colors.income : theme.colors.expense,
                      }}
                    >
                      {mask(formatMoney(d.closed ? d.amount : left, d.currency))}
                    </ThemedText>
                  </View>
                }
              />
            );
          })}
        </Card>
      )}

      {selected ? <DebtActionsSheet key={selected.id} debt={selected} onClose={() => setSelectedId(null)} /> : null}
    </View>
  );
}
