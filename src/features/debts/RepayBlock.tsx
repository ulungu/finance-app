import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, ChipGroup, ThemedText } from '@/components';
import type { Debt } from '@/db/schema';
import { remaining } from '@/domain/debts';
import { formatMoney } from '@/domain/money';
import { toIsoDate } from '@/domain/period';
import { useDbQuery } from '@/hooks';
import { fmt, t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { debtsRepository } from '@/repositories/debts';
import { useTheme } from '@/theme';

const f = t.debts.form;
const NO_ACCOUNT = '__none__';

/** «Долг вернули»: which account the money goes to or comes from, and the button that closes the debt. */
export function RepayBlock({ debt, onDone }: { debt: Debt; onDone?: () => void }) {
  const theme = useTheme();
  const lent = debt.direction === 'owed_to_me';
  const { data: accounts } = useDbQuery(() => accountsRepository.list());
  const sameCurrency = (accounts ?? []).filter((a) => a.currency === debt.currency);
  const [chosenAccount, setChosenAccount] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const accountId = chosenAccount === NO_ACCOUNT ? null : (chosenAccount ?? sameCurrency[0]?.id ?? null);

  async function repay() {
    setSaving(true);
    try {
      await debtsRepository.markRepaid(debt.id, accountId, toIsoDate(new Date()));
      onDone?.();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card style={{ padding: theme.spacing.lg }}>
      <ThemedText style={{ fontWeight: theme.fontWeight.bold, marginBottom: theme.spacing.md }}>
        {fmt(lent ? f.repayTitleLent : f.repayTitleBorrowed, { name: debt.person })}
      </ThemedText>
      <ThemedText variant="caption" style={{ marginBottom: theme.spacing.sm }}>
        {lent ? f.repayAccountLent : f.repayAccountBorrowed}
      </ThemedText>
      <ChipGroup<string>
        value={accountId ?? NO_ACCOUNT}
        onChange={setChosenAccount}
        options={[...sameCurrency.map((a) => ({ value: a.id, label: a.name })), { value: NO_ACCOUNT, label: f.noAccount }]}
      />
      <View style={{ marginTop: theme.spacing.lg, gap: theme.spacing.sm }}>
        <Button title={`${f.repay}: ${formatMoney(remaining(debt), debt.currency)}`} onPress={repay} disabled={saving} />
        <ThemedText variant="caption">{f.repayHint}</ThemedText>
      </View>
    </Card>
  );
}
