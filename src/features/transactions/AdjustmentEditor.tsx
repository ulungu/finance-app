import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';

import { anchorOf, Button, DatePickerSheet, FormField, SegmentedControl, ThemedText, type Anchor } from '@/components';
import type { Account, Transaction } from '@/db/schema';
import { parseAmountExpr } from '@/domain/calculator';
import { dayMonth } from '@/domain/calendar';
import { toMajor, toMinor } from '@/domain/money';
import { t } from '@/i18n';
import { transactionsRepository } from '@/repositories/transactions';
import { showToast } from '@/state/toast';
import { useTheme } from '@/theme';
import { AdjustmentChoice, FIX_ONLY, type AdjustmentMode } from '../accounts/AdjustmentChoice';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';

const a = t.feed;

/**
 * Compact window for a balance correction («Корректировка остатка»): change the amount, sign, date and note,
 * turn it into an ordinary expense/income with a category, or delete it (with «Вернуть»).
 */
export function AdjustmentEditor({ tx, account, onClose }: { tx: Transaction; account?: Account; onClose: () => void }) {
  const theme = useTheme();
  const keyboard = useKeyboardInset();
  const web = Platform.OS === 'web';
  const [sign, setSign] = useState<'plus' | 'minus'>(tx.type === 'adjust_in' ? 'plus' : 'minus');
  const [amount, setAmount] = useState(String(toMajor(tx.amount)).replace('.', ','));
  const [date, setDate] = useState(tx.date);
  const [note, setNote] = useState(tx.note ?? '');
  const [mode, setMode] = useState<AdjustmentMode>(FIX_ONLY);
  const [dateAnchor, setDateAnchor] = useState<Anchor | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [error, setError] = useState<'amount' | 'category' | null>(null);

  const major = parseAmountExpr(amount.replace(/\s/g, ''));
  const minor = major != null ? toMinor(major) : 0;
  const delta = sign === 'plus' ? minor : -minor;

  async function save() {
    if (!minor) return setError('amount');
    if (mode.record && !mode.categoryId) return setError('category');
    const common = { amount: minor, date, note: note.trim() || null };
    if (mode.record) {
      await transactionsRepository.update(tx.id, {
        ...common,
        type: sign === 'plus' ? 'income' : 'expense',
        categoryId: mode.categoryId,
        subcategoryId: null,
      });
    } else {
      await transactionsRepository.update(tx.id, { ...common, type: sign === 'plus' ? 'adjust_in' : 'adjust_out' });
    }
    onClose();
  }

  async function remove() {
    await transactionsRepository.remove(tx.id);
    onClose();
    showToast(a.adjustmentDeleted, { label: t.transaction.restore, run: () => transactionsRepository.restore(tx.id) }, 8000);
  }

  useEffect(() => {
    if (!web || dateOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [web, dateOpen, onClose]);

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 16, paddingBottom: 16 + keyboard }}
      >
        <Pressable
          onPress={() => {}}
          style={{
            width: '100%',
            maxWidth: 440,
            maxHeight: '92%',
            backgroundColor: theme.colors.background,
            borderRadius: 20,
            overflow: 'hidden',
          }}
        >
          <ScrollView contentContainerStyle={{ padding: 20, gap: 4 }} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 2 }}>
              <ThemedText style={{ flex: 1, fontSize: 18, fontWeight: '600' }}>{a.adjustment}</ThemedText>
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t.common.cancel} hitSlop={8}>
                <MaterialCommunityIcons name="close" size={22} color={theme.colors.textMuted} />
              </Pressable>
            </View>
            <ThemedText variant="caption" style={{ marginBottom: 10 }}>
              {account?.name ?? t.feed.deletedAccount} · {a.adjustmentHint}
            </ThemedText>

            <SegmentedControl
              segments={[
                { value: 'plus', label: a.adjustmentPlus },
                { value: 'minus', label: a.adjustmentMinus },
              ]}
              value={sign}
              onChange={(v) => {
                setSign(v);
                setMode((m) => ({ record: m.record, categoryId: null }));
              }}
            />
            <View style={{ height: 12 }} />
            <FormField
              label={a.adjustmentAmount}
              value={amount}
              onChangeText={(v) => {
                setAmount(v);
                setError(null);
              }}
              keyboardType="decimal-pad"
              suffix={account?.currency ?? tx.currency}
              error={error === 'amount' ? t.transaction.amountRequired : null}
              onSubmitEditing={() => void save()}
            />

            <ThemedText variant="caption" style={{ marginBottom: 4 }}>{t.transaction.chooseDate}</ThemedText>
            <Pressable
              onPress={(e) => {
                setDateAnchor(anchorOf(e));
                setDateOpen(true);
              }}
              accessibilityRole="button"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radius.md,
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.md,
                marginBottom: theme.spacing.md,
              }}
            >
              <MaterialCommunityIcons name="calendar-blank-outline" size={18} color={theme.colors.textMuted} />
              <ThemedText>{dayMonth(date)} {date.slice(0, 4)}</ThemedText>
            </Pressable>

            <FormField label={a.adjustmentNote} value={note} onChangeText={setNote} placeholder={t.transaction.note} />

            <AdjustmentChoice
              delta={delta}
              currency={account?.currency ?? tx.currency}
              value={mode}
              onChange={(m) => {
                setMode(m);
                setError(null);
              }}
              error={error === 'category'}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <View style={{ flex: 1 }}>
                <Button title={t.common.delete} kind="danger" onPress={() => void remove()} />
              </View>
              <View style={{ flex: 1 }}>
                <Button title={t.common.save} onPress={() => void save()} />
              </View>
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
      <DatePickerSheet
        visible={dateOpen}
        value={date}
        anchor={dateAnchor}
        title={t.transaction.chooseDate}
        onPick={(iso) => {
          setDate(iso);
          setDateOpen(false);
        }}
        onClose={() => setDateOpen(false)}
      />
    </Modal>
  );
}
