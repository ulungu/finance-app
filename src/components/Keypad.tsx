import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import type { CalcKey } from '@/domain/calculator';
import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

const ROWS: CalcKey[][] = [
  ['7', '8', '9', '÷'],
  ['4', '5', '6', '×'],
  ['1', '2', '3', '−'],
  [',', '0', '⌫', '+'],
];

const LABELS: Partial<Record<CalcKey, string>> = { '÷': 'Разделить', '×': 'Умножить', '−': 'Минус', '+': 'Плюс', '⌫': 'Стереть', ',': 'Запятая' };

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
}: {
  onKey: (k: CalcKey) => void;
  onSubmit?: () => void;
  accent?: string;
  submitDisabled?: boolean;
  keyHeight?: number;
}) {
  const theme = useTheme();
  const gap = 6;
  return (
    <View style={{ flexDirection: 'row', gap }}>
      <View style={{ flex: 4, gap }}>
        {ROWS.map((row, i) => (
          <View key={i} style={{ flexDirection: 'row', gap }}>
            {row.map((k) => {
              const isOp = '+−×÷'.includes(k);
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
                    borderRadius: 14,
                    backgroundColor: isOp ? theme.colors.primarySoft : theme.colors.muted,
                  }}
                >
                  {k === '⌫' ? (
                    <MaterialCommunityIcons name="backspace-outline" size={22} color={theme.colors.text} />
                  ) : (
                    <ThemedText style={{ fontSize: 21, fontWeight: '500', color: isOp ? theme.colors.primaryInk : theme.colors.text }}>
                      {k}
                    </ThemedText>
                  )}
                </Pressable>
              );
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
