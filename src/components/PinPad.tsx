import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', '⌫'];

/**
 * PIN entry: title, dots and a digit pad. Calls onComplete once `length` digits are typed.
 * `onBiometric`: a fingerprint key in the free bottom-left place of the pad.
 */
export function PinPad({
  title,
  hint,
  error,
  value,
  length,
  onChange,
  onComplete,
  onBiometric,
}: {
  title: string;
  hint?: string;
  error?: string;
  value: string;
  length: number;
  onChange: (v: string) => void;
  onComplete: (v: string) => void;
  onBiometric?: () => void;
}) {
  const theme = useTheme();

  function press(k: string) {
    if (k === 'bio') return onBiometric?.();
    if (k === '⌫') return onChange(value.slice(0, -1));
    if (!k || value.length >= length) return;
    const next = value + k;
    onChange(next);
    if (next.length === length) onComplete(next);
  }

  return (
    <View style={{ alignItems: 'center', gap: theme.spacing.lg, width: '100%' }}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: theme.colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <MaterialCommunityIcons name="lock-outline" size={30} color={theme.colors.primary} />
      </View>
      <ThemedText style={{ fontSize: theme.fontSize.lg, fontWeight: '600', textAlign: 'center' }}>{title}</ThemedText>
      <View style={{ flexDirection: 'row', gap: 16, marginVertical: theme.spacing.sm }}>
        {Array.from({ length }, (_, i) => (
          <View
            key={i}
            style={{
              width: 16,
              height: 16,
              borderRadius: 8,
              borderWidth: 2,
              borderColor: error ? theme.colors.expense : theme.colors.primary,
              backgroundColor: i < value.length ? (error ? theme.colors.expense : theme.colors.primary) : 'transparent',
            }}
          />
        ))}
      </View>
      <ThemedText
        variant="caption"
        style={{ minHeight: 36, textAlign: 'center', paddingHorizontal: theme.spacing.xl, color: error ? theme.colors.expense : theme.colors.textMuted }}
      >
        {error ?? hint ?? ''}
      </ThemedText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: 3 * 84, justifyContent: 'center' }}>
        {KEYS.map((k, i) => {
          const active = k !== 'bio' || Boolean(onBiometric);
          return (
            <Pressable
              key={i}
              disabled={!active}
              onPress={() => press(k)}
              accessibilityLabel={k === 'bio' && active ? t.security.biometricKey : undefined}
              android_ripple={active ? { color: theme.colors.border, borderless: true } : undefined}
              style={{ width: 84, height: 72, alignItems: 'center', justifyContent: 'center' }}
            >
              {k === 'bio' ? (
                active && <MaterialCommunityIcons name="fingerprint" size={32} color={theme.colors.primary} />
              ) : k === '⌫' ? (
                <MaterialCommunityIcons name="backspace-outline" size={26} color={theme.colors.text} />
              ) : (
                <ThemedText style={{ fontSize: 28, fontWeight: '500' }}>{k}</ThemedText>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
