import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

export interface Segment<T extends string> {
  value: T;
  label: string;
}

/** White strip with equal buttons; the active one is tinted (prototype `.seg`). */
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
        borderRadius: theme.radius.md,
        padding: 4,
        marginHorizontal: 4,
        marginTop: 4,
        marginBottom: theme.spacing.md,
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
              height: 38,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: theme.radius.sm,
              backgroundColor: active ? theme.colors.primarySoft : 'transparent',
            }}
          >
            <ThemedText
              style={{ fontSize: 14, fontWeight: '600', color: active ? theme.colors.primaryInk : theme.colors.textMuted }}
            >
              {s.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}
