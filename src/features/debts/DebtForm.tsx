import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, ChipGroup, FormField, Screen, ThemedText, ToggleRow } from '@/components';
import { CURRENCIES, CURRENCY_INFO, type CurrencyCode } from '@/domain/currency';
import { parseRuDate } from '@/domain/debts';
import { parseAmount } from '@/domain/money';
import { toIsoDate } from '@/domain/period';
import type { DebtDirection } from '@/domain/types';
import { useDbQuery, useMainCurrency } from '@/hooks';
import { t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { debtsRepository } from '@/repositories/debts';
import { useTheme } from '@/theme';

const f = t.debts.form;
const NO_ACCOUNT = '__none__';

/** Новый долг. */
export function DebtForm() {
  const theme = useTheme();
  const main = useMainCurrency();
  const { data: accounts } = useDbQuery(() => accountsRepository.list());
  const [direction, setDirection] = useState<DebtDirection>('owed_to_me');
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [chosenAccount, setChosenAccount] = useState<string | null>(null);
  const [chosenCurrency, setCurrency] = useState<CurrencyCode | null>(null);
  const [due, setDue] = useState('');
  const [comment, setComment] = useState('');
  const [includeInFinances, setInclude] = useState(true);
  const [errors, setErrors] = useState<Partial<Record<'person' | 'amount' | 'due', string>>>({});
  const [saving, setSaving] = useState(false);

  // Default account: the main one or the first; "none" is an explicit choice.
  const accountId =
    chosenAccount === NO_ACCOUNT ? null : (chosenAccount ?? (accounts?.find((a) => a.isMain) ?? accounts?.[0])?.id ?? null);
  const account = accounts?.find((a) => a.id === accountId) ?? null;
  // With an account the debt is in its currency; without one the user picks it.
  const currency: CurrencyCode = account?.currency ?? chosenCurrency ?? main;
  const lent = direction === 'owed_to_me';

  async function save() {
    const errs: typeof errors = {};
    if (!person.trim()) errs.person = f.personRequired;
    const value = parseAmount(amount);
    if (value == null || value <= 0) errs.amount = f.amountRequired;
    const dueDate = parseRuDate(due);
    if (dueDate === undefined) errs.due = f.dueInvalid;
    setErrors(errs);
    if (Object.keys(errs).length > 0 || value == null || dueDate === undefined) return;

    setSaving(true);
    try {
      await debtsRepository.create({
        person: person.trim(),
        direction,
        amount: value,
        currency,
        dueDate,
        comment: comment.trim() || null,
        includeInFinances,
        accountId,
        date: toIsoDate(new Date()),
      });
      router.back();
    } finally {
      setSaving(false);
    }
  }

  const section = { marginTop: theme.spacing.md, marginBottom: theme.spacing.sm } as const;

  return (
    <Screen>
      <Stack.Screen options={{ title: f.newTitle }} />

      <ThemedText variant="caption" style={{ marginBottom: theme.spacing.sm }}>{f.direction}</ThemedText>
      <ChipGroup<DebtDirection>
        value={direction}
        onChange={setDirection}
        options={[
          { value: 'owed_to_me', label: `${t.debts.lent} (${t.debts.owedToMe.toLowerCase()})` },
          { value: 'i_owe', label: `${t.debts.borrowed} (${t.debts.iOwe.toLowerCase()})` },
        ]}
      />

      <View style={{ height: theme.spacing.lg }} />
      <FormField
        label={f.person}
        placeholder={f.personPlaceholder}
        value={person}
        onChangeText={setPerson}
        error={errors.person}
        autoFocus
      />
      <FormField
        label={f.amount}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0"
        suffix={CURRENCY_INFO[currency].symbol}
        error={errors.amount}
      />

      <ThemedText variant="caption" style={section}>{lent ? f.accountFromLent : f.accountToBorrowed}</ThemedText>
      <ChipGroup<string>
        value={accountId ?? NO_ACCOUNT}
        onChange={setChosenAccount}
        options={[
          ...(accounts ?? []).map((a) => ({ value: a.id, label: `${a.name} (${a.currency})` })),
          { value: NO_ACCOUNT, label: f.noAccount },
        ]}
      />
      <ThemedText variant="caption" style={{ marginTop: theme.spacing.xs }}>
        {account ? (lent ? f.moneyHintLent : f.moneyHintBorrowed) : f.noAccountHint}
      </ThemedText>

      {!account && (
        <>
          <ThemedText variant="caption" style={section}>{f.currency}</ThemedText>
          <ChipGroup<CurrencyCode>
            value={currency}
            onChange={setCurrency}
            options={CURRENCIES.map((c) => ({ value: c, label: c }))}
          />
        </>
      )}

      <View style={{ height: theme.spacing.lg }} />
      <FormField
        label={f.due}
        value={due}
        onChangeText={setDue}
        placeholder="31.12.2026"
        keyboardType="numbers-and-punctuation"
        error={errors.due}
      />
      <FormField label={f.comment} value={comment} onChangeText={setComment} />
      <ToggleRow label={f.includeInFinances} value={includeInFinances} onChange={setInclude} />

      <View style={{ marginTop: theme.spacing.xl, marginBottom: theme.spacing.xxl }}>
        <Button title={t.common.save} onPress={save} disabled={saving} />
      </View>
    </Screen>
  );
}
