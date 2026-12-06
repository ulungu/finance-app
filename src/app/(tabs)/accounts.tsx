import { useState } from 'react';

import { AddButton, Screen, SegmentedControl } from '@/components';
import { AccountsList } from '@/features/accounts/AccountsList';
import { DebtsView } from '@/features/debts/DebtsView';
import { FinancesView } from '@/features/finances/FinancesView';
import { t } from '@/i18n';

type Sub = 'list' | 'finances' | 'debts';

/** Счета: three sub-views — list of accounts, «Мои финансы», «Долги». */
export default function AccountsScreen() {
  const [sub, setSub] = useState<Sub>('list');
  return (
    <Screen scroll={false}>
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
      {sub === 'debts' && <AddButton href="/debt/new" />}
    </Screen>
  );
}
