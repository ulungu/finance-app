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

/** Calculator keypad with a big confirm button on the right. */
export function Keypad({
  onKey,
  onSubmit,
  accent,
  submitDisabled,
}: {
  onKey: (k: CalcKey) => void;
  onSubmit: () => void;
  accent: string;
  submitDisabled?: boolean;
}) {
  const theme = useTheme();
  const keyStyle = {
    flex: 1,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surface,
  } as const;
  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
      <View style={{ flex: 4, gap: theme.spacing.sm }}>
        {ROWS.map((row, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            {row.map((k) => {
              const isOp = '+−×÷'.includes(k);
              return (
                <Pressable
                  key={k}
                  onPress={() => onKey(k)}
                  android_ripple={{ color: theme.colors.border }}
                  style={[keyStyle, isOp && { backgroundColor: theme.colors.primarySoft }]}
                >
                  {k === '⌫' ? (
                    <MaterialCommunityIcons name="backspace-outline" size={22} color={theme.colors.text} />
                  ) : (
                    <ThemedText style={{ fontSize: theme.fontSize.xl, color: isOp ? theme.colors.primary : theme.colors.text }}>
                      {k}
                    </ThemedText>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <Pressable
        onPress={onSubmit}
        disabled={submitDisabled}
        style={{
          flex: 1,
          borderRadius: theme.radius.md,
          backgroundColor: accent,
          opacity: submitDisabled ? 0.6 : 1,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <MaterialCommunityIcons name="check" size={30} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}
