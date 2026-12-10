import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, View, useWindowDimensions } from 'react-native';

import { calendarMonthOf, monthGrid, monthTitle, shiftMonth, WEEKDAYS_SHORT } from '@/domain/calendar';
import { addDays, toIsoDate } from '@/domain/period';
import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

export interface Anchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

const WIDTH = 296;
const CELL = 36;

/**
 * Web: a small month calendar that pops up under the date field (Mon-first, Russian names).
 * Click a day to pick it; ← → ↑ ↓ move, PageUp/PageDown change the month, Enter picks, Esc closes.
 */
export function DatePopover({
  value,
  anchor,
  onPick,
  onClose,
}: {
  value: string;
  anchor: Anchor | null;
  onPick: (iso: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const win = useWindowDimensions();
  const today = toIsoDate(new Date());
  const [focus, setFocus] = useState(value);
  const [month, setMonth] = useState(calendarMonthOf(value));
  const ref = useRef({ focus, onPick, onClose });
  useEffect(() => {
    ref.current = { focus, onPick, onClose };
  });

  const move = (days: number) => {
    const next = addDays(ref.current.focus, days);
    setFocus(next);
    setMonth(calendarMonthOf(next));
  };
  const moveRef = useRef(move);
  useEffect(() => {
    moveRef.current = move;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const listener = (e: KeyboardEvent) => {
      const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (e.key in steps) {
        e.preventDefault();
        e.stopImmediatePropagation();
        moveRef.current(steps[e.key]!);
      } else if (e.key === 'PageUp' || e.key === 'PageDown') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const [y, m, d] = ref.current.focus.split('-').map(Number) as [number, number, number];
        const next = toIsoDate(new Date(y, m - 1 + (e.key === 'PageUp' ? -1 : 1), Math.min(d, 28)));
        setFocus(next);
        setMonth(calendarMonthOf(next));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        ref.current.onPick(ref.current.focus);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        ref.current.onClose();
      } else {
        // Keep the calculator underneath quiet while the calendar is open.
        e.stopImmediatePropagation();
      }
    };
    // Capture phase, so the calculator's window listener does not see these keys.
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, []);

  const weeks = monthGrid(month);
  const height = 120 + weeks.length * (CELL + 2);
  const left = anchor ? Math.max(8, Math.min(anchor.x + anchor.width - WIDTH, win.width - WIDTH - 8)) : (win.width - WIDTH) / 2;
  let top = anchor ? anchor.y + anchor.height + 6 : (win.height - height) / 2;
  if (anchor && top + height > win.height - 8) top = Math.max(8, anchor.y - height - 6);

  const quick = (label: string, iso: string) => (
    <Pressable
      onPress={() => onPick(iso)}
      accessibilityRole="button"
      style={({ hovered }) => ({
        flex: 1,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: value === iso ? theme.colors.primarySoft : hovered ? theme.colors.surface2 : theme.colors.background,
      })}
    >
      <ThemedText style={{ fontSize: 13, fontWeight: '500', color: theme.colors.primaryInk }}>{label}</ThemedText>
    </Pressable>
  );
  const arrow = (icon: 'chevron-left' | 'chevron-right', step: number, label: string) => (
    <Pressable
      onPress={() => setMonth((m) => shiftMonth(m, step))}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ hovered }) => ({ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? theme.colors.surface2 : 'transparent' })}
    >
      <MaterialCommunityIcons name={icon} size={20} color={theme.colors.text} />
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Pressable accessibilityLabel={t.desk.close} onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <View
        style={{
          position: 'absolute',
          left,
          top,
          width: WIDTH,
          padding: 12,
          gap: 8,
          borderRadius: 18,
          backgroundColor: theme.colors.surface,
          borderWidth: 1,
          borderColor: theme.colors.border,
          shadowColor: '#000',
          shadowOpacity: 0.2,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 8 },
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {arrow('chevron-left', -1, t.datePicker.prevMonth)}
          <ThemedText style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '600' }}>{monthTitle(month)}</ThemedText>
          {arrow('chevron-right', 1, t.datePicker.nextMonth)}
        </View>
        <View style={{ flexDirection: 'row' }}>
          {WEEKDAYS_SHORT.map((w) => (
            <ThemedText key={w} variant="caption" style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>{w}</ThemedText>
          ))}
        </View>
        <View style={{ gap: 2 }}>
          {weeks.map((week) => (
            <View key={week[0]} style={{ flexDirection: 'row' }}>
              {week.map((d) => {
                const inMonth = d.startsWith(month);
                const selected = d === value;
                const focused = d === focus && !selected;
                const isToday = d === today;
                return (
                  <Pressable
                    key={d}
                    onPress={() => onPick(d)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={d}
                    style={({ hovered }) => ({
                      flex: 1,
                      height: CELL,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: selected ? theme.colors.primary : hovered || focused ? theme.colors.surface2 : 'transparent',
                      borderWidth: isToday && !selected ? 1.5 : 0,
                      borderColor: theme.colors.primary,
                    })}
                  >
                    <ThemedText
                      style={{
                        fontSize: 14,
                        fontWeight: selected || isToday ? '600' : '400',
                        color: selected ? theme.colors.onPrimary : inMonth ? theme.colors.text : theme.colors.textMuted,
                        opacity: inMonth || selected ? 1 : 0.55,
                      }}
                    >
                      {String(Number(d.slice(8, 10)))}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {quick(t.feed.today, today)}
          {quick(t.feed.yesterday, addDays(today, -1))}
        </View>
      </View>
    </Modal>
  );
}
