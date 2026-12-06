import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, IconBadge, ListRow, ThemedText } from '@/components';
import { ACCOUNT_GROUPS, sumInCurrency } from '@/domain/accounts';
import { CURRENCY_INFO, type CurrencyCode } from '@/domain/currency';
import { formatMoney } from '@/domain/money';
import type { RateTable } from '@/domain/rates';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { accountsRepository, type AccountWithBalance } from '@/repositories/accounts';
import { useTheme } from '@/theme';

function subtitle(a: AccountWithBalance): string {
  const parts: string[] = [];
  if (a.type === 'savings' && a.goalAmount) parts.push(`${t.accounts.goal} ${formatMoney(a.goalAmount, a.currency)}`);
  else parts.push(CURRENCY_INFO[a.currency].name);
  if (!a.includeInTotal) parts.push(t.accounts.notInTotal);
  return parts.join(' · ');
}

function AccountRow({ a }: { a: AccountWithBalance }) {
  const theme = useTheme();
  return (
    <ListRow
      left={<IconBadge icon={a.icon} color={a.color} />}
      title={a.name}
      subtitle={subtitle(a)}
      onPress={() => router.push({ pathname: '/account/[id]', params: { id: a.id } })}
      right={
        <ThemedText style={{ color: a.balance < 0 ? theme.colors.expense : theme.colors.text, fontWeight: theme.fontWeight.medium }}>
          {formatMoney(a.balance, a.currency)}
        </ThemedText>
      }
    />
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
  const [showArchive, setShowArchive] = useState(false);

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

  return (
    <View>
      <Card style={{ padding: theme.spacing.lg }}>
        <ThemedText variant="caption">{t.accounts.total}</ThemedText>
        <ThemedText variant="title" style={{ color: total.total < 0 ? theme.colors.expense : theme.colors.text }}>
          {formatMoney(total.total, main)}
        </ThemedText>
        {total.missingRates.length > 0 && (
          <ThemedText variant="caption" style={{ color: theme.colors.debt }}>
            {fmt(t.accounts.missingRates, { list: total.missingRates.join(', ') })}
          </ThemedText>
        )}
      </Card>

      {active.length === 0 && (
        <Card style={{ padding: theme.spacing.lg }}>
          <ThemedText variant="caption">{t.accounts.empty}</ThemedText>
        </Card>
      )}

      {ACCOUNT_GROUPS.map(({ type, title }) => {
        const list = active.filter((a) => a.type === type);
        if (list.length === 0) return null;
        const sum = groupSum(list, main, rates);
        return (
          <Card key={type}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md }}>
              <ThemedText variant="caption">{title}</ThemedText>
              <ThemedText variant="caption" style={{ color: sum.total < 0 ? theme.colors.expense : theme.colors.textMuted }}>
                {formatMoney(sum.total, main)}
              </ThemedText>
            </View>
            {list.map((a) => (
              <AccountRow key={a.id} a={a} />
            ))}
          </Card>
        );
      })}

      <Card>
        <ListRow
          left={<IconBadge icon="plus" color={theme.colors.primary} />}
          title={t.accounts.add}
          onPress={() => router.push({ pathname: '/account/[id]', params: { id: 'new' } })}
        />
      </Card>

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
    </View>
  );
}
