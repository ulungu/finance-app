import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { anchorOf, DatePickerSheet, Keypad, lineIcon, PickerSheet, ThemedText, type Anchor, type IconName } from '@/components';
import type { Account, Category, Transaction } from '@/db/schema';
import { evaluate, exprFromAmount, hasOperator, pressKey } from '@/domain/calculator';
import { CURRENCY_INFO } from '@/domain/currency';
import { formatMoney, formatTyped, toMajor, toMinor } from '@/domain/money';
import { humanDate } from '@/domain/period';
import type { DraftError } from '@/domain/transactionDraft';
import { patchTransaction, type EntryPatch, type EntryTx } from '@/domain/transactionPatch';
import { useDbQuery, useRates } from '@/hooks';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';
import { fmt, t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { transactionsRepository } from '@/repositories/transactions';
import { useMoneyMask } from '@/state/LockProvider';
import { showToast } from '@/state/toast';
import { catSolid, fontFamilyFor, useTheme, withAlpha } from '@/theme';
import { ERROR_TEXT } from './TransactionEditor';

const tt = t.transaction;
const WHITE = '#FFFFFF';
const BADGE = 56;

type Picker = 'account' | 'toAccount' | 'category' | 'date' | null;

/** «Вчера, 22 дек. 2026 г.» */
function dateText(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const full = new Date(y, m - 1, d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
  const human = humanDate(iso);
  return human === t.feed.today || human === t.feed.yesterday ? `${human}, ${full}` : full;
}

/** Coloured half of the header: where the money came from or went to. */
function Half({ label, name, icon, color, round, side, onPress }: { label: string; name: string; icon: string; color: string | undefined; round: boolean; side: 'left' | 'right'; onPress: (e: GestureResponderEvent) => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${name}`}
      style={{
        flex: 1,
        minWidth: 0,
        backgroundColor: catSolid(color),
        borderTopLeftRadius: side === 'left' ? theme.radius.sheet : 0,
        borderTopRightRadius: side === 'right' ? theme.radius.sheet : 0,
        paddingHorizontal: 16,
        paddingTop: BADGE / 2 + 4,
        paddingBottom: 16,
      }}
    >
      <View
        style={{
          position: 'absolute',
          top: -BADGE / 2,
          right: 18,
          width: BADGE,
          height: BADGE,
          borderRadius: round ? BADGE / 2 : 14,
          backgroundColor: theme.colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
          elevation: 4,
        }}
      >
        <MaterialCommunityIcons name={lineIcon(icon)} size={26} color={theme.cat(color)} />
      </View>
      <ThemedText style={{ fontSize: 13, color: WHITE }}>{label}</ThemedText>
      <ThemedText numberOfLines={1} style={{ fontSize: 21, fontWeight: '600', color: WHITE }}>{name}</ThemedText>
    </Pressable>
  );
}

function Action({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: (e: GestureResponderEvent) => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: theme.spacing.sm }}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: withAlpha(color, 0.18), alignItems: 'center', justifyContent: 'center' }}>
        <MaterialCommunityIcons name={icon} size={24} color={color} />
      </View>
      <ThemedText style={{ fontSize: theme.fontSize.sm, textAlign: 'center' }}>{label}</ThemedText>
    </Pressable>
  );
}

/**
 * An expense, income or transfer opened by a tap in the phone feed. Every change is saved at once;
 * a tap on the amount swaps the lower part for the calculator keypad.
 */
export function TransactionSheet({
  initial,
  accountById,
  categories,
  onClose,
}: {
  initial: Transaction;
  accountById: Map<string, Account>;
  categories: Category[];
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const rates = useRates();
  const { mask } = useMoneyMask();
  // Read by id: after a change of the date or account the operation may leave the feed behind the sheet.
  const { data: fresh } = useDbQuery(() => transactionsRepository.get(initial.id), [initial.id]);
  const { data: balances } = useDbQuery(() => accountsRepository.listWithBalances());
  const tx = fresh ?? initial;

  /** Typed note; null until it is touched. */
  const [note, setNote] = useState<string | null>(null);
  /** Calculator expression while the amount is being typed. */
  const [expr, setExpr] = useState<string | null>(null);
  const [picker, setPicker] = useState<Picker>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [error, setError] = useState<DraftError | null>(null);

  const type = tx.type as EntryTx['type'];
  const account = accountById.get(tx.accountId);
  const toAccount = tx.toAccountId ? accountById.get(tx.toAccountId) : undefined;
  const category = categories.find((c) => c.id === tx.categoryId);
  const sorted = [...categories].sort((x, y) => x.sortOrder - y.sortOrder);
  const subcategories = category ? sorted.filter((c) => c.parentId === category.id && (!c.archived || c.id === tx.subcategoryId)) : [];
  const cross = type === 'transfer' && toAccount !== undefined && toAccount.currency !== tx.currency;
  const ink = { expense: theme.colors.expense, income: theme.colors.income, transfer: theme.colors.primary }[type];

  async function saveNote() {
    if (note === null) return;
    const text = note.trim() || null;
    if (text !== tx.note) await transactionsRepository.update(tx.id, { note: text });
  }

  function close() {
    void saveNote();
    onClose();
  }

  async function apply(patch: EntryPatch) {
    await saveNote();
    const current = await transactionsRepository.get(tx.id);
    if (!current) return;
    const { record, error: err } = patchTransaction(current as EntryTx, patch, (id) => accountById.get(id)?.currency ?? null, rates);
    setError(err ?? null);
    if (!record) return;
    await transactionsRepository.update(tx.id, record);
    setExpr(null);
  }

  /** The entry form: a copy of the operation, or a transfer between currencies, where the rate matters too. */
  async function openForm(params: { id: string } | { copyId: string }) {
    await saveNote();
    onClose();
    router.push({ pathname: '/transaction/new', params });
  }

  async function remove() {
    await saveNote();
    await transactionsRepository.remove(tx.id);
    onClose();
    showToast(tt.deleted, { label: tt.restore, run: () => transactionsRepository.restore(tx.id) }, 8000);
  }

  const open = (p: Exclude<Picker, null>) => (e: GestureResponderEvent) => {
    setAnchor(anchorOf(e));
    setError(null);
    setPicker(p);
  };

  const pick = (patch: EntryPatch) => {
    setPicker(null);
    void apply(patch);
  };

  const accountHalf = (label: string, a: Account | undefined, p: 'account' | 'toAccount', side: 'left' | 'right') => (
    <Half key={p} label={label} name={a?.name ?? t.feed.deletedAccount} icon={a?.icon ?? 'help-circle-outline'} color={a?.color} round={false} side={side} onPress={open(p)} />
  );
  const categoryHalf = (label: string, side: 'left' | 'right') => (
    <Half key="category" label={label} name={category?.name ?? t.feed.deletedCategory} icon={category?.icon ?? 'help-circle-outline'} color={category?.color} round side={side} onPress={open('category')} />
  );
  const halves =
    type === 'transfer'
      ? [accountHalf(tt.fromAccount, account, 'account', 'left'), accountHalf(tt.toAccount, toAccount, 'toAccount', 'right')]
      : type === 'income'
        ? [categoryHalf(tt.fromCategory, 'left'), accountHalf(tt.toAccount, account, 'account', 'right')]
        : [accountHalf(tt.fromAccount, account, 'account', 'left'), categoryHalf(tt.toCategory, 'right')];

  const accountItems = (balances ?? [])
    .filter((a) => !a.archived && a.id !== (picker === 'toAccount' ? tx.accountId : tx.toAccountId))
    .map((a) => ({ id: a.id, title: a.name, icon: a.icon, color: a.color, right: mask(formatMoney(a.balance, a.currency)) }));
  const topLevel = sorted.filter((c) => !c.parentId && !c.archived);
  const categoryItems = [...topLevel.filter((c) => c.kind === 'expense'), ...topLevel.filter((c) => c.kind === 'income')].map((c) => ({
    id: c.id,
    title: c.name,
    icon: c.icon,
    color: c.color,
    right: c.kind === 'income' ? tt.types.income : undefined,
  }));

  const typed = expr === null ? null : evaluate(expr);
  const typedMinor = typed === null ? 0 : toMinor(typed);
  const amountText =
    expr === null
      ? mask(formatMoney(tx.amount, tx.currency), type === 'income')
      : hasOperator(expr)
        ? formatMoney(typedMinor, tx.currency)
        : `${formatTyped(expr)} ${CURRENCY_INFO[tx.currency].symbol}`;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={expr === null ? close : () => setExpr(null)}>
      <Pressable style={{ flex: 1, backgroundColor: theme.colors.scrim }} onPress={close} accessibilityLabel={t.desk.close} />
      {/* The scrim continues behind the rounded corners. */}
      <View style={{ backgroundColor: theme.colors.scrim }}>
        {/* Rounded by the halves themselves: overflow would cut the badges. */}
        <View style={{ flexDirection: 'row' }}>{halves}</View>

        <View style={{ backgroundColor: theme.colors.surface, paddingTop: 12, paddingBottom: 14, gap: 10 }}>
          {subcategories.length > 0 && expr === null && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 6, paddingHorizontal: 16 }}
            >
              {subcategories.map((s) => {
                const on = s.id === tx.subcategoryId;
                const color = on ? WHITE : theme.colors.text;
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => void apply({ subcategoryId: on ? null : s.id })}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={{
                      height: 36,
                      paddingHorizontal: 14,
                      borderRadius: 18,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      backgroundColor: on ? catSolid(category?.color) : theme.colors.muted,
                    }}
                  >
                    <MaterialCommunityIcons name={lineIcon(s.icon)} size={18} color={color} />
                    <ThemedText style={{ fontSize: 14, fontWeight: on ? '600' : '400', color }}>{s.name}</ThemedText>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <Pressable
            onPress={() => {
              if (expr !== null) return;
              if (cross) return void openForm({ id: tx.id });
              setError(null);
              setExpr(exprFromAmount(toMajor(tx.amount)).replace(/,(\d)$/, ',$10'));
            }}
            accessibilityRole="button"
            accessibilityLabel={`${tt.amountOf[type]}: ${amountText}`}
            style={{ alignItems: 'center', paddingHorizontal: 16 }}
          >
            <ThemedText style={{ fontSize: 14, color: ink }}>{tt.types[type]}</ThemedText>
            <ThemedText numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 34, lineHeight: 42, fontWeight: '600', color: ink }}>{amountText}</ThemedText>
            {expr !== null && hasOperator(expr) && <ThemedText variant="caption">{expr}</ThemedText>}
            {expr === null && cross && tx.toAmount != null && (
              <ThemedText variant="caption">{fmt(tt.creditedShort, { amount: formatMoney(tx.toAmount, toAccount.currency) })}</ThemedText>
            )}
          </Pressable>

          {error && <ThemedText style={{ color: theme.colors.expense, textAlign: 'center', paddingHorizontal: 16 }}>{ERROR_TEXT[error]}</ThemedText>}

          {expr === null && (
            <>
              <TextInput
                value={note ?? tx.note ?? ''}
                onChangeText={setNote}
                onBlur={() => void saveNote()}
                multiline
                placeholder={tt.note}
                accessibilityLabel={tt.note}
                placeholderTextColor={theme.colors.textMuted}
                style={{
                  marginHorizontal: 16,
                  minHeight: 52,
                  maxHeight: 110,
                  borderRadius: theme.radius.md,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  paddingHorizontal: 14,
                  paddingVertical: 14,
                  textAlign: 'center',
                  textAlignVertical: 'center',
                  fontFamily: fontFamilyFor('400'),
                  fontSize: 15,
                  color: theme.colors.text,
                }}
              />
              <Pressable onPress={open('date')} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center' }}>
                <ThemedText style={{ fontSize: 14, fontWeight: '600', color: theme.colors.textMuted }}>{dateText(tx.date)}</ThemedText>
              </Pressable>
            </>
          )}
        </View>

        {expr === null ? (
          <View
            style={{
              flexDirection: 'row',
              backgroundColor: theme.colors.background,
              paddingHorizontal: theme.spacing.sm,
              paddingTop: theme.spacing.sm,
              paddingBottom: Math.max(insets.bottom, keyboard) + theme.spacing.sm,
            }}
          >
            <Action icon="trash-can-outline" label={t.common.delete} color={theme.colors.expense} onPress={() => void remove()} />
            <Action icon="calendar-month-outline" label={tt.chooseDate} color={theme.colors.textMuted} onPress={open('date')} />
            <Action icon="content-copy" label={tt.duplicate} color={theme.colors.primary} onPress={() => void openForm({ copyId: tx.id })} />
          </View>
        ) : (
          <View style={{ backgroundColor: theme.colors.surface, paddingHorizontal: 14, paddingBottom: insets.bottom + 14 }}>
            <Keypad
              accent={theme.colors.primary}
              onKey={(k) => setExpr((e) => pressKey(e ?? '', k))}
              submitDisabled={typedMinor <= 0}
              onEscape={() => setExpr(null)}
              onSubmit={() => {
                if (typedMinor > 0) void apply({ amount: typedMinor });
              }}
            />
          </View>
        )}
      </View>

      <PickerSheet
        visible={picker === 'account' || picker === 'toAccount'}
        title={tt.chooseAccount}
        anchor={anchor}
        selectedId={picker === 'toAccount' ? tx.toAccountId : tx.accountId}
        items={accountItems}
        onClose={() => setPicker(null)}
        onPick={(id) => pick(picker === 'toAccount' ? { toAccountId: id } : { accountId: id })}
      />
      <PickerSheet
        visible={picker === 'category'}
        title={tt.chooseCategory}
        anchor={anchor}
        selectedId={tx.categoryId}
        items={categoryItems}
        search
        onClose={() => setPicker(null)}
        onPick={(id) => pick({ type: topLevel.find((c) => c.id === id)!.kind, categoryId: id })}
      />
      <DatePickerSheet
        visible={picker === 'date'}
        value={tx.date}
        anchor={anchor}
        title={tt.chooseDate}
        onClose={() => setPicker(null)}
        onPick={(date) => {
          setPicker(null);
          void transactionsRepository.update(tx.id, { date });
        }}
      />
    </Modal>
  );
}
