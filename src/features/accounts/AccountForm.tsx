import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import {
  Button,
  ChipGroup,
  DateField,
  FormField,
  IconBadge,
  IconColorPicker,
  Screen,
  ThemedText,
  ToggleRow,
} from '@/components';
import { DEFAULT_ACCOUNT_LOOK } from '@/domain/accounts';
import { CURRENCIES, CURRENCY_INFO, type CurrencyCode } from '@/domain/currency';
import type { AccountInterest, InterestPayout } from '@/domain/interest';
import { parseAmount, toMajor, type Minor } from '@/domain/money';
import { toIsoDate } from '@/domain/period';
import { ACCOUNT_TYPES, type AccountType } from '@/domain/types';
import { useDbQuery, useMainCurrency } from '@/hooks';
import { fmt, t } from '@/i18n';
import { accountsRepository, type AccountWithBalance } from '@/repositories/accounts';
import { settingsRepository } from '@/repositories/settings';
import { useTheme } from '@/theme';
import { AdjustmentChoice, adjustmentRecord, FIX_ONLY, type AdjustmentMode } from './AdjustmentChoice';
import { interestActions } from './useInterest';

const ACCOUNT_ICONS = [
  'wallet-outline', 'credit-card-outline', 'cash', 'cash-multiple', 'piggy-bank-outline', 'bank-outline',
  'safe', 'diamond-stone', 'hand-coin-outline', 'currency-usd', 'briefcase-outline', 'home-outline',
  'car', 'cellphone', 'airplane', 'gift-outline', 'school-outline', 'baby-carriage', 'receipt-text-outline', 'laptop',
];

const f = t.accounts.form;
const fi = t.accounts.interest;

/** Optional interest of a savings account, as edited in the form. */
interface InterestState {
  on: boolean;
  rate: string;
  payout: InterestPayout;
  capitalize: boolean;
  /** '' = this account */
  payTo: string;
  startDate: string;
  endDate: string | null;
}

function interestState(cfg: AccountInterest | undefined): InterestState {
  if (!cfg) return { on: false, rate: '', payout: 'monthly', capitalize: true, payTo: '', startDate: toIsoDate(new Date()), endDate: null };
  return {
    on: true,
    rate: String(cfg.rate).replace('.', ','),
    payout: cfg.payout,
    capitalize: cfg.capitalize,
    payTo: cfg.payoutAccountId ?? '',
    startDate: cfg.startDate,
    endDate: cfg.endDate,
  };
}

/** Text shown in an amount field for a stored value (empty for null/0 when optional). */
function amountText(v: Minor | null | undefined, keepZero = false): string {
  if (v == null || (v === 0 && !keepZero)) return '';
  return String(toMajor(v)).replace('.', ',');
}

interface FormState {
  name: string;
  icon: string;
  color: string;
  type: AccountType;
  currency: CurrencyCode;
  description: string;
  balance: string;
  extra: string; // credit limit (regular) or goal (savings)
  includeInTotal: boolean;
  isMain: boolean;
  archived: boolean;
}

function emptyState(currency: CurrencyCode): FormState {
  return {
    name: '',
    ...DEFAULT_ACCOUNT_LOOK.regular,
    type: 'regular',
    currency,
    description: '',
    balance: '',
    extra: '',
    includeInTotal: true,
    isMain: false,
    archived: false,
  };
}

function stateFromAccount(a: AccountWithBalance): FormState {
  return {
    name: a.name,
    icon: a.icon,
    color: a.color,
    type: a.type,
    currency: a.currency,
    description: a.description ?? '',
    // Debt accounts are shown as a positive "amount owed".
    balance: amountText(a.type === 'debt' ? -a.balance : a.balance, true),
    extra: amountText(a.type === 'savings' ? a.goalAmount : a.creditLimit),
    includeInTotal: a.includeInTotal,
    isMain: a.isMain,
    archived: a.archived,
  };
}

export function AccountForm({ id }: { id: string }) {
  const theme = useTheme();
  const isNew = id === 'new';
  const mainCurrency = useMainCurrency();
  const [original, setOriginal] = useState<AccountWithBalance | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [s, setS] = useState<FormState>(() => emptyState(mainCurrency));
  const [errors, setErrors] = useState<Partial<Record<'name' | 'balance' | 'extra' | 'rate' | 'endDate', string>>>({});
  const [interest, setInterest] = useState<InterestState>(() => interestState(undefined));
  const setI = <K extends keyof InterestState>(k: K, v: InterestState[K]) => setInterest((p) => ({ ...p, [k]: v }));
  const { data: allAccounts } = useDbQuery(() => accountsRepository.listWithBalances());
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<AdjustmentMode>(FIX_ONLY);
  const [modeError, setModeError] = useState(false);

  useEffect(() => {
    if (isNew) return;
    void accountsRepository.getWithBalance(id).then((a) => {
      if (!a) return setNotFound(true);
      setOriginal(a);
      setS(stateFromAccount(a));
    });
    void settingsRepository.get('accountInterest').then((m) => setInterest(interestState(m?.[id])));
  }, [id, isNew]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setS((p) => ({ ...p, [k]: v }));

  const changeType = (type: AccountType) =>
    setS((p) => {
      const oldLook = DEFAULT_ACCOUNT_LOOK[p.type];
      const lookUntouched = p.icon === oldLook.icon && p.color === oldLook.color;
      return {
        ...p,
        type,
        ...(lookUntouched ? DEFAULT_ACCOUNT_LOOK[type] : {}),
        ...(isNew ? { includeInTotal: type !== 'debt' } : {}),
      };
    });

  async function save() {
    const errs: typeof errors = {};
    const name = s.name.trim();
    if (!name) errs.name = f.nameRequired;
    const balance = s.balance.trim() ? parseAmount(s.balance) : 0;
    if (balance == null) errs.balance = f.amountInvalid;
    const extra = s.extra.trim() ? parseAmount(s.extra) : null;
    if (s.extra.trim() && extra == null) errs.extra = f.amountInvalid;
    let interestCfg: AccountInterest | null = null;
    if (s.type === 'savings' && interest.on) {
      const rate = Number(interest.rate.trim().replace(',', '.'));
      if (!interest.rate.trim() || !Number.isFinite(rate) || rate <= 0 || rate > 1000) errs.rate = fi.rateInvalid;
      if (interest.payout === 'end' && !interest.endDate) errs.endDate = fi.endRequired;
      else if (interest.endDate && interest.endDate <= interest.startDate) errs.endDate = fi.endBeforeStart;
      const monthly = interest.payout === 'monthly';
      interestCfg = {
        rate,
        payout: interest.payout,
        capitalize: monthly && interest.capitalize,
        payoutAccountId: monthly && !interest.capitalize && interest.payTo ? interest.payTo : null,
        startDate: interest.startDate,
        endDate: interest.endDate,
      };
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0 || balance == null) return;
    if (original && mode.record && !mode.categoryId && (s.type === 'debt' ? -Math.abs(balance) : balance) !== original.balance) return setModeError(true);

    const desired = s.type === 'debt' ? -Math.abs(balance) : balance;
    const data = {
      name,
      icon: s.icon,
      color: s.color,
      type: s.type,
      description: s.description.trim() || null,
      creditLimit: s.type === 'regular' ? extra : null,
      goalAmount: s.type === 'savings' ? extra : null,
      includeInTotal: s.includeInTotal,
      isMain: s.isMain,
      archived: s.archived,
    };

    setSaving(true);
    try {
      let accountId: string | null = null;
      if (isNew) {
        accountId = await accountsRepository.create({ ...data, currency: s.currency, initialBalance: desired });
      } else if (original) {
        accountId = id;
        await accountsRepository.update(id, data);
        // A changed balance is recorded as a «Корректировка» operation, so history explains the difference.
        await accountsRepository.adjustBalance(original, desired, adjustmentRecord(mode));
      }
      if (accountId) await interestActions.save(accountId, interestCfg, toIsoDate(new Date()));
      router.back();
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!original) return;
    const hasOps = await accountsRepository.hasTransactions(id);
    Alert.alert(fmt(f.deleteConfirm, { name: original.name }), hasOps ? f.deleteHasOps : f.deleteNoOps, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: hasOps ? t.common.archive : t.common.delete,
        style: 'destructive',
        onPress: async () => {
          await accountsRepository.remove(id);
          router.back();
        },
      },
    ]);
  }

  if (notFound) {
    return (
      <Screen>
        <ThemedText>{f.notFound}</ThemedText>
      </Screen>
    );
  }

  const symbol = CURRENCY_INFO[s.currency].symbol;
  const section = { marginTop: theme.spacing.lg, marginBottom: theme.spacing.sm } as const;

  return (
    <Screen>
      <Stack.Screen options={{ title: isNew ? f.newTitle : f.editTitle }} />

      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.md }}>
        <View style={{ paddingTop: 22 }}>
          <IconBadge icon={s.icon} color={s.color} size={48} />
        </View>
        <View style={{ flex: 1 }}>
          <FormField
            label={f.name}
            placeholder={f.namePlaceholder}
            value={s.name}
            onChangeText={(v) => set('name', v)}
            error={errors.name}
            autoFocus={isNew}
          />
        </View>
      </View>

      <ThemedText variant="caption" style={section}>{f.type}</ThemedText>
      <ChipGroup<AccountType>
        value={s.type}
        onChange={changeType}
        options={ACCOUNT_TYPES.map((type) => ({ value: type, label: t.accounts.types[type] }))}
      />
      <ThemedText variant="caption" style={{ marginTop: theme.spacing.xs }}>
        {t.accounts.typeHints[s.type]}
      </ThemedText>

      <ThemedText variant="caption" style={section}>{f.currency}</ThemedText>
      <ChipGroup<CurrencyCode>
        value={s.currency}
        onChange={(c) => set('currency', c)}
        disabled={!isNew}
        options={CURRENCIES.map((c) => ({ value: c, label: c }))}
      />
      {!isNew && <ThemedText variant="caption" style={{ marginTop: theme.spacing.xs }}>{f.currencyLocked}</ThemedText>}

      <View style={{ height: theme.spacing.lg }} />
      <FormField
        label={s.type === 'debt' ? f.debtAmount : f.balance}
        value={s.balance}
        onChangeText={(v) => set('balance', v)}
        keyboardType="decimal-pad"
        placeholder="0"
        suffix={symbol}
        error={errors.balance}
      />
      {original && (() => {
        const typed = s.balance.trim() ? parseAmount(s.balance) : 0;
        if (typed == null) return null;
        const desiredNow = s.type === 'debt' ? -Math.abs(typed) : typed;
        return (
          <AdjustmentChoice
            delta={desiredNow - original.balance}
            currency={original.currency}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setModeError(false);
            }}
            error={modeError}
          />
        );
      })()}
      {s.type !== 'debt' && (
        <FormField
          label={`${s.type === 'savings' ? f.goal : f.creditLimit} (${f.optional})`}
          value={s.extra}
          onChangeText={(v) => set('extra', v)}
          keyboardType="decimal-pad"
          placeholder="0"
          suffix={symbol}
          error={errors.extra}
        />
      )}
      {s.type === 'savings' && (
        <View style={{ marginBottom: theme.spacing.md }}>
          <ToggleRow label={fi.toggle} hint={fi.toggleHint} value={interest.on} onChange={(v) => setI('on', v)} />
          {interest.on && (
            <View style={{ marginTop: theme.spacing.sm }}>
              <FormField
                label={fi.rate}
                value={interest.rate}
                onChangeText={(v) => setI('rate', v)}
                keyboardType="decimal-pad"
                placeholder="12"
                suffix="%"
                error={errors.rate}
              />
              <ThemedText variant="caption" style={{ marginBottom: theme.spacing.sm }}>{fi.payout}</ThemedText>
              <ChipGroup<InterestPayout>
                value={interest.payout}
                onChange={(v) => setI('payout', v)}
                options={[
                  { value: 'monthly', label: fi.monthly },
                  { value: 'end', label: fi.end },
                ]}
              />
              <View style={{ height: theme.spacing.md }} />
              <DateField label={fi.startDate} value={interest.startDate} onChange={(v) => setI('startDate', v ?? toIsoDate(new Date()))} />
              {interest.payout === 'monthly' && (
                <ThemedText variant="caption" style={{ marginTop: -theme.spacing.sm, marginBottom: theme.spacing.md }}>{fi.startHint}</ThemedText>
              )}
              <DateField
                label={interest.payout === 'end' ? fi.endDate : fi.endOptional}
                value={interest.endDate}
                onChange={(v) => setI('endDate', v)}
              />
              {errors.endDate && (
                <ThemedText variant="caption" style={{ color: theme.colors.expense, marginTop: -theme.spacing.sm, marginBottom: theme.spacing.md }}>
                  {errors.endDate}
                </ThemedText>
              )}
              {interest.payout === 'monthly' && (
                <>
                  <ToggleRow label={fi.capitalize} hint={fi.capitalizeHint} value={interest.capitalize} onChange={(v) => setI('capitalize', v)} />
                  {!interest.capitalize && (() => {
                    const others = (allAccounts ?? []).filter((a) => a.id !== id && !a.archived && a.type !== 'debt' && a.currency === s.currency);
                    if (others.length === 0) return null;
                    return (
                      <View style={{ marginTop: theme.spacing.sm }}>
                        <ThemedText variant="caption" style={{ marginBottom: theme.spacing.sm }}>{fi.payTo}</ThemedText>
                        <ChipGroup<string>
                          value={others.some((a) => a.id === interest.payTo) ? interest.payTo : ''}
                          onChange={(v) => setI('payTo', v)}
                          options={[{ value: '', label: fi.thisAccount }, ...others.map((a) => ({ value: a.id, label: a.name }))]}
                        />
                      </View>
                    );
                  })()}
                </>
              )}
            </View>
          )}
        </View>
      )}
      <FormField
        label={`${f.description} (${f.optional})`}
        value={s.description}
        onChangeText={(v) => set('description', v)}
      />

      <ToggleRow label={f.includeInTotal} value={s.includeInTotal} onChange={(v) => set('includeInTotal', v)} />
      <ToggleRow label={f.isMain} hint={f.isMainHint} value={s.isMain} onChange={(v) => set('isMain', v)} />
      {!isNew && (
        <ToggleRow label={f.archived} hint={f.archivedHint} value={s.archived} onChange={(v) => set('archived', v)} />
      )}

      <ThemedText variant="caption" style={section}>{f.look}</ThemedText>
      <IconColorPicker
        icons={ACCOUNT_ICONS}
        icon={s.icon}
        color={s.color}
        onIcon={(i) => set('icon', i)}
        onColor={(c) => set('color', c)}
      />

      <View style={{ gap: theme.spacing.md, marginTop: theme.spacing.xl, marginBottom: theme.spacing.xxl }}>
        <Button title={t.common.save} onPress={save} disabled={saving} />
        {!isNew && <Button title={f.delete} kind="danger" onPress={remove} />}
      </View>
    </Screen>
  );
}
