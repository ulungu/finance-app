import { useState } from 'react';

import { AddButton, Placeholder, Screen, SegmentedControl } from '@/components';
import { AccountsList } from '@/features/accounts/AccountsList';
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
        {sub === 'debts' && <Placeholder title={t.accounts.debts} note={`${t.debts.iOwe} / ${t.debts.owedToMe}`} />}
      </Screen>
      {sub === 'debts' && <AddButton href="/debt/new" />}
    </Screen>
  );
}
