import { router } from 'expo-router';
import { useState } from 'react';

import { Screen, SegmentedControl } from '@/components';
import { AccountsDesktop } from '@/features/accounts/AccountsDesktop';
import { AccountsList, DashedAddButton } from '@/features/accounts/AccountsList';
import { DebtsView } from '@/features/debts/DebtsView';
import { FinancesView } from '@/features/finances/FinancesView';
import { PinGate } from '@/features/security/PinGate';
import { useIsWide } from '@/hooks/useIsWide';
import { t } from '@/i18n';

type Sub = 'list' | 'finances' | 'debts';

/** Счета: three sub-views (on a wide web window all three side by side) — list of accounts, «Мои финансы», «Долги». Dashed buttons add an account or a debt.
 * On the phone with a PIN set, the section opens only after the PIN. */
export default function AccountsScreen() {
  const [sub, setSub] = useState<Sub>('list');
  const wide = useIsWide();
  if (wide)
    return (
      <Screen wideMaxWidth={1320}>
        <AccountsDesktop />
      </Screen>
    );
  return (
    <PinGate hint={t.security.accountsHint}>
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
      {sub === 'debts' && (
        <>
          <DebtsView />
          <DashedAddButton title={t.debts.add} onPress={() => router.push('/debt/new')} />
        </>
      )}
    </Screen>
    </PinGate>
  );
}
