import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { evaluate, exprFromAmount, hasOperator, pressKey } from '@/domain/calculator';
import { CURRENCY_INFO, type CurrencyCode } from '@/domain/currency';
import { formatMoney, formatTyped, toMajor, toMinor, type Minor } from '@/domain/money';
import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { Keypad } from './Keypad';
import { ThemedText } from './ThemedText';

/** Bottom sheet with the calculator keypad for one amount (budget limit, debt). */
export function AmountSheet({
  title,
  caption,
  hint,
  positive,
  max,
  initial,
  currency,
  onSave,
  onClose,
}: {
  title: string;
  caption: string;
  hint?: string;
  /** Do not accept zero (a debt cannot be 0). */
  positive?: boolean;
  /** Upper limit and the text shown above it. */
  max?: { value: Minor; error: string };
  initial: Minor;
  currency: CurrencyCode;
  onSave: (amount: Minor) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [expr, setExpr] = useState(initial > 0 ? exprFromAmount(toMajor(initial)).replace(/,(\d)$/, ',$10') : '');
  const value = evaluate(expr);
  const tooBig = value !== null && max !== undefined && toMinor(value) > max.value;
  const invalid = value === null || value < 0 || tooBig;
  const blocked = invalid || (positive === true && toMinor(value) === 0);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: theme.colors.scrim }} onPress={onClose} />
      <View
        style={{
          backgroundColor: theme.colors.background,
          borderTopLeftRadius: theme.radius.sheet,
          borderTopRightRadius: theme.radius.sheet,
          padding: theme.spacing.lg,
          paddingBottom: insets.bottom + theme.spacing.lg,
          gap: theme.spacing.md,
        }}
      >
        <ThemedText variant="title" style={{ textAlign: 'center' }} numberOfLines={1}>
          {title}
        </ThemedText>
        <View style={{ alignItems: 'center', backgroundColor: theme.colors.surface, borderRadius: theme.radius.lg, padding: theme.spacing.lg }}>
          <ThemedText variant="caption">{caption}</ThemedText>
          <ThemedText style={{ fontSize: 30, fontWeight: '600', color: invalid ? theme.colors.expense : theme.colors.primary }}>
            {invalid
              ? tooBig ? max.error : t.budget.sheetInvalid
              : hasOperator(expr)
                ? formatMoney(toMinor(value), currency)
                : `${formatTyped(expr)} ${CURRENCY_INFO[currency].symbol}`}
          </ThemedText>
          {hasOperator(expr) && <ThemedText variant="caption">{expr}</ThemedText>}
        </View>
        {hint ? (
          <ThemedText variant="caption" style={{ textAlign: 'center' }}>
            {hint}
          </ThemedText>
        ) : null}
        <Keypad
          accent={theme.colors.primary}
          onKey={(k) => setExpr((e) => pressKey(e, k))}
          submitDisabled={blocked}
          onEscape={onClose}
          onSubmit={() => {
            if (!blocked) onSave(toMinor(value));
          }}
        />
      </View>
    </Modal>
  );
}
