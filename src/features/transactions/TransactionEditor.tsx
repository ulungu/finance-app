import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, type GestureResponderEvent, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { anchorOf, Button, SegmentedControl, DatePickerSheet, EmptyState, Keypad, PickerSheet, lineIcon, SheetGrabber, ThemedText, type Anchor, type PickerItem } from '@/components';
import { evaluate, exprFromAmount, hasOperator, pressKey, type CalcKey } from '@/domain/calculator';
import { CURRENCY_INFO, type CurrencyCode } from '@/domain/currency';
import { formatMoney, formatNumber, formatTyped, parseAmount, toMajor, toMinor, type Minor } from '@/domain/money';
import { humanDate, toIsoDate } from '@/domain/period';
import { crossRate } from '@/domain/rates';
import { buildTransaction, creditedAmount, isCrossCurrency, type DraftError } from '@/domain/transactionDraft';
import { isAdjustmentType, isDebtType, type EntryType } from '@/domain/types';
import { useDbQuery, useRates } from '@/hooks';
import { useCalculatorKeyboard } from '@/hooks/useCalculatorKeyboard';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { fmt, t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { categoriesRepository } from '@/repositories/categories';
import { transactionsRepository } from '@/repositories/transactions';
import { useMoneyMask } from '@/state/LockProvider';
import { showToast } from '@/state/toast';
import { useTheme, withAlpha } from '@/theme';

const tt = t.transaction;

export const ERROR_TEXT: Record<DraftError, string> = {
  amount: tt.amountRequired,
  account: tt.accountRequired,
  category: tt.categoryRequired,
  sameAccount: tt.sameAccount,
  rate: tt.rateRequired,
};

interface FixedItem {
  id: string;
  name: string;
  icon: string;
  color: string;
}

/**
 * An operation that is not in the database, with everything but the amount and the note already decided
 * (import from 1Money): the account, category, type and date are shown with a lock and cannot be changed.
 */
export interface FixedOperation {
  type: EntryType;
  date: string;
  /** Entered before, when the person comes back to change it. */
  amount: Minor | null;
  note: string | null;
  account: FixedItem & { currency: CurrencyCode };
  toAccount: (FixedItem & { currency: CurrencyCode }) | null;
  category: FixedItem | null;
  /** Shown in the category grid of the web window. */
  categories: FixedItem[];
  onSave: (v: { amount: Minor; toAmount: Minor | null; note: string | null }) => void;
  /** «Не переносить». */
  onSkip: () => void;
}

export interface TransactionEditorProps {
  fixed?: FixedOperation;
  /** Existing operation id to edit, or undefined for a new one. */
  id?: string;
  initialType?: EntryType;
  initialCategoryId?: string;
  initialAccountId?: string;
  /** Desktop: the form sits on the page instead of a sheet; after saving it calls onSaved instead of closing. */
  inline?: boolean;
  onSaved?: () => void;
  /** Web: Esc closes the form (the window, or goes back from the page). */
  onClose?: () => void;
  /** «Повторить»: start a new operation filled from this one, dated today. */
  copyFromId?: string;
  /** Wide web window: the redesigned layout (type tabs, typed amount, category grid, no keypad). */
  webModal?: boolean;
}

const TYPE_TABS = ['expense', 'income', 'transfer'] as const;

type Picker = 'account' | 'toAccount' | 'category' | 'date' | null;

export function TransactionEditor({ id, initialType = 'expense', initialCategoryId, initialAccountId, inline = false, onSaved, onClose, copyFromId, webModal = false, fixed }: TransactionEditorProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const rates = useRates();
  // A closed lock hides account balances here too (the account pickers show them).
  const { mask } = useMoneyMask();

  // Web window: the modal focuses its first focusable element when it opens (the backdrop or a type tab),
  // and that element took Enter for itself: the window closed without saving. The amount box takes the
  // focus first instead, so typed digits go to the amount and Enter saves, as the hint under the form says.
  // After a click on a tab, a category or a picker the focus goes back there too, for the same reason.
  const amountBoxRef = useRef<unknown>(null);
  const focusAmount = () => {
    if (webModal && Platform.OS === 'web') (amountBoxRef.current as HTMLElement | null)?.focus?.();
  };
  useEffect(focusAmount, [webModal]); // eslint-disable-line react-hooks/exhaustive-deps
  const closePicker = () => {
    setPicker(null);
    // The closing dropdown hands the focus back to its field first; take it after that.
    if (webModal) setTimeout(focusAmount, 0);
  };

  // "chosen*" hold what the user picked (or null). Effective values below fall back to sensible defaults,
  // derived during render instead of being written back from effects.
  const [type, setType] = useState<EntryType>(fixed?.type ?? initialType);
  const [chosenAccountId, setAccountId] = useState<string | null>(initialAccountId ?? null);
  const [chosenToAccountId, setToAccountId] = useState<string | null>(null);
  const [chosenCategoryId, setCategoryId] = useState<string | null>(initialCategoryId ?? null);
  const [chosenSubcategoryId, setSubcategoryId] = useState<string | null>(null);
  const [expr, setExpr] = useState(() => (fixed?.amount ? exprFromAmount(toMajor(fixed.amount)) : ''));
  const [note, setNote] = useState(fixed?.note ?? '');
  const [date, setDate] = useState(() => fixed?.date ?? toIsoDate(new Date()));
  /** Rate typed by hand; null means "use the official rate". */
  const [typedRate, setRateText] = useState<string | null>(null);
  /** Credited amount typed by hand, valid only for the amount it was typed for. */
  const [credited, setCredited] = useState<{ value: Minor; forAmount: Minor } | null>(null);
  const [picker, setPicker] = useState<Picker>(null);
  const [error, setError] = useState<DraftError | null>(null);
  const [saving, setSaving] = useState(false);
  const [notFound, setNotFound] = useState(false);
  /** Web window: letters typed outside the fields filter the category grid. */
  const [catQuery, setCatQuery] = useState('');
  /** Web: the clicked field, so pickers drop down under it instead of a bottom sheet. */
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const web = Platform.OS === 'web';
  // Phone: the keyboard opens over the form, which stays in place. If the keyboard is tall enough to reach
  // the note, only the note row rises above it.
  const keyboardHeight = useKeyboardHeight();
  const [noteFocused, setNoteFocused] = useState(false);
  const [formHeight, setFormHeight] = useState(0);
  const [noteBottom, setNoteBottom] = useState(0);
  const noteLift =
    noteFocused && keyboardHeight > 0 && formHeight > 0
      ? Math.max(0, keyboardHeight + insets.bottom + 8 - (formHeight - noteBottom))
      : 0;
  const openPicker = (p: Exclude<Picker, null>) => (e?: GestureResponderEvent) => {
    if (fixed) return;
    setAnchor(anchorOf(e));
    setPicker(p);
  };

  const { data: accounts } = useDbQuery(() => accountsRepository.listWithBalances());
  const categoryKind = type === 'income' ? 'income' : 'expense';
  // There is no expense/income switch: the picked category decides the type, so both kinds are loaded.
  // Archived categories are loaded too, so editing an old operation keeps its category; the picker hides them.
  const { data: allCategories } = useDbQuery(async () => [
    ...(await categoriesRepository.listTopLevel('expense', { includeArchived: true })),
    ...(await categoriesRepository.listTopLevel('income', { includeArchived: true })),
  ]);
  const categories = allCategories?.filter((c) => c.kind === categoryKind);

  // Load an existing operation.
  useEffect(() => {
    const loadId = id ?? copyFromId;
    if (!loadId) return;
    void transactionsRepository.get(loadId).then((tx) => {
      // Debt operations are edited on the debt screen.
      if (!tx || tx.deleted || isDebtType(tx.type) || isAdjustmentType(tx.type)) return setNotFound(true);
      setType(tx.type);
      setAccountId(tx.accountId);
      setToAccountId(tx.toAccountId);
      setCategoryId(tx.categoryId);
      setSubcategoryId(tx.subcategoryId);
      // Kopecks as two digits, the way amounts are shown everywhere: 1 310,30.
      setExpr(exprFromAmount(toMajor(tx.amount)).replace(/,(\d)$/, ',$10'));
      setNote(tx.note ?? '');
      if (id) setDate(tx.date);
      if (tx.rate != null) setRateText(String(tx.rate).replace('.', ','));
      if (tx.toAmount != null) setCredited({ value: tx.toAmount, forAmount: tx.amount });
    });
  }, [id, copyFromId]);

  // Effective selections.
  const usable = (accounts ?? []).filter((a) => !a.archived);
  const accountId = chosenAccountId ?? (usable.find((a) => a.isMain) ?? usable[0])?.id ?? null;
  const toAccountId =
    type !== 'transfer' ? null : (chosenToAccountId ?? usable.find((a) => a.id !== accountId)?.id ?? null);
  const q = catQuery.trim().toLowerCase();
  const matching = q ? (categories ?? []).filter((c) => !c.archived && c.name.toLowerCase().includes(q)) : null;
  const pool = matching && matching.length > 0 ? matching : categories;
  const categoryId =
    type === 'transfer' || !pool
      ? null
      : pool.some((c) => c.id === chosenCategoryId)
        ? chosenCategoryId
        : (pool.find((c) => !c.archived)?.id ?? null);

  const { data: subcategories } = useDbQuery(
    () => (categoryId ? categoriesRepository.listSubcategories(categoryId) : Promise.resolve([])),
    [categoryId],
  );
  const subcategoryId = subcategories?.some((x) => x.id === chosenSubcategoryId) ? chosenSubcategoryId : null;

  const activeAccounts = useMemo(
    () => (accounts ?? []).filter((a) => !a.archived || a.id === accountId || a.id === toAccountId),
    [accounts, accountId, toAccountId],
  );
  const account = fixed ? { ...fixed.account, balance: null } : (activeAccounts.find((a) => a.id === accountId) ?? null);
  const toAccount = fixed ? fixed.toAccount && { ...fixed.toAccount, balance: null } : (activeAccounts.find((a) => a.id === toAccountId) ?? null);
  const category = fixed ? fixed.category : (categories?.find((c) => c.id === categoryId) ?? null);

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
    accountId: fixed ? fixed.account.id : accountId,
    categoryId: type === 'transfer' ? null : fixed ? (fixed.category?.id ?? null) : categoryId,
    subcategoryId: type === 'transfer' || fixed ? null : subcategoryId,
    toAccountId: type === 'transfer' ? (fixed ? (fixed.toAccount?.id ?? null) : toAccountId) : null,
    amountMajor,
    note,
    rate,
    creditedOverride: credited && credited.forAmount === amountMinor ? credited.value : null,
  };
  const creditedValue = cross ? creditedAmount(draft) : null;

  function onKey(k: CalcKey) {
    setExpr((e) => pressKey(e, k));
    setError(null);
  }

  async function save() {
    const { record, error: err } = buildTransaction(draft);
    if (!record) return setError(err ?? 'amount');
    if (fixed) return fixed.onSave({ amount: record.amount, toAmount: record.toAmount, note: record.note });
    setSaving(true);
    try {
      if (id) await transactionsRepository.update(id, record);
      else await transactionsRepository.create(record);
      if (onSaved) onSaved();
      else router.back();
    } finally {
      setSaving(false);
    }
  }

  function remove() {
    if (!id) return;
    const removeId = id;
    const close = () => (onSaved ? onSaved() : router.back());
    // Web: no question, the toast lets the operation come back for 8 seconds.
    if (Platform.OS === 'web') {
      void transactionsRepository.remove(removeId).then(() => {
        close();
        showToast(tt.deleted, { label: tt.restore, run: () => transactionsRepository.restore(removeId) }, 8000);
      });
      return;
    }
    Alert.alert(tt.deleteConfirm, undefined, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.common.delete,
        style: 'destructive',
        onPress: async () => {
          await transactionsRepository.remove(removeId);
          close();
        },
      },
    ]);
  }

  if (notFound) {
    return (
      <View style={{ minHeight: 320, backgroundColor: theme.colors.background }}>
        <EmptyState icon="file-question-outline" title={tt.notFound} />
      </View>
    );
  }

  if (!fixed && !id && accounts && usable.length === 0) {
    return (
      <View style={{ minHeight: 320, backgroundColor: theme.colors.background }}>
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

  const soft = { expense: theme.colors.expenseSoft, income: theme.colors.incomeSoft, transfer: theme.colors.primarySoft }[type];
  const ink = { expense: theme.colors.expenseInk, income: theme.colors.incomeInk, transfer: theme.colors.primaryInk }[type];
  
  const accountItems = (excludeId?: string | null): PickerItem[] =>
    (accounts ?? [])
      .filter((a) => !a.archived && a.id !== excludeId)
      .map((a) => ({ id: a.id, title: a.name, icon: a.icon, color: a.color, right: mask(formatMoney(a.balance, a.currency)) }));
  // No expense/income switch: expense categories first, then income ones marked as such;
  // picking an income category makes the operation an income.
  const categoryItems: PickerItem[] = (allCategories ?? [])
    .filter((c) => !c.archived)
    .map((c) => ({ id: c.id, title: c.name, icon: c.icon, color: c.color, right: c.kind === 'income' ? tt.types.income : undefined }));

  const halves: { label: string; item: { name: string; icon: string; color: string } | null; picker: Exclude<Picker, null> }[] = [
    { label: type === 'income' ? tt.toAccount : tt.fromAccount, item: account, picker: 'account' },
    type === 'transfer'
      ? { label: tt.toAccount, item: toAccount, picker: 'toAccount' }
      : { label: tt.category, item: category, picker: 'category' },
  ];

  const inputStyle = {
    fontFamily: 'Onest_400Regular',
    backgroundColor: theme.colors.muted,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 42,
    color: theme.colors.text,
    fontSize: 15,
  } as const;

  const dateLabel = (() => {
    const [y, m, d] = date.split('-').map(Number) as [number, number, number];
    const short = new Date(y, m - 1, d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
    if (fixed && y !== new Date().getFullYear()) return `${short} ${y}`;
    const h = humanDate(date);
    return h === 'Сегодня' || h === 'Вчера' ? `${h}, ${short}` : short;
  })();

  const pickers = (
    <>
      <PickerSheet
        visible={picker === 'account'}
        title={tt.chooseAccount}
        anchor={anchor}
        selectedId={accountId}
        items={accountItems()}
        onClose={closePicker}
        onPick={(pid) => {
          setAccountId(pid);
          if (pid === toAccountId) setToAccountId(null);
          setRateText(null);
          setCredited(null);
          closePicker();
        }}
      />
      <PickerSheet
        visible={picker === 'toAccount'}
        title={tt.chooseAccount}
        anchor={anchor}
        selectedId={toAccountId}
        items={accountItems(accountId)}
        onClose={closePicker}
        onPick={(pid) => {
          setToAccountId(pid);
          setRateText(null);
          setCredited(null);
          closePicker();
        }}
      />
      <PickerSheet
        visible={picker === 'category'}
        title={tt.chooseCategory}
        anchor={anchor}
        selectedId={categoryId}
        search
        items={categoryItems}
        onClose={closePicker}
        onPick={(pid) => {
          const kind = allCategories?.find((c) => c.id === pid)?.kind;
          if (kind && type !== 'transfer') setType(kind === 'income' ? 'income' : 'expense');
          setCategoryId(pid);
          setSubcategoryId(null);
          setError(null);
          closePicker();
        }}
      />
      <DatePickerSheet
        visible={picker === 'date'}
        value={date}
        anchor={anchor}
        title={tt.chooseDate}
        onClose={closePicker}
        onPick={(d) => {
          setDate(d);
          closePicker();
        }}
      />
    </>
  );

  const lock = <MaterialCommunityIcons name="lock-outline" size={15} color={theme.colors.textMuted} accessibilityLabel={tt.locked} />;
  const closed = { backgroundColor: theme.colors.surface2 } as const;

  if (webModal) {
    const tabColor = { expense: theme.colors.expense, income: theme.colors.income, transfer: theme.colors.transfer }[type];
    const symbol = account ? CURRENCY_INFO[account.currency].symbol : '';
    const visibleCats = fixed ? fixed.categories : (matching && matching.length > 0 ? matching : (categories ?? []).filter((c) => !c.archived));
    const field = {
      height: 42,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.background,
      paddingHorizontal: 12,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      gap: 8,
    };
    const lab = { fontSize: 13, color: theme.colors.textMuted, marginBottom: 6 } as const;
    const accountField = (label: string, acc: typeof account, p: 'account' | 'toAccount', showBalance: boolean) => (
      <View style={{ flex: 1, minWidth: 0 }}>
        <ThemedText style={lab}>{label}</ThemedText>
        <Pressable onPress={openPicker(p)} accessibilityRole="button" accessibilityLabel={`${label}: ${acc?.name ?? tt.choose}`} disabled={Boolean(fixed)} style={({ hovered }) => [field, hovered && !fixed && { borderColor: theme.colors.primary }, fixed && closed]}>
          <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>{acc?.name ?? tt.choose}</ThemedText>
          {fixed ? lock : showBalance && acc && acc.balance != null ? <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted, fontVariant: ['tabular-nums'] }}>{mask(formatMoney(acc.balance))}</ThemedText> : null}
        </Pressable>
      </View>
    );
    const dateField = (
      <View style={{ flex: 1, minWidth: 0 }}>
        <ThemedText style={lab}>Дата</ThemedText>
        <Pressable onPress={openPicker('date')} accessibilityRole="button" accessibilityLabel={`Дата: ${dateLabel}`} disabled={Boolean(fixed)} style={({ hovered }) => [field, hovered && !fixed && { borderColor: theme.colors.primary }, fixed && closed]}>
          <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>{dateLabel}</ThemedText>
          {fixed ? lock : <MaterialCommunityIcons name="chevron-down" size={18} color={theme.colors.textMuted} />}
        </Pressable>
      </View>
    );
    const rateShown = rate && account && toAccount ? (rate < 1 ? `1 ${toAccount.currency} = ${formatNumber(1 / rate, 2)} ${account.currency}` : `1 ${account.currency} = ${formatNumber(rate, 4)} ${toAccount.currency}`) : null;

    return (
      <View style={{ gap: 16 }}>
        <WebKeys
          disabled={picker !== null}
          onKey={onKey}
          onEnter={() => {
            if (!saving) void save();
          }}
          onEscape={() => (catQuery ? setCatQuery('') : onClose?.())}
          onLetter={type === 'transfer' || fixed ? undefined : (ch) => setCatQuery((v) => (v + ch).trimStart())}
          onBackspace={() => {
            if (!catQuery) return false;
            setCatQuery((v) => v.slice(0, -1));
            return true;
          }}
        />
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: theme.colors.surface2, borderRadius: 12, padding: 3 }}>
          {TYPE_TABS.map((v) => {
            const on = v === type;
            return (
              <Pressable
                key={v}
                disabled={Boolean(fixed)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on, disabled: Boolean(fixed) }}
                onPress={() => {
                  setType(v);
                  setError(null);
                  setCatQuery('');
                  // A focused tab would take Enter for itself instead of saving the operation.
                  focusAmount();
                }}
                style={{ paddingVertical: 8, paddingHorizontal: 18, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: on ? (fixed ? theme.colors.grabber : tabColor) : 'transparent' }}
              >
                <ThemedText style={{ fontSize: 14, fontWeight: on ? '600' : '400', color: on ? (fixed ? theme.colors.text : '#FFFFFF') : theme.colors.textMuted }}>{tt.types[v]}</ThemedText>
                {fixed && on ? lock : null}
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: 6 }}>
          <View
            ref={amountBoxRef as never}
            tabIndex={-1}
            style={[{ backgroundColor: soft, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 20 }, { outlineStyle: 'none' } as object]}
          >
            <ThemedText style={{ fontSize: 13, color: ink }}>{type === 'transfer' && cross && account ? `Списать, ${account.currency}` : 'Сумма'}</ThemedText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
              <ThemedText numberOfLines={1} style={{ flexShrink: 1, fontSize: 44, lineHeight: 52, fontWeight: '600', letterSpacing: -1, color: ink, fontVariant: ['tabular-nums'] }}>
                {expr ? (hasOperator(expr) ? expr.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1 ') : formatTyped(expr)) : '0'}
              </ThemedText>
              <Caret color={ink} />
              <View style={{ flex: 1 }} />
              <ThemedText style={{ fontSize: 18, color: ink, fontVariant: ['tabular-nums'] }}>
                {hasOperator(expr) ? `= ${formatNumber(amountMajor)} ${symbol}` : symbol}
              </ThemedText>
            </View>
          </View>
          <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>Печатайте с клавиатуры, можно считать: + − × ÷ %. Запятая для копеек.</ThemedText>
        </View>

        {type === 'transfer' ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              {accountField('Откуда', account, 'account', true)}
              <View style={{ height: 42, width: 24, alignItems: 'center', justifyContent: 'center' }}>
                <MaterialCommunityIcons name="arrow-right" size={18} color={theme.colors.textMuted} />
              </View>
              {accountField('Куда', toAccount, 'toAccount', true)}
            </View>
            {cross && account && toAccount && (
              <>
                <View>
                  <ThemedText style={lab}>{`Зачислить, ${toAccount.currency}`}</ThemedText>
                  <TextInput
                    value={creditedValue != null ? exprFromAmount(toMajor(creditedValue)) : ''}
                    onChangeText={(v) => {
                      const m = parseAmount(v);
                      setCredited(m == null ? null : { value: m, forAmount: amountMinor });
                      if (m != null && amountMinor > 0) setRateText(String(Math.round((m / amountMinor) * 10000) / 10000).replace('.', ','));
                    }}
                    accessibilityLabel={`Зачислить, ${toAccount.currency}`}
                    keyboardType="decimal-pad"
                    style={[inputStyle, { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, fontVariant: ['tabular-nums'] }]}
                  />
                </View>
                <ThemedText style={{ fontSize: 13, padding: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: theme.colors.surface2 }}>
                  {rateShown ? `Курс ${rateShown} ${typedRate != null ? '(свой)' : 'по ПРБ на сегодня'}. Измените любую сумму, курс пересчитается.` : 'Курса для этих валют нет: введите сумму зачисления.'}
                </ThemedText>
              </>
            )}
            <View style={{ flexDirection: 'row', gap: 12 }}>{dateField}<View style={{ flex: 1 }} /></View>
          </>
        ) : (
          <>
            <View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{tt.category}</ThemedText>
                <ThemedText style={{ fontSize: 12, color: catQuery ? theme.colors.text : theme.colors.textMuted }}>
                  {fixed ? '' : catQuery ? (matching && matching.length ? `«${catQuery}»` : `«${catQuery}»: нет такой`) : 'или начните печатать название'}
                </ThemedText>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {visibleCats.map((c) => {
                  const on = c.id === (fixed ? fixed.category?.id : categoryId);
                  return (
                    <Pressable
                      key={c.id}
                      disabled={Boolean(fixed)}
                      onPress={() => {
                        setCategoryId(c.id);
                        setSubcategoryId(null);
                        setCatQuery('');
                        setError(null);
                        focusAmount();
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      style={({ hovered }) => ({
                        width: '23.6%',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        height: 40,
                        paddingHorizontal: 10,
                        borderRadius: 12,
                        borderWidth: on ? 2 : 1,
                        borderColor: on ? (fixed ? theme.colors.textMuted : theme.colors.primary) : hovered && !fixed ? theme.colors.grabber : theme.colors.border,
                        backgroundColor: fixed ? theme.colors.surface2 : on ? theme.colors.primarySoft : theme.colors.surface,
                      })}
                    >
                      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: theme.cat(c.color) }} />
                      <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: on ? '600' : '400' }}>{c.name}</ThemedText>
                      {fixed && on ? lock : null}
                    </Pressable>
                  );
                })}
              </View>
              {!fixed && subcategories && subcategories.length > 0 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {subcategories.map((sc) => {
                    const on = sc.id === subcategoryId;
                    return (
                      <Pressable
                        key={sc.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => setSubcategoryId(on ? null : sc.id)}
                        style={{ height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center', borderWidth: 1, borderColor: on ? theme.colors.primary : theme.colors.border, backgroundColor: on ? theme.colors.primarySoft : 'transparent' }}
                      >
                        <ThemedText style={{ fontSize: 13, fontWeight: on ? '600' : '400' }}>{sc.name}</ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              {accountField('Счёт', account, 'account', true)}
              {dateField}
            </View>
          </>
        )}

        <View>
          <ThemedText style={lab}>Заметка</ThemedText>
          <TextInput
            value={note}
            onChangeText={setNote}
            onSubmitEditing={() => {
              if (!saving) void save();
            }}
            accessibilityLabel={tt.note}
            placeholderTextColor={theme.colors.textMuted}
            style={[inputStyle, { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12 }]}
          />
        </View>

        {error && (
          <ThemedText style={{ color: theme.colors.expense }}>
            {error === 'account' && type === 'transfer' && usable.length < 2 ? tt.needTwoAccounts : ERROR_TEXT[error]}
          </ThemedText>
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 }}>
          {id && (
            <Pressable onPress={remove} accessibilityRole="button" accessibilityLabel={tt.delete} style={({ hovered }) => ({ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? theme.colors.expenseSoft : theme.colors.background })}>
              <MaterialCommunityIcons name="trash-can-outline" size={20} color={theme.colors.expense} />
            </Pressable>
          )}
          <ThemedText style={{ flex: 1, fontSize: 12, color: theme.colors.textMuted }}>Enter сохраняет, Esc закрывает</ThemedText>
          <Pressable onPress={fixed ? fixed.onSkip : onClose} accessibilityRole="button" style={({ hovered }) => ({ height: 44, paddingHorizontal: 18, borderRadius: 12, justifyContent: 'center', backgroundColor: hovered ? theme.colors.surface2 : theme.colors.background })}>
            <ThemedText style={{ fontSize: 15 }}>{fixed ? tt.skipImport : t.common.cancel}</ThemedText>
          </Pressable>
          <Pressable onPress={() => void save()} disabled={saving} accessibilityRole="button" style={({ hovered }) => ({ height: 44, paddingHorizontal: 22, borderRadius: 12, justifyContent: 'center', backgroundColor: theme.colors.primary, opacity: saving ? 0.6 : hovered ? 0.92 : 1 })}>
            <ThemedText style={{ fontSize: 15, fontWeight: '600', color: theme.colors.onPrimary }}>{tt.saveAs[type]}</ThemedText>
          </Pressable>
        </View>
        {pickers}
      </View>
    );
  }

  return (
    // As a sheet it is sized to its content (fitToContents), so nothing here may stretch with flex.
    <View style={{ backgroundColor: inline ? 'transparent' : theme.colors.surface }}>
      {!inline && <SheetGrabber />}
      <View
        onLayout={(e) => setFormHeight(e.nativeEvent.layout.height)}
        style={{ paddingHorizontal: inline ? 0 : 14, paddingTop: inline ? 0 : 4, gap: 8 }}
      >
        {/* Web has no separate «Перевод» entry, so the type is picked here; picking a category still flips expense/income. */}
        {web && !fixed && (
          <View style={{ marginBottom: -12 }}>
            <SegmentedControl<EntryType>
              segments={TYPE_TABS.map((v) => ({ value: v, label: tt.types[v] }))}
              value={type}
              onChange={(v) => {
                setType(v);
                setError(null);
                // A focused tab would take Enter for itself (press again) instead of saving the operation.
                (globalThis.document?.activeElement as HTMLElement | null | undefined)?.blur?.();
              }}
            />
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {halves.map((h) => (
            <Pressable
              key={h.picker}
              onPress={openPicker(h.picker)}
              disabled={Boolean(fixed)}
              accessibilityRole="button"
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingVertical: 6,
                paddingHorizontal: 10,
                minHeight: 52,
                borderRadius: 16,
                backgroundColor: fixed ? theme.colors.surface2 : inline ? theme.colors.surface : theme.colors.muted,
              }}
            >
              <MaterialCommunityIcons
                name={lineIcon(h.item?.icon ?? 'help-circle-outline')}
                size={20}
                color={h.item && !fixed ? theme.cat(h.item.color) : theme.colors.textMuted}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>{h.label}</ThemedText>
                <ThemedText numberOfLines={1} style={{ fontSize: 15, fontWeight: '600' }}>{h.item?.name ?? tt.choose}</ThemedText>
              </View>
              {fixed ? lock : null}
            </Pressable>
          ))}
        </View>

        {!fixed && type !== 'transfer' && subcategories && subcategories.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginRight: inline ? 0 : -14 }} contentContainerStyle={{ gap: 6, paddingRight: 14 }}>
            {subcategories.map((s) => {
              const on = s.id === subcategoryId;
              const c = theme.cat(category?.color ?? s.color);
              return (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setSubcategoryId(on ? null : s.id)}
                  style={{
                    height: 32,
                    paddingHorizontal: 12,
                    borderRadius: 16,
                    justifyContent: 'center',
                    borderWidth: 1.5,
                    borderColor: on ? c : 'transparent',
                    backgroundColor: on ? withAlpha(c, 0.18) : inline ? theme.colors.surface : theme.colors.muted,
                  }}
                >
                  <ThemedText style={{ fontSize: 13, fontWeight: on ? '600' : '400', color: theme.colors.text }}>{s.name}</ThemedText>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            backgroundColor: soft,
            borderRadius: 20,
            paddingVertical: 8,
            paddingHorizontal: 14,
            minHeight: 64,
          }}
        >
          <View style={{ flexShrink: 1 }}>
            <ThemedText style={{ fontSize: 13, color: ink }}>{tt.amountOf[type]}</ThemedText>
            <ThemedText numberOfLines={1} style={{ fontSize: 13, color: ink }}>{hasOperator(expr) ? expr : ' '}</ThemedText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <ThemedText style={{ fontSize: 38, lineHeight: 44, fontWeight: '600', letterSpacing: -1, color: ink }}>
              {hasOperator(expr) ? formatNumber(amountMajor) : formatTyped(expr)}
            </ThemedText>
            {!hasOperator(expr) && <Caret color={ink} />}
            {account && (
              <View style={{ height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: theme.colors.surface, justifyContent: 'center' }}>
                <ThemedText style={{ fontSize: 13, fontWeight: '600' }}>{CURRENCY_INFO[account.currency].symbol}</ThemedText>
              </View>
            )}
          </View>
        </View>

        {cross && account && toAccount && (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <ThemedText variant="caption">{fmt(tt.rate, { from: account.currency, to: toAccount.currency })}</ThemedText>
              <TextInput
                value={rateText}
                onChangeText={(v) => {
                  setRateText(v);
                  setCredited(null);
                }}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <ThemedText variant="caption">{fmt(tt.credited, { symbol: CURRENCY_INFO[toAccount.currency].symbol })}</ThemedText>
              <TextInput
                value={creditedValue != null ? exprFromAmount(toMajor(creditedValue)) : ''}
                onChangeText={(v) => {
                  const m = parseAmount(v);
                  setCredited(m == null ? null : { value: m, forAmount: amountMinor });
                  if (m != null && amountMinor > 0) setRateText(String(Math.round((m / amountMinor) * 10000) / 10000).replace('.', ','));
                }}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
          </View>
        )}

        <View
          onLayout={(e) => setNoteBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
          style={[
            { flexDirection: 'row', gap: 6 },
            noteLift > 0 && { transform: [{ translateY: -noteLift }], zIndex: 1, backgroundColor: theme.colors.surface },
          ]}
        >
          <TextInput
            value={note}
            onChangeText={setNote}
            onFocus={() => setNoteFocused(true)}
            onBlur={() => setNoteFocused(false)}
            placeholder={tt.note}
            accessibilityLabel={tt.note}
            placeholderTextColor={theme.colors.textMuted}
            style={[inputStyle, { flex: 1, minWidth: 0 }, inline && { backgroundColor: theme.colors.surface }]}
          />
          <Pressable
            onPress={openPicker('date')}
            disabled={Boolean(fixed)}
            accessibilityRole="button"
            style={{ height: 42, paddingHorizontal: 14, borderRadius: 14, backgroundColor: fixed ? theme.colors.surface2 : theme.colors.primarySoft, flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <ThemedText style={{ fontSize: 14, fontWeight: '600', color: fixed ? theme.colors.textMuted : theme.colors.primaryInk }}>{dateLabel}</ThemedText>
            {fixed ? lock : null}
          </Pressable>
        </View>

        <Keypad
          onKey={onKey}
          onEnter={() => {
            if (!saving) void save();
          }}
          onEscape={onClose ?? (web ? () => router.back() : undefined)}
          keyboardDisabled={picker !== null}
        />

        {error && (
          <ThemedText style={{ color: theme.colors.expense, textAlign: 'center' }}>
            {error === 'account' && type === 'transfer' && (accounts?.filter((a) => !a.archived).length ?? 0) < 2
              ? tt.needTwoAccounts
              : ERROR_TEXT[error]}
          </ThemedText>
        )}

        <View style={{ flexDirection: 'row', gap: 8, paddingBottom: inline ? 0 : insets.bottom + 14 }}>
          {id && (
            <Pressable
              onPress={remove}
              accessibilityRole="button"
              accessibilityLabel={tt.delete}
              style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: theme.colors.expenseSoft, alignItems: 'center', justifyContent: 'center' }}
            >
              <MaterialCommunityIcons name="trash-can-outline" size={22} color={theme.colors.expense} />
            </Pressable>
          )}
          {fixed && <Button title={tt.skipImport} kind="muted" onPress={fixed.onSkip} />}
          <View style={{ flex: 1 }}>
            <Button title={tt.saveAs[type]} onPress={save} disabled={saving} />
          </View>
        </View>
      </View>

      {pickers}
    </View>
  );
}

/** Thin blinking bar after the typed amount, so it is clear where the next digit goes. */
function Caret({ color }: { color: string }) {
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const blink = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0, duration: 0, delay: 530, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(opacity, { toValue: 1, duration: 0, delay: 530, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    blink.start();
    return () => blink.stop();
  }, [opacity]);
  return <Animated.View style={{ width: 2, height: 34, marginLeft: -4, borderRadius: 1, backgroundColor: color, opacity }} />;
}

/** Web window: the physical keyboard drives the amount (no on-screen keypad). */
function WebKeys(props: Parameters<typeof useCalculatorKeyboard>[0]) {
  useCalculatorKeyboard(props);
  return null;
}
