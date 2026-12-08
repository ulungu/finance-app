import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

export interface Segment<T extends string> {
  value: T;
  label: string;
}

/** Sage track with equal tabs; the active one is a light pill (style Б «Счета / Мои финансы / Долги»). */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
}: {
  segments: Segment<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        gap: 4,
        backgroundColor: theme.colors.surface2,
        borderRadius: 20,
        padding: 3,
        marginBottom: 12,
      }}
    >
      {segments.map((s) => {
        const active = s.value === value;
        return (
          <Pressable
            key={s.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(s.value)}
            style={{
              flex: 1,
              height: 36,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 17,
              backgroundColor: active ? theme.colors.surface : 'transparent',
            }}
          >
            <ThemedText
              numberOfLines={1}
              style={{ fontSize: 14, fontWeight: active ? '600' : '500', color: active ? theme.colors.text : theme.colors.textMuted }}
            >
              {s.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}
