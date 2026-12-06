import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

export interface Segment<T extends string> {
  value: T;
  label: string;
}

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
      style={{
        flexDirection: 'row',
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radius.pill,
        padding: theme.spacing.xs,
        marginBottom: theme.spacing.lg,
      }}
    >
      {segments.map((s) => {
        const active = s.value === value;
        return (
          <Pressable
            key={s.value}
            onPress={() => onChange(s.value)}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: theme.spacing.sm,
              borderRadius: theme.radius.pill,
              backgroundColor: active ? theme.colors.primarySoft : 'transparent',
            }}
          >
            <ThemedText style={{ color: active ? theme.colors.primary : theme.colors.textMuted }}>
              {s.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}
