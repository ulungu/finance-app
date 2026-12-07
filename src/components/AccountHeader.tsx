import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { sumInCurrency } from '@/domain/accounts';
import { formatMoney } from '@/domain/money';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { useFilters } from '@/state/FiltersProvider';
import { useTheme } from '@/theme';
import { PickerSheet } from './PickerSheet';
import { ThemedText } from './ThemedText';

const ALL = '__all__';

/** Header title: «Все счета» / selected account with its balance. Tapping picks the account filter. */
export function AccountHeader() {
  const theme = useTheme();
  const main = useMainCurrency();
  const rates = useRates();
  const { accountId, setAccountId } = useFilters();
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

  return (
    <>
      <Pressable onPress={() => setOpen(true)} hitSlop={8}>
        <View style={{ alignItems: 'center' }}>
          <ThemedText variant="caption" numberOfLines={1}>{(selected?.name ?? t.header.allAccounts) + ' ▾'}</ThemedText>
          <ThemedText numberOfLines={1} style={{ fontWeight: '600', fontSize: theme.fontSize.xl }}>
            {selected ? formatMoney(selected.balance, selected.currency) : formatMoney(total, main)}
          </ThemedText>
        </View>
      </Pressable>
      <PickerSheet
        visible={open}
        title={t.header.show}
        items={[
          { id: ALL, title: t.header.allAccounts, icon: 'layers-outline', color: theme.colors.primary, right: formatMoney(total, main) },
          ...active.map((a) => ({ id: a.id, title: a.name, icon: a.icon, color: a.color, right: formatMoney(a.balance, a.currency) })),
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
