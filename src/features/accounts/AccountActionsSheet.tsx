import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, FormField, ThemedText, type IconName } from '@/components';
import { exprFromAmount } from '@/domain/calculator';
import { formatMoney, parseAmount, toMajor } from '@/domain/money';
import { t } from '@/i18n';
import { accountsRepository, type AccountWithBalance } from '@/repositories/accounts';
import { useFilters } from '@/state/FiltersProvider';
import { useMoneyMask } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { AdjustmentChoice, adjustmentRecord, FIX_ONLY, type AdjustmentMode } from './AdjustmentChoice';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';

const a = t.accounts.actions;

function Action({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} style={{ width: '33.33%', alignItems: 'center', gap: 6, paddingVertical: theme.spacing.sm }}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: `${color}2e`, alignItems: 'center', justifyContent: 'center' }}>
        <MaterialCommunityIcons name={icon} size={24} color={color} />
      </View>
      <ThemedText style={{ fontSize: theme.fontSize.sm }}>{label}</ThemedText>
    </Pressable>
  );
}

/** What can be done with an account: opened by a tap on it in «Счета». */
export function AccountActionsSheet({
  account,
  canTransfer,
  onClose,
}: {
  account: AccountWithBalance;
  canTransfer: boolean;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const keyboard = useKeyboardInset();
  const insets = useSafeAreaInsets();
  const { setAccountId } = useFilters();
  const [balanceText, setBalanceText] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [mode, setMode] = useState<AdjustmentMode>(FIX_ONLY);
  const [modeError, setModeError] = useState(false);

  const go = (fn: () => void) => {
    onClose();
    fn();
  };
  const newOp = (type: 'income' | 'expense' | 'transfer') =>
    go(() => router.push({ pathname: '/transaction/new', params: { type, accountId: account.id } }));

  async function saveBalance() {
    const desired = parseAmount(balanceText ?? '');
    if (desired == null) return setError(true);
    if (mode.record && !mode.categoryId) return setModeError(true);
    await accountsRepository.adjustBalance(account, desired, adjustmentRecord(mode));
    onClose();
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: theme.colors.scrim }} onPress={onClose} />
      <View
        style={{
          backgroundColor: theme.colors.background,
          borderTopLeftRadius: theme.radius.sheet,
          borderTopRightRadius: theme.radius.sheet,
          overflow: 'hidden',
          paddingBottom: Math.max(insets.bottom, keyboard) + theme.spacing.md,
        }}
      >
        <View style={{ backgroundColor: account.color, padding: theme.spacing.lg, gap: theme.spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <MaterialCommunityIcons name={account.icon as IconName} size={22} color="#FFFFFF" />
            <ThemedText numberOfLines={1} style={{ flex: 1, color: '#FFFFFF', fontSize: theme.fontSize.lg, fontWeight: '600' }}>
              {account.name}
            </ThemedText>
            {account.isMain && <MaterialCommunityIcons name="star" size={20} color="#FFFFFF" />}
          </View>
          <View style={{ alignItems: 'center' }}>
            <ThemedText style={{ color: '#FFFFFFCC', fontSize: theme.fontSize.xs }}>{a.balanceNow}</ThemedText>
            <ThemedText style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '700' }}>{mask(formatMoney(account.balance, account.currency))}</ThemedText>
          </View>
        </View>

        {balanceText === null ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: theme.spacing.sm, paddingTop: theme.spacing.md }}>
            <Action icon="pencil-outline" label={a.edit} color={theme.colors.debt} onPress={() => go(() => router.push({ pathname: '/account/[id]', params: { id: account.id } }))} />
            <Action icon="scale-balance" label={a.balance} color={theme.colors.textMuted} onPress={() => setBalanceText(exprFromAmount(toMajor(account.balance)))} />
            <Action
              icon="format-list-bulleted"
              label={a.operations}
              color={theme.colors.primary}
              onPress={() =>
                go(() => {
                  setAccountId(account.id);
                  router.navigate('/transactions');
                })
              }
            />
            <Action icon="arrow-up" label={a.topUp} color={theme.colors.income} onPress={() => newOp('income')} />
            <Action icon="arrow-down" label={a.spend} color={theme.colors.expense} onPress={() => newOp('expense')} />
            <Action
              icon="arrow-right"
              label={a.transfer}
              color={theme.colors.primary}
              onPress={() => (canTransfer ? newOp('transfer') : Alert.alert(a.transfer, a.needTwo))}
            />
          </View>
        ) : (
          <View style={{ padding: theme.spacing.lg }}>
            <FormField
              label={a.newBalance}
              value={balanceText}
              onChangeText={(v) => {
                setBalanceText(v);
                setError(false);
              }}
              keyboardType="numbers-and-punctuation"
              suffix={account.currency}
              autoFocus
              error={error ? t.accounts.form.amountInvalid : null}
            />
            <AdjustmentChoice
              delta={(parseAmount(balanceText) ?? account.balance) - account.balance}
              currency={account.currency}
              value={mode}
              onChange={(m) => {
                setMode(m);
                setModeError(false);
              }}
              error={modeError}
            />
            <Button title={a.save} onPress={() => void saveBalance()} />
          </View>
        )}
      </View>
    </Modal>
  );
}
