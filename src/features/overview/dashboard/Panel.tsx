import { createContext, useContext, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { Platform, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Text as SvgText } from 'react-native-svg';

import { ThemedText } from '@/components';
import { fontFamilyFor, useTheme } from '@/theme';

export const MONTHS_SHORT = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];

/** «Янв» for "2026-01". */
export function monthShort(month: string): string {
  return MONTHS_SHORT[Number(month.slice(5, 7)) - 1] ?? month;
}

/** «Январь 2026». */
export function monthLong(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const s = new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(/\s*г\.?$/, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Set around a chart that already sits in a titled card: its Panel then draws only the note and the content. */
export const PanelEmbedded = createContext(false);

/**
 * Press handlers of a chart mark that shows its value in the header. Web: on hover (or touch).
 * App: on tap, a second tap clears it; press-in would also fire while scrolling past the chart.
 */
export function markHandlers<T>(id: T, setMark: Dispatch<SetStateAction<T | null>>) {
  if (Platform.OS !== 'web') return { onPress: () => setMark((m) => (m === id ? null : id)) };
  return {
    onHoverIn: () => setMark(id),
    onHoverOut: () => setMark((m) => (m === id ? null : m)),
    onPressIn: () => setMark(id),
  };
}

/** A dashboard card: title on the left, a note (or the hovered value) on the right. */
export function Panel({
  title,
  note,
  children,
  style,
}: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const embedded = useContext(PanelEmbedded);
  const noteNode = typeof note === 'string' ? <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>{note}</ThemedText> : note;
  if (embedded)
    return (
      <View style={{ gap: 12 }}>
        {noteNode}
        {children}
      </View>
    );
  return (
    <View style={[{ backgroundColor: theme.colors.surface, borderRadius: 18, paddingVertical: 20, paddingHorizontal: 22, gap: 12 }, style]}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, rowGap: 2 }}>
        <ThemedText role="heading" style={{ fontSize: 17, fontWeight: '600', letterSpacing: -0.2 }}>{title}</ThemedText>
        {noteNode}
      </View>
      {children}
    </View>
  );
}

/** Width of a view after layout (0 until measured). */
export function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [w, setW] = useState(0);
  return [w, (e) => setW(Math.round(e.nativeEvent.layout.width))];
}

export type LegendKind = 'box' | 'line' | 'dash';

export function Legend({ items }: { items: { color: string; label: string; kind?: LegendKind }[] }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 }}>
      {items.map((it) => (
        <View key={it.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {it.kind === 'line' ? (
            <View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: it.color }} />
          ) : it.kind === 'dash' ? (
            // Two pieces, not a dashed border: Android does not draw a dashed border on one side only.
            <View style={{ flexDirection: 'row', gap: 4 }}>
              <View style={{ width: 5, height: 2, backgroundColor: it.color }} />
              <View style={{ width: 5, height: 2, backgroundColor: it.color }} />
            </View>
          ) : (
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: it.color }} />
          )}
          <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{it.label}</ThemedText>
        </View>
      ))}
    </View>
  );
}

/** Small muted text inside an SVG chart. */
export function AxisText({
  x,
  y,
  children,
  anchor = 'start',
  color,
  weight = '400',
  size = 12,
}: {
  x: number;
  y: number;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  weight?: '400' | '600';
  size?: number;
}) {
  const theme = useTheme();
  return (
    <SvgText x={x} y={y} fontSize={size} fill={color ?? theme.colors.textMuted} textAnchor={anchor} fontFamily={fontFamilyFor(weight)}>
      {children}
    </SvgText>
  );
}

/** Text shown in a panel's header while a mark is hovered. */
export function HoverNote({ text, fallback }: { text: string | null; fallback: string }) {
  const theme = useTheme();
  return (
    <ThemedText variant="caption" style={text ? { color: theme.colors.text, fontWeight: '500' } : undefined}>
      {text ?? fallback}
    </ThemedText>
  );
}
