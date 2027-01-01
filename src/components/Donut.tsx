import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { Dispatch, PointerEvent, ReactNode, SetStateAction } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/theme';

export interface DonutSegment {
  /** Needed only with `setMark`. */
  id?: string;
  value: number;
  color: string;
}

/** How far outside the ring, in px, the pointer still counts as being on it. */
const HIT_SLOP = 6;

/** Ring chart with optional content in the middle. Segments with value <= 0 are skipped. With `setMark`, a slice is marked on hover (web) or tap (app). */
export function Donut({
  segments,
  size = 200,
  stroke = 20,
  setMark,
  children,
}: {
  segments: DonutSegment[];
  size?: number;
  stroke?: number;
  setMark?: Dispatch<SetStateAction<string | null>>;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const items = segments.filter((s) => s.value > 0);
  const total = items.reduce((a, s) => a + s.value, 0);
  const gap = items.length > 1 ? 4 : 0;
  let offset = 0;

  /** The slice under a point of the chart's square; null in the middle and outside the ring. */
  const sliceAt = (x: number, y: number): string | null => {
    const dx = x - size / 2;
    const dy = y - size / 2;
    if (Math.abs(Math.hypot(dx, dy) - r) > stroke / 2 + HIT_SLOP) return null;
    // Slices go clockwise from the top.
    let left = ((Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1) * total;
    for (const s of items) {
      if (left < s.value) return s.id ?? null;
      left -= s.value;
    }
    return null;
  };

  const box = { width: size, height: size, alignItems: 'center', justifyContent: 'center' } as const;
  const content = (
    <>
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
    </>
  );
  if (!setMark) return <View style={box}>{content}</View>;
  if (Platform.OS !== 'web')
    return (
      <Pressable
        style={box}
        onPress={(e) => {
          const id = sliceAt(e.nativeEvent.locationX, e.nativeEvent.locationY);
          setMark((m) => (m === id ? null : id));
        }}
      >
        {/* Touches go to the square itself, so the coordinates are always relative to it. */}
        <View pointerEvents="none" style={box}>{content}</View>
      </Pressable>
    );
  const follow = (e: PointerEvent<HTMLElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    setMark(sliceAt(e.clientX - b.left, e.clientY - b.top));
  };
  const web = {
    onPointerMove: follow,
    onPointerDown: follow,
    // A finger leaves as soon as it is lifted: keep the slice marked then.
    onPointerLeave: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'touch') setMark(null);
    },
  };
  return <View style={box} {...(web as object)}>{content}</View>;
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
