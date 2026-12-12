import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/theme';

export interface DonutSegment {
  value: number;
  color: string;
}

/** Ring chart with optional content in the middle. Segments with value <= 0 are skipped. */
export function Donut({
  segments,
  size = 200,
  stroke = 20,
  children,
}: {
  segments: DonutSegment[];
  size?: number;
  stroke?: number;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const items = segments.filter((s) => s.value > 0);
  const total = items.reduce((a, s) => a + s.value, 0);
  const gap = items.length > 1 ? 4 : 0;
  let offset = 0;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.colors.border} strokeWidth={stroke} fill="none" />
        {total > 0 &&
          items.map((s, i) => {
            const len = Math.max((s.value / total) * c - gap, 1.5);
            const el = (
              <Circle
                key={i}
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={s.color}
                strokeWidth={stroke}
                fill="none"
                strokeDasharray={`${len} ${c}`}
                strokeDashoffset={-offset}
              />
            );
            offset += (s.value / total) * c;
            return el;
          })}
      </Svg>
      {children}
    </View>
  );
}

/** Middle of a ring while the amounts lock is closed: a grey circle with a lock, instead of a percentage that would give away the income. */
export function LockedRingCenter({ size }: { size: number }) {
  const theme = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: theme.colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialCommunityIcons name="lock-outline" size={Math.round(size * 0.55)} color={theme.colors.textMuted} />
    </View>
  );
}
