import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmountSheet, SheetGrabber, ThemedText, type IconName } from '@/components';
import type { Debt } from '@/db/schema';
import { formatRuDate, remaining } from '@/domain/debts';
import { formatMoney, type Minor } from '@/domain/money';
import { fmt, t } from '@/i18n';
import { debtsRepository } from '@/repositories/debts';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { RepayBlock } from './RepayBlock';

const a = t.debts.actions;

function Action({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: '25%', alignItems: 'center', gap: 6, paddingVertical: theme.spacing.sm, paddingHorizontal: 2 }}
    >
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: `${color}2e`, alignItems: 'center', justifyContent: 'center' }}>
        <MaterialCommunityIcons name={icon} size={24} color={color} />
      </View>
      <ThemedText style={{ fontSize: theme.fontSize.sm, textAlign: 'center' }}>{label}</ThemedText>
    </Pressable>
  );
}

/** Quick actions with an open debt: opened by a tap on it in the debts list. «Подробнее» opens the full window. */
export function DebtActionsSheet({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<'actions' | 'part' | 'full' | 'amount'>('actions');
  const lent = debt.direction === 'owed_to_me';
  const left = remaining(debt);

  /** Part came back: the debt gets smaller, together with the operation that issued it (see changeAmount). */
  async function savePart(part: Minor) {
    if (part >= left) return setStep('full'); // everything is back: choose the account and close the debt
    await debtsRepository.changeAmount(debt.id, debt.amount - part);
    onClose();
  }

  async function saveAmount(amount: Minor) {
    if (amount !== debt.amount) await debtsRepository.changeAmount(debt.id, amount);
    onClose();
  }

  if (step === 'part') {
    return (
      <AmountSheet
        title={debt.person}
        caption={lent ? a.partCaptionLent : a.partCaptionBorrowed}
        hint={fmt(a.partHint, { left: mask(formatMoney(left, debt.currency)) })}
        initial={0}
        currency={debt.currency}
        positive
        max={{ value: left, error: a.partTooBig }}
        onSave={(v) => void savePart(v)}
        onClose={onClose}
      />
    );
  }
  if (step === 'amount') {
    return (
      <AmountSheet
        title={debt.person}
        caption={t.debts.form.amountSheetTitle}
        hint={t.debts.form.amountHint}
        initial={debt.amount}
        currency={debt.currency}
        positive
        onSave={(v) => void saveAmount(v)}
        onClose={onClose}
      />
    );
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: theme.colors.scrim }} onPress={onClose} />
      <View
        style={{
          backgroundColor: theme.colors.background,
          borderTopLeftRadius: theme.radius.sheet,
          borderTopRightRadius: theme.radius.sheet,
          paddingBottom: insets.bottom + theme.spacing.md,
        }}
      >
        <SheetGrabber />
        <View style={{ alignItems: 'center', paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm }}>
          <ThemedText variant="title" numberOfLines={1}>{debt.person}</ThemedText>
          <ThemedText style={{ fontSize: 24, fontWeight: '700', color: lent ? theme.colors.income : theme.colors.expense }}>
            {mask(formatMoney(left, debt.currency))}
          </ThemedText>
          <ThemedText variant="caption">
            {[lent ? t.debts.owedToMe : t.debts.iOwe, debt.dueDate ? fmt(t.debts.due, { date: formatRuDate(debt.dueDate) }) : null]
              .filter(Boolean)
              .join(' · ')}
          </ThemedText>
        </View>

        {step === 'full' ? (
          <View style={{ paddingHorizontal: theme.spacing.md }}>
            <RepayBlock debt={debt} onDone={onClose} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', paddingHorizontal: theme.spacing.sm, paddingTop: theme.spacing.sm }}>
            <Action icon="circle-half-full" label={lent ? a.partLent : a.partBorrowed} color={theme.colors.primary} onPress={() => setStep('part')} />
            <Action icon="check" label={lent ? a.fullLent : a.fullBorrowed} color={theme.colors.income} onPress={() => setStep('full')} />
            <Action icon="pencil-outline" label={a.amount} color={theme.colors.debt} onPress={() => setStep('amount')} />
            <Action
              icon="dots-horizontal"
              label={a.details}
              color={theme.colors.textMuted}
              onPress={() => {
                onClose();
                router.push({ pathname: '/debt/[id]', params: { id: debt.id } });
              }}
            />
          </View>
        )}
      </View>
    </Modal>
  );
}
