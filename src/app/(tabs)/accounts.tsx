import { useState } from 'react';

import { AddButton, Placeholder, Screen, SegmentedControl } from '@/components';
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
        {sub === 'list' && <Placeholder title={t.accounts.list} note="Группы: обычные, долговые, накопительные" />}
        {sub === 'finances' && <Placeholder title={t.accounts.myFinances} note="Активы и долги по валютам" />}
        {sub === 'debts' && <Placeholder title={t.accounts.debts} note={`${t.debts.iOwe} / ${t.debts.owedToMe}`} />}
      </Screen>
      <AddButton href={sub === 'debts' ? '/debt/new' : '/account/new'} />
    </Screen>
  );
}
