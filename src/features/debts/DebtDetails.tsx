import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Button, Card, ChipGroup, FormField, ListRow, Screen, ThemedText, ToggleRow } from '@/components';
import type { Debt } from '@/db/schema';
import { formatRuDate, parseRuDate, remaining } from '@/domain/debts';
import { exprFromAmount } from '@/domain/calculator';
import { formatMoney, parseAmount, toMajor } from '@/domain/money';
import { humanDate, toIsoDate } from '@/domain/period';
import { CURRENCY_INFO } from '@/domain/currency';
import { useDbQuery } from '@/hooks';
import { fmt, t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { debtsRepository } from '@/repositories/debts';
import { useTheme } from '@/theme';

const f = t.debts.form;
const NO_ACCOUNT = '__none__';

function RepayBlock({ debt }: { debt: Debt }) {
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

function EditBlock({ debt }: { debt: Debt }) {
  const theme = useTheme();
  const [person, setPerson] = useState(debt.person);
  const [amount, setAmount] = useState(exprFromAmount(toMajor(debt.amount)));
  const [due, setDue] = useState(formatRuDate(debt.dueDate));
  const [comment, setComment] = useState(debt.comment ?? '');
  const [include, setInclude] = useState(debt.includeInFinances);
  const [errors, setErrors] = useState<Partial<Record<'person' | 'due' | 'amount', string>>>({});

  async function save() {
    const dueDate = parseRuDate(due);
    const value = parseAmount(amount);
    const errs: typeof errors = {};
    if (!person.trim()) errs.person = f.personRequired;
    if (dueDate === undefined) errs.due = f.dueInvalid;
    if (!debt.closed && (value == null || value <= 0)) errs.amount = f.amountRequired;
    setErrors(errs);
    if (Object.keys(errs).length > 0 || dueDate === undefined) return;
    await debtsRepository.update(debt.id, {
      person: person.trim(),
      dueDate,
      comment: comment.trim() || null,
      includeInFinances: include,
    });
    if (!debt.closed && value != null && value !== debt.amount) await debtsRepository.changeAmount(debt.id, value);
    router.back();
  }

  return (
    <View>
      <FormField label={f.person} value={person} onChangeText={setPerson} error={errors.person} />
      {!debt.closed && (
        <>
          <FormField
            label={f.amount}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            suffix={CURRENCY_INFO[debt.currency].symbol}
            error={errors.amount}
          />
          <ThemedText variant="caption" style={{ marginTop: -theme.spacing.sm, marginBottom: theme.spacing.md }}>
            {f.amountHint}
          </ThemedText>
        </>
      )}
      <FormField label={f.due} value={due} onChangeText={setDue} placeholder="31.12.2026" error={errors.due} />
      <FormField label={f.comment} value={comment} onChangeText={setComment} />
      <ToggleRow label={f.includeInFinances} value={include} onChange={setInclude} />
      <View style={{ marginTop: theme.spacing.lg }}>
        <Button title={t.common.save} onPress={save} />
      </View>
    </View>
  );
}

/** Existing debt: status, repayment, history, editing and deletion. */
export function DebtDetails({ id }: { id: string }) {
  const theme = useTheme();
  const { data } = useDbQuery(async () => {
    const [debt, ops, accounts] = await Promise.all([
      debtsRepository.get(id),
      debtsRepository.operations(id),
      accountsRepository.list({ includeArchived: true }),
    ]);
    return { debt, ops, accountById: new Map(accounts.map((a) => [a.id, a])) };
  }, [id]);

  if (!data) return <Screen>{null}</Screen>;
  const { debt, ops, accountById } = data;
  if (!debt || debt.deleted) {
    return (
      <Screen>
        <ThemedText>{f.notFound}</ThemedText>
      </Screen>
    );
  }

  const lent = debt.direction === 'owed_to_me';
  const left = remaining(debt);
  const color = lent ? theme.colors.income : theme.colors.expense;

  function remove() {
    Alert.alert(fmt(f.deleteConfirm, { name: debt!.person }), f.deleteHint, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.common.delete,
        style: 'destructive',
        onPress: async () => {
          await debtsRepository.remove(id);
          router.back();
        },
      },
    ]);
  }

  const createType = lent ? 'debt_out' : 'debt_in';

  return (
    <Screen>
      <Stack.Screen options={{ title: f.title }} />

      <Card style={{ padding: theme.spacing.lg, gap: theme.spacing.xs }}>
        <ThemedText variant="caption">{lent ? t.debts.owedToMe : t.debts.iOwe}</ThemedText>
        <ThemedText variant="title">{debt.person}</ThemedText>
        <ThemedText style={{ fontSize: theme.fontSize.xl, color: debt.closed ? theme.colors.textMuted : color }}>
          {formatMoney(debt.closed ? debt.amount : left, debt.currency)}
        </ThemedText>
        {debt.closed && <ThemedText variant="caption">{t.debts.closed}</ThemedText>}
      </Card>

      {!debt.closed && <RepayBlock debt={debt} />}

      {ops.length > 0 && (
        <>
          <ThemedText variant="caption" style={{ marginVertical: theme.spacing.sm }}>{f.history}</ThemedText>
          <Card>
            {ops.map((op) => (
              <ListRow
                key={op.id}
                title={op.type === createType ? (lent ? f.historyCreateLent : f.historyCreateBorrowed) : f.historyRepay}
                subtitle={[humanDate(op.date), accountById.get(op.accountId)?.name].filter(Boolean).join(' · ')}
                right={
                  <ThemedText style={{ color: op.type === 'debt_in' ? theme.colors.income : theme.colors.expense }}>
                    {op.type === 'debt_in' ? '+' : '−'}
                    {formatMoney(op.amount, op.currency)}
                  </ThemedText>
                }
              />
            ))}
          </Card>
        </>
      )}

      <View style={{ height: theme.spacing.md }} />
      <EditBlock key={debt.updatedAt} debt={debt} />

      <View style={{ marginTop: theme.spacing.md, marginBottom: theme.spacing.xxl }}>
        <Button title={f.delete} kind="danger" onPress={remove} />
      </View>
    </Screen>
  );
}
