import { router, useNavigation } from 'expo-router';
import { useLayoutEffect, useState } from 'react';

import { HeaderIconButton, Screen, SegmentedControl } from '@/components';
import { AccountsList } from '@/features/accounts/AccountsList';
import { DebtsView } from '@/features/debts/DebtsView';
import { FinancesView } from '@/features/finances/FinancesView';
import { t } from '@/i18n';

type Sub = 'list' | 'finances' | 'debts';

/** Счета: three sub-views — list of accounts, «Мои финансы», «Долги». The header «+» adds an account or a debt. */
export default function AccountsScreen() {
  const navigation = useNavigation();
  const [sub, setSub] = useState<Sub>('list');

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderIconButton
          icon="plus"
          onPress={() =>
            sub === 'debts'
              ? router.push('/debt/new')
              : router.push({ pathname: '/account/[id]', params: { id: 'new' } })
          }
        />
      ),
    });
  }, [navigation, sub]);

  return (
    <Screen>
      <SegmentedControl<Sub>
        value={sub}
        onChange={setSub}
        segments={[
          { value: 'list', label: t.accounts.list },
          { value: 'finances', label: t.accounts.myFinances },
          { value: 'debts', label: t.accounts.debts },
        ]}
      />
      {sub === 'list' && <AccountsList />}
      {sub === 'finances' && <FinancesView />}
      {sub === 'debts' && <DebtsView />}
    </Screen>
  );
}
