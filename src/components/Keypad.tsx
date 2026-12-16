import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import type { CalcKey } from '@/domain/calculator';
import { useCalculatorKeyboard } from '@/hooks/useCalculatorKeyboard';
import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

/** A cell is one key, or two half-width keys (÷ and % share the top-right cell). */
const ROWS: (CalcKey | [CalcKey, CalcKey])[][] = [
  ['7', '8', '9', ['÷', '%']],
  ['4', '5', '6', '×'],
  ['1', '2', '3', '−'],
  [',', '0', '⌫', '+'],
];

const LABELS: Partial<Record<CalcKey, string>> = { '÷': 'Разделить', '×': 'Умножить', '−': 'Минус', '+': 'Плюс', '⌫': 'Стереть', ',': 'Запятая', '%': 'Процент' };

/**
 * Calculator keypad (style Б): sage keys, operators in soft green.
 * With `onSubmit` a tall confirm key is added on the right (used by the budget sheet).
 */
export function Keypad({
  onKey,
  onSubmit,
  accent,
  submitDisabled,
  keyHeight = 48,
  onEnter,
  onEscape,
  keyboardDisabled,
}: {
  onKey: (k: CalcKey) => void;
  onSubmit?: () => void;
  /** Web: Enter on the physical keyboard (defaults to onSubmit). */
  onEnter?: () => void;
  /** Web: Esc on the physical keyboard. */
  onEscape?: () => void;
  /** Web: stop listening to the keyboard (e.g. while a picker is open over the keypad). */
  keyboardDisabled?: boolean;
  accent?: string;
  submitDisabled?: boolean;
  keyHeight?: number;
}) {
  const theme = useTheme();
  const gap = 6;
  // Web: the physical keyboard types into the calculator too.
  useCalculatorKeyboard({
    onKey,
    onEnter: onEnter ?? (onSubmit && !submitDisabled ? onSubmit : undefined),
    onEscape,
    disabled: keyboardDisabled,
  });
  return (
    <View style={{ flexDirection: 'row', gap }}>
      <View style={{ flex: 4, gap }}>
        {ROWS.map((row, i) => (
          <View key={i} style={{ flexDirection: 'row', gap }}>
            {row.map((cell) => {
              const renderKey = (k: CalcKey, half = false) => {
                const isOp = '+−×÷%'.includes(k);
                return (
                  <Pressable
                    key={k}
                    onPress={() => onKey(k)}
                    accessibilityRole="button"
                    accessibilityLabel={LABELS[k] ?? k}
                    android_ripple={{ color: theme.colors.border }}
                    style={{
                      flex: 1,
                      height: keyHeight,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: half ? 12 : 14,
                      backgroundColor: isOp ? theme.colors.primarySoft : theme.colors.muted,
                    }}
                  >
                    {k === '⌫' ? (
                      <MaterialCommunityIcons name="backspace-outline" size={22} color={theme.colors.text} />
                    ) : (
                      <ThemedText
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={{ fontSize: 21, fontWeight: '500', color: isOp ? theme.colors.primaryInk : theme.colors.text }}
                      >
                        {k}
                      </ThemedText>
                    )}
                  </Pressable>
                );
              };
              if (Array.isArray(cell)) {
                return (
                  <View key={cell.join('')} style={{ flex: 1, flexDirection: 'row', gap }}>
                    {renderKey(cell[0], true)}
                    {renderKey(cell[1], true)}
                  </View>
                );
              }
              return renderKey(cell);
            })}
          </View>
        ))}
      </View>
      {onSubmit && (
        <Pressable
          onPress={onSubmit}
          disabled={submitDisabled}
          accessibilityRole="button"
          accessibilityLabel="Готово"
          style={{
            flex: 1,
            borderRadius: 14,
            backgroundColor: accent ?? theme.colors.primary,
            opacity: submitDisabled ? 0.6 : 1,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MaterialCommunityIcons name="check" size={30} color={theme.colors.onPrimary} />
        </Pressable>
      )}
    </View>
  );
}
