import { View } from 'react-native';

import { router } from 'expo-router';

import { Card, EmptyState, ThemedText } from '@/components';
import { computeFinances } from '@/domain/finances';
import { formatMoney } from '@/domain/money';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { debtsRepository } from '@/repositories/debts';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { RATES_AUTOLOAD } from '@/services/rates/ratesService';

const cell = { flex: 1, textAlign: 'right' } as const;

function Row({ label, a, d, bold }: { label: string; a: string; d: string; bold?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.sm,
        borderTopWidth: bold ? 1 : 0,
        borderTopColor: theme.colors.border,
      }}
    >
      <ThemedText style={{ width: 104, fontWeight: bold ? theme.fontWeight.bold : undefined }}>{label}</ThemedText>
      <ThemedText style={[cell, { color: theme.colors.income }]}>{a}</ThemedText>
      <ThemedText style={[cell, { color: d === '0' ? theme.colors.textMuted : theme.colors.expense }]}>{d}</ThemedText>
    </View>
  );
}

/** «Мои финансы»: assets and debts by currency plus the total in the main currency. */
export function FinancesView() {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const main = useMainCurrency();
  const rates = useRates();
  const { data } = useDbQuery(async () => {
    const [accounts, debts] = await Promise.all([accountsRepository.listWithBalances(), debtsRepository.list({ closed: false })]);
    return { accounts: accounts.filter((a) => !a.archived), debts: debts.filter((d) => d.includeInFinances) };
  });
  if (!data) return null;

  const s = computeFinances(
    data.accounts,
    data.debts.map((d) => ({ direction: d.direction, remaining: d.amount - d.repaidAmount, currency: d.currency })),
    main,
    rates,
  );

  if (s.rows.length === 0) {
    return (
      <EmptyState
        icon="scale-balance"
        title={t.finances.emptyTitle}
        text={t.finances.empty}
        action={t.accounts.add}
        onAction={() => router.push({ pathname: '/account/[id]', params: { id: 'new' } })}
      />
    );
  }

  return (
    <View>
      <Card>
        <View style={{ flexDirection: 'row', paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md }}>
          <View style={{ width: 104 }} />
          <ThemedText variant="caption" style={cell}>{t.finances.assets}</ThemedText>
          <ThemedText variant="caption" style={cell}>{t.finances.debts}</ThemedText>
        </View>
        {s.rows.map((r) => (
          <Row key={r.currency} label={r.currency} a={mask(formatMoney(r.assets))} d={mask(formatMoney(r.debts))} />
        ))}
        <Row label={fmt(t.finances.sum, { main })} a={mask(formatMoney(s.assets))} d={mask(formatMoney(s.debts))} bold />
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            padding: theme.spacing.lg,
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
          }}
        >
          <ThemedText style={{ fontWeight: theme.fontWeight.bold }}>{t.finances.total}</ThemedText>
          <ThemedText
            style={{ fontWeight: theme.fontWeight.bold, color: s.net < 0 ? theme.colors.expense : theme.colors.income }}
          >
            {mask(formatMoney(s.net, main))}
          </ThemedText>
        </View>
      </Card>
      {s.missingRates.length > 0 && (
        <ThemedText variant="caption" style={{ color: theme.colors.debt, marginBottom: theme.spacing.sm }}>
          {fmt(RATES_AUTOLOAD ? t.accounts.missingRates : t.accounts.missingRatesWeb, { list: s.missingRates.join(', ') })}
        </ThemedText>
      )}
      <ThemedText variant="caption">{fmt(t.finances.hint, { main })}</ThemedText>
    </View>
  );
}
