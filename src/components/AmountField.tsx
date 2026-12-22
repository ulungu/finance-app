import { useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';

import { exprFromAmount, hasOperator, parseAmountText } from '@/domain/calculator';
import { CURRENCY_INFO, type CurrencyCode } from '@/domain/currency';
import { formatMoney, formatNumber, toMajor } from '@/domain/money';
import { useIsWide } from '@/hooks/useIsWide';
import { useTheme } from '@/theme';
import { AmountSheet } from './AmountSheet';
import { FormField } from './FormField';
import { ThemedText } from './ThemedText';

/**
 * Amount in a form, with the same calculator as in the operation entry. On the phone a tap opens the keypad
 * sheet; in a wide web window it stays a text field where "500-120" can be typed, with the result below.
 * `value` is text: read it with parseAmountText.
 */
export function AmountField({
  label,
  value,
  onChange,
  currency,
  error,
  sheetTitle,
  sheetHint,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  currency: CurrencyCode;
  error?: string | null;
  sheetTitle: string;
  sheetHint?: string;
}) {
  const theme = useTheme();
  const wide = useIsWide();
  const [open, setOpen] = useState(false);
  const amount = parseAmountText(value);
  const { symbol } = CURRENCY_INFO[currency];

  if (wide) {
    const showResult = amount != null && hasOperator(value.replace(/-/g, '−').replace(/\*/g, '×').replace(/\//g, '÷'));
    return (
      <View>
        <FormField label={label} value={value} onChangeText={onChange} placeholder="0" suffix={symbol} error={error} />
        {showResult ? (
          <ThemedText variant="caption" style={{ marginTop: -theme.spacing.sm, marginBottom: theme.spacing.md }}>
            = {formatMoney(amount, currency)}
          </ThemedText>
        ) : null}
      </View>
    );
  }

  return (
    <View style={{ gap: theme.spacing.xs, marginBottom: theme.spacing.md }}>
      <ThemedText variant="caption">{label}</ThemedText>
      <Pressable
        onPress={() => {
          Keyboard.dismiss(); // the keypad replaces the system keyboard of another field
          setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: amount == null ? '0' : formatMoney(amount, currency) }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.md,
          borderWidth: 1,
          borderColor: error ? theme.colors.expense : open ? theme.colors.primary : theme.colors.border,
          padding: theme.spacing.md,
        }}
      >
        <ThemedText style={{ flex: 1, fontSize: theme.fontSize.md, color: amount == null ? theme.colors.textMuted : theme.colors.text }}>
          {amount == null ? '0' : formatNumber(toMajor(amount))}
        </ThemedText>
        <ThemedText variant="caption">{symbol}</ThemedText>
      </Pressable>
      {error ? <ThemedText style={{ color: theme.colors.expense, fontSize: theme.fontSize.sm }}>{error}</ThemedText> : null}
      {open ? (
        <AmountSheet
          title={sheetTitle}
          caption={label}
          hint={sheetHint}
          initial={amount ?? 0}
          currency={currency}
          onClose={() => setOpen(false)}
          onSave={(minor) => {
            onChange(minor > 0 ? exprFromAmount(toMajor(minor)) : '');
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}
