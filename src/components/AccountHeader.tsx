import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { sumInCurrency } from '@/domain/accounts';
import { CURRENCY_INFO } from '@/domain/currency';
import { formatMoney, formatNumber, toMajor } from '@/domain/money';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { PickerSheet } from './PickerSheet';
import { LineIcon } from './LineIcon';
import { ThemedText } from './ThemedText';

const ALL = '__all__';

/** Header title: «Все счета» / selected account with its balance (dots while the lock is closed). Tapping picks the account filter. */
export function AccountHeader({ inline = false }: { inline?: boolean }) {
  const theme = useTheme();
  const main = useMainCurrency();
  const rates = useRates();
  const { accountId, setAccountId } = useFilters();
  const { mask } = useMoneyMask();
  const [open, setOpen] = useState(false);
  const { data: accounts } = useDbQuery(() => accountsRepository.listWithBalances());

  const active = useMemo(() => (accounts ?? []).filter((a) => !a.archived), [accounts]);
  const selected = active.find((a) => a.id === accountId) ?? null;
  const total = useMemo(
    () =>
      sumInCurrency(
        active.filter((a) => a.includeInTotal).map((a) => ({ amount: a.balance, currency: a.currency })),
        main,
        rates,
      ).total,
    [active, main, rates],
  );

  const shownAmount = selected ? selected.balance : total;
  const shownCurrency = selected ? selected.currency : main;

  return (
    <>
      <Pressable onPress={() => setOpen(true)} hitSlop={8} accessibilityRole="button">
        <View style={inline ? { flexDirection: 'row', alignItems: 'baseline', gap: 8 } : { alignItems: 'flex-start' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <ThemedText numberOfLines={1} style={{ fontSize: 14, fontWeight: inline ? '400' : '500', color: theme.colors.textMuted }}>
              {selected?.name ?? t.header.allAccounts}
            </ThemedText>
            {!inline && <LineIcon name="chevronDown" size={14} strokeWidth={2.2} color={theme.colors.textMuted} />}
          </View>
          <ThemedText numberOfLines={1} style={{ fontSize: inline ? 17 : 28, fontWeight: '600', letterSpacing: inline ? -0.2 : -0.5, fontVariant: ['tabular-nums'] }}>
            {mask(formatNumber(toMajor(shownAmount)))}
            <ThemedText style={{ fontSize: inline ? 17 : 16, fontWeight: inline ? '600' : '500', color: inline ? theme.colors.text : theme.colors.textMuted }}>
              {' '}{CURRENCY_INFO[shownCurrency].symbol}
            </ThemedText>
          </ThemedText>
        </View>
      </Pressable>
      <PickerSheet
        visible={open}
        title={t.header.show}
        items={[
          { id: ALL, title: t.header.allAccounts, icon: 'layers-outline', color: theme.colors.primary, right: mask(formatMoney(total, main)) },
          ...active.map((a) => ({ id: a.id, title: a.name, icon: a.icon, color: a.color, right: mask(formatMoney(a.balance, a.currency)) })),
        ]}
        onClose={() => setOpen(false)}
        onPick={(id) => {
          setAccountId(id === ALL ? null : id);
          setOpen(false);
        }}
      />
    </>
  );
}
