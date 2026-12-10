import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { calendarMonthOf, monthGrid, monthTitle, shiftMonth, WEEKDAYS_SHORT } from '@/domain/calendar';
import { addDays, toIsoDate } from '@/domain/period';
import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { AdaptiveSheet, type Anchor } from './Popover';
import { ThemedText } from './ThemedText';

/**
 * Month calendar (Mon-first, Russian names) with «Сегодня» / «Вчера».
 * Web: ← → ↑ ↓ move, PageUp/PageDown change the month, Enter picks.
 */
export function CalendarMonth({ value, onPick, cell = 36 }: { value: string; onPick: (iso: string) => void; cell?: number }) {
  const theme = useTheme();
  const today = toIsoDate(new Date());
  const [focus, setFocus] = useState(value);
  const [month, setMonth] = useState(calendarMonthOf(value));
  const ref = useRef({ focus, onPick });
  useEffect(() => {
    ref.current = { focus, onPick };
  });

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const go = (next: string) => {
      setFocus(next);
      setMonth(calendarMonthOf(next));
    };
    const listener = (e: KeyboardEvent) => {
      const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      const cur = ref.current.focus;
      if (e.key in steps) go(addDays(cur, steps[e.key]!));
      else if (e.key === 'PageUp' || e.key === 'PageDown') {
        const [y, m, d] = cur.split('-').map(Number) as [number, number, number];
        go(toIsoDate(new Date(y, m - 1 + (e.key === 'PageUp' ? -1 : 1), Math.min(d, 28))));
      } else if (e.key === 'Enter') ref.current.onPick(cur);
      else if (e.key === 'Escape') return; // the popover closes itself
      else {
        // Keep the calculator underneath quiet while the calendar is open.
        e.stopImmediatePropagation();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, []);

  const weeks = monthGrid(month);
  const quick = (label: string, iso: string) => (
    <Pressable
      onPress={() => onPick(iso)}
      accessibilityRole="button"
      style={({ hovered }) => ({
        flex: 1,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: value === iso ? theme.colors.primarySoft : hovered ? theme.colors.surface2 : theme.colors.background,
      })}
    >
      <ThemedText style={{ fontSize: 14, fontWeight: '500', color: theme.colors.primaryInk }}>{label}</ThemedText>
    </Pressable>
  );
  const arrow = (icon: 'chevron-left' | 'chevron-right', step: number, label: string) => (
    <Pressable
      onPress={() => setMonth((m) => shiftMonth(m, step))}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ hovered }) => ({ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? theme.colors.surface2 : 'transparent' })}
    >
      <MaterialCommunityIcons name={icon} size={22} color={theme.colors.text} />
    </Pressable>
  );

  return (
    <View style={{ gap: 8 }}>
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
              const focused = Platform.OS === 'web' && d === focus && !selected;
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
                    height: cell,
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
  );
}

/** Date picker: a calendar popover under the field on the web, a calendar in a bottom sheet on the phone. */
export function DatePickerSheet({
  visible,
  value,
  anchor,
  title,
  onPick,
  onClose,
}: {
  visible: boolean;
  value: string;
  anchor?: Anchor | null;
  title?: string;
  onPick: (iso: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  if (!visible) return null;
  const web = Platform.OS === 'web';
  return (
    <AdaptiveSheet anchor={anchor} webWidth={300} onClose={onClose}>
      <View style={{ padding: web ? 12 : theme.spacing.lg, paddingTop: web ? 12 : 4, gap: 8 }}>
        {!web && title ? <ThemedText variant="title" style={{ fontSize: 20, marginBottom: 4 }}>{title}</ThemedText> : null}
        <CalendarMonth value={value} onPick={onPick} cell={web ? 36 : 42} />
      </View>
    </AdaptiveSheet>
  );
}
