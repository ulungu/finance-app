import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, Keypad, PickerSheet, SegmentedControl, ThemedText, type IconName, type PickerItem } from '@/components';
import { evaluate, exprFromAmount, hasOperator, pressKey, type CalcKey } from '@/domain/calculator';
import { CURRENCY_INFO } from '@/domain/currency';
import { formatMoney, parseAmount, toMajor, toMinor, type Minor } from '@/domain/money';
import { addDays, humanDate, toIsoDate } from '@/domain/period';
import { crossRate } from '@/domain/rates';
import { buildTransaction, creditedAmount, isCrossCurrency, type DraftError } from '@/domain/transactionDraft';
import { isAdjustmentType, isDebtType, type EntryType } from '@/domain/types';
import { useDbQuery, useRates } from '@/hooks';
import { fmt, t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { categoriesRepository } from '@/repositories/categories';
import { transactionsRepository } from '@/repositories/transactions';
import { useTheme } from '@/theme';

const tt = t.transaction;

const ERROR_TEXT: Record<DraftError, string> = {
  amount: tt.amountRequired,
  account: tt.accountRequired,
  category: tt.categoryRequired,
  sameAccount: tt.sameAccount,
  rate: tt.rateRequired,
};

export interface TransactionEditorProps {
  /** Existing operation id to edit, or undefined for a new one. */
  id?: string;
  initialType?: EntryType;
  initialCategoryId?: string;
  initialAccountId?: string;
}

type Picker = 'account' | 'toAccount' | 'category' | null;

export function TransactionEditor({ id, initialType = 'expense', initialCategoryId, initialAccountId }: TransactionEditorProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const rates = useRates();

  // "chosen*" hold what the user picked (or null). Effective values below fall back to sensible defaults,
  // derived during render instead of being written back from effects.
  const [type, setType] = useState<EntryType>(initialType);
  const [chosenAccountId, setAccountId] = useState<string | null>(initialAccountId ?? null);
  const [chosenToAccountId, setToAccountId] = useState<string | null>(null);
  const [chosenCategoryId, setCategoryId] = useState<string | null>(initialCategoryId ?? null);
  const [chosenSubcategoryId, setSubcategoryId] = useState<string | null>(null);
  const [expr, setExpr] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(() => toIsoDate(new Date()));
  /** Rate typed by hand; null means "use the official rate". */
  const [typedRate, setRateText] = useState<string | null>(null);
  /** Credited amount typed by hand, valid only for the amount it was typed for. */
  const [credited, setCredited] = useState<{ value: Minor; forAmount: Minor } | null>(null);
  const [picker, setPicker] = useState<Picker>(null);
  const [error, setError] = useState<DraftError | null>(null);
  const [saving, setSaving] = useState(false);
  const [notFound, setNotFound] = useState(false);

  const { data: accounts } = useDbQuery(() => accountsRepository.listWithBalances());
  const categoryKind = type === 'income' ? 'income' : 'expense';
  // Archived categories are loaded too, so editing an old operation keeps its category; the picker hides them.
  const { data: categoriesResult } = useDbQuery(
    async () => ({ kind: categoryKind, list: await categoriesRepository.listTopLevel(categoryKind, { includeArchived: true }) }),
    [categoryKind],
  );
  // Ignore a stale list of the other kind while the new one is loading.
  const categories = categoriesResult?.kind === categoryKind ? categoriesResult.list : undefined;

  // Load an existing operation.
  useEffect(() => {
    if (!id) return;
    void transactionsRepository.get(id).then((tx) => {
      // Debt operations are edited on the debt screen.
      if (!tx || tx.deleted || isDebtType(tx.type) || isAdjustmentType(tx.type)) return setNotFound(true);
      setType(tx.type);
      setAccountId(tx.accountId);
      setToAccountId(tx.toAccountId);
      setCategoryId(tx.categoryId);
      setSubcategoryId(tx.subcategoryId);
      setExpr(exprFromAmount(toMajor(tx.amount)));
      setNote(tx.note ?? '');
      setDate(tx.date);
      if (tx.rate != null) setRateText(String(tx.rate).replace('.', ','));
      if (tx.toAmount != null) setCredited({ value: tx.toAmount, forAmount: tx.amount });
    });
  }, [id]);

  // Effective selections.
  const usable = (accounts ?? []).filter((a) => !a.archived);
  const accountId = chosenAccountId ?? (usable.find((a) => a.isMain) ?? usable[0])?.id ?? null;
  const toAccountId =
    type !== 'transfer' ? null : (chosenToAccountId ?? usable.find((a) => a.id !== accountId)?.id ?? null);
  const categoryId =
    type === 'transfer' || !categories
      ? null
      : categories.some((c) => c.id === chosenCategoryId)
        ? chosenCategoryId
        : (categories.find((c) => !c.archived)?.id ?? null);

  const { data: subcategories } = useDbQuery(
    () => (categoryId ? categoriesRepository.listSubcategories(categoryId) : Promise.resolve([])),
    [categoryId],
  );
  const subcategoryId = subcategories?.some((x) => x.id === chosenSubcategoryId) ? chosenSubcategoryId : null;

  const activeAccounts = useMemo(
    () => (accounts ?? []).filter((a) => !a.archived || a.id === accountId || a.id === toAccountId),
    [accounts, accountId, toAccountId],
  );
  const account = activeAccounts.find((a) => a.id === accountId) ?? null;
  const toAccount = activeAccounts.find((a) => a.id === toAccountId) ?? null;
  const category = categories?.find((c) => c.id === categoryId) ?? null;

  const amountMajor = evaluate(expr) ?? 0;
  const amountMinor = toMinor(amountMajor);
  const draftBase = {
    type,
    accountCurrency: account?.currency ?? null,
    toAccountCurrency: toAccount?.currency ?? null,
  };
  const cross = isCrossCurrency(draftBase);

  // Default rate for cross-currency transfers (official rate via PRB), unless typed by hand.
  const defaultRate = cross && account && toAccount ? crossRate(rates, account.currency, toAccount.currency) : null;
  const rateText = typedRate ?? (defaultRate != null ? String(Math.round(defaultRate * 10000) / 10000).replace('.', ',') : '');

  const rate = rateText ? Number(rateText.replace(',', '.')) || null : null;
  const draft = {
    ...draftBase,
    date,
    accountId,
    categoryId: type === 'transfer' ? null : categoryId,
    subcategoryId: type === 'transfer' ? null : subcategoryId,
    toAccountId: type === 'transfer' ? toAccountId : null,
    amountMajor,
    note,
    rate,
    creditedOverride: credited && credited.forAmount === amountMinor ? credited.value : null,
  };
  const creditedValue = cross ? creditedAmount(draft) : null;

  function changeType(next: EntryType) {
    setType(next);
    setError(null);
    if (next === 'transfer') setSubcategoryId(null);
  }

  function onKey(k: CalcKey) {
    setExpr((e) => pressKey(e, k));
    setError(null);
  }

  async function save() {
    const { record, error: err } = buildTransaction(draft);
    if (!record) return setError(err ?? 'amount');
    setSaving(true);
    try {
      if (id) await transactionsRepository.update(id, record);
      else await transactionsRepository.create(record);
      router.back();
    } finally {
      setSaving(false);
    }
  }

  function remove() {
    if (!id) return;
    Alert.alert(tt.deleteConfirm, undefined, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.common.delete,
        style: 'destructive',
        onPress: async () => {
          await transactionsRepository.remove(id);
          router.back();
        },
      },
    ]);
  }

  if (notFound) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <EmptyState icon="file-question-outline" title={tt.notFound} />
      </View>
    );
  }

  if (!id && accounts && usable.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <EmptyState
          icon="wallet-plus-outline"
          title={tt.noAccountsTitle}
          text={tt.noAccounts}
          action={t.accounts.add}
          onAction={() => router.replace({ pathname: '/account/[id]', params: { id: 'new' } })}
        />
      </View>
    );
  }

  const accent = { expense: theme.colors.expense, income: theme.colors.income, transfer: theme.colors.primary }[type];
  const muted = '#A9A7B8';

  const accountItems = (excludeId?: string | null): PickerItem[] =>
    (accounts ?? [])
      .filter((a) => !a.archived && a.id !== excludeId)
      .map((a) => ({ id: a.id, title: a.name, icon: a.icon, color: a.color, right: formatMoney(a.balance, a.currency) }));
  const categoryItems: PickerItem[] = (categories ?? []).filter((c) => !c.archived).map((c) => ({ id: c.id, title: c.name, icon: c.icon, color: c.color }));

  const accountHalf = { label: type === 'income' ? tt.toAccount : tt.fromAccount, item: account, picker: 'account' as const };
  const otherHalf =
    type === 'transfer'
      ? { label: tt.toAccount, item: toAccount, picker: 'toAccount' as const }
      : { label: type === 'income' ? tt.fromCategory : tt.toCategory, item: category, picker: 'category' as const };
  const halves = type === 'income' ? [otherHalf, accountHalf] : [accountHalf, otherHalf];

  const symbol = account ? CURRENCY_INFO[account.currency].symbol : '';

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      {/* Opened as a bottom sheet over the current screen, so the title row lives here. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.lg }}>
        <ThemedText variant="title" style={{ flex: 1 }}>
          {id ? tt.edit : tt.new}
        </ThemedText>
        {id && (
          <Pressable onPress={remove} hitSlop={8} style={{ paddingHorizontal: theme.spacing.sm }}>
            <MaterialCommunityIcons name="trash-can-outline" size={22} color={theme.colors.expense} />
          </Pressable>
        )}
      </View>

      <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }} keyboardShouldPersistTaps="handled">
        <SegmentedControl<EntryType>
          value={type}
          onChange={changeType}
          segments={[
            { value: 'expense', label: tt.types.expense },
            { value: 'income', label: tt.types.income },
            { value: 'transfer', label: tt.types.transfer },
          ]}
        />

        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          {halves.map((h) => (
            <Pressable
              key={h.picker}
              onPress={() => setPicker(h.picker)}
              style={{
                flex: 1,
                backgroundColor: h.item?.color ?? muted,
                borderRadius: theme.radius.md,
                padding: theme.spacing.md,
                gap: theme.spacing.xs,
              }}
            >
              <ThemedText style={{ color: '#FFFFFFCC', fontSize: theme.fontSize.xs }}>{h.label}</ThemedText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
                {h.item && <MaterialCommunityIcons name={h.item.icon as IconName} size={18} color="#FFFFFF" />}
                <ThemedText numberOfLines={1} style={{ color: '#FFFFFF', fontWeight: theme.fontWeight.medium, flexShrink: 1 }}>
                  {h.item?.name ?? tt.choose}
                </ThemedText>
              </View>
            </Pressable>
          ))}
        </View>

        {type !== 'transfer' && subcategories && subcategories.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
            {subcategories.map((s) => {
              const on = s.id === subcategoryId;
              return (
                <Pressable
                  key={s.id}
                  onPress={() => setSubcategoryId(on ? null : s.id)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: theme.spacing.xs,
                    paddingHorizontal: theme.spacing.md,
                    paddingVertical: theme.spacing.xs,
                    borderRadius: theme.radius.pill,
                    borderWidth: 1,
                    borderColor: on ? s.color : theme.colors.border,
                    backgroundColor: on ? `${s.color}22` : theme.colors.surface,
                  }}
                >
                  <MaterialCommunityIcons name={s.icon as IconName} size={16} color={s.color} />
                  <ThemedText style={{ fontSize: theme.fontSize.sm }}>{s.name}</ThemedText>
                </Pressable>
              );
            })}
          </View>
        )}

        <View style={{ alignItems: 'center', paddingVertical: theme.spacing.sm }}>
          <ThemedText variant="caption" style={{ color: accent }}>{tt.types[type]}</ThemedText>
          <ThemedText style={{ fontSize: theme.fontSize.xxl + 6, fontWeight: theme.fontWeight.bold, color: accent }}>
            {formatMoney(amountMinor, account?.currency)}
          </ThemedText>
          <ThemedText variant="caption">{hasOperator(expr) ? expr : ' '}</ThemedText>
        </View>

        {cross && account && toAccount && (
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <View style={{ flex: 1, gap: theme.spacing.xs }}>
              <ThemedText variant="caption">{fmt(tt.rate, { from: account.currency, to: toAccount.currency })}</ThemedText>
              <TextInput
                value={rateText}
                onChangeText={(v) => {
                  setRateText(v);
                  setCredited(null);
                }}
                keyboardType="decimal-pad"
                style={{
            fontFamily: 'Manrope_400Regular',
                  backgroundColor: theme.colors.surface,
                  borderRadius: theme.radius.md,
                  padding: theme.spacing.md,
                  color: theme.colors.text,
                }}
              />
            </View>
            <View style={{ flex: 1, gap: theme.spacing.xs }}>
              <ThemedText variant="caption">{fmt(tt.credited, { symbol: CURRENCY_INFO[toAccount.currency].symbol })}</ThemedText>
              <TextInput
                value={creditedValue != null ? exprFromAmount(toMajor(creditedValue)) : ''}
                onChangeText={(v) => {
                  const m = parseAmount(v);
                  setCredited(m == null ? null : { value: m, forAmount: amountMinor });
                  if (m != null && amountMinor > 0) setRateText(String(Math.round((m / amountMinor) * 10000) / 10000).replace('.', ','));
                }}
                keyboardType="decimal-pad"
                style={{
            fontFamily: 'Manrope_400Regular',
                  backgroundColor: theme.colors.surface,
                  borderRadius: theme.radius.md,
                  padding: theme.spacing.md,
                  color: theme.colors.text,
                }}
              />
            </View>
          </View>
        )}

        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder={tt.note}
          placeholderTextColor={theme.colors.textMuted}
          style={{
            fontFamily: 'Manrope_400Regular',
            backgroundColor: theme.colors.surface,
            borderRadius: theme.radius.md,
            padding: theme.spacing.md,
            color: theme.colors.text,
            fontSize: theme.fontSize.md,
          }}
        />

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.lg }}>
          <Pressable onPress={() => setDate((d) => addDays(d, -1))} hitSlop={8}>
            <MaterialCommunityIcons name="chevron-left" size={26} color={theme.colors.text} />
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
            <MaterialCommunityIcons name="calendar-blank-outline" size={18} color={theme.colors.textMuted} />
            <ThemedText>{humanDate(date)}</ThemedText>
          </View>
          <Pressable onPress={() => setDate((d) => addDays(d, 1))} hitSlop={8}>
            <MaterialCommunityIcons name="chevron-right" size={26} color={theme.colors.text} />
          </Pressable>
        </View>

        {error && (
          <ThemedText style={{ color: theme.colors.expense, textAlign: 'center' }}>
            {error === 'account' && type === 'transfer' && (accounts?.filter((a) => !a.archived).length ?? 0) < 2
              ? tt.needTwoAccounts
              : ERROR_TEXT[error]}
          </ThemedText>
        )}
      </ScrollView>

      <View style={{ padding: theme.spacing.md, paddingBottom: insets.bottom + theme.spacing.md }}>
        <ThemedText variant="caption" style={{ textAlign: 'right', marginBottom: theme.spacing.xs }}>
          {symbol}
        </ThemedText>
        <Keypad onKey={onKey} onSubmit={save} accent={accent} submitDisabled={saving} />
      </View>

      <PickerSheet
        visible={picker === 'account'}
        title={tt.chooseAccount}
        items={accountItems()}
        onClose={() => setPicker(null)}
        onPick={(pid) => {
          setAccountId(pid);
          if (pid === toAccountId) setToAccountId(null);
          setRateText(null);
          setCredited(null);
          setPicker(null);
        }}
      />
      <PickerSheet
        visible={picker === 'toAccount'}
        title={tt.chooseAccount}
        items={accountItems(accountId)}
        onClose={() => setPicker(null)}
        onPick={(pid) => {
          setToAccountId(pid);
          setRateText(null);
          setCredited(null);
          setPicker(null);
        }}
      />
      <PickerSheet
        visible={picker === 'category'}
        title={tt.chooseCategory}
        items={categoryItems}
        onClose={() => setPicker(null)}
        onPick={(pid) => {
          setCategoryId(pid);
          setSubcategoryId(null);
          setPicker(null);
        }}
      />
    </View>
  );
}
