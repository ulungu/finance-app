import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ThemedText } from '@/components';
import { compact } from '@/domain/analytics';
import { formatMoneyWhole, type Minor } from '@/domain/money';
import { addDays } from '@/domain/period';
import { useTheme, withAlpha } from '@/theme';
import { Panel } from './Panel';
import { dayMonth } from './words';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

/** Monday of the week that contains `iso`. */
function weekStart(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return addDays(iso, -((new Date(y, m - 1, d).getDay() + 6) % 7));
}

/**
 * «Траты по дням» for one month as a calendar: the amount in each cell, a deeper expense colour for bigger days,
 * future days with a dashed outline and today outlined in the primary colour.
 */
export function MonthCalendar({
  daily,
  from,
  to,
  today,
  average,
  embedded = false,
}: {
  daily: Map<string, Minor>;
  from: string;
  to: string;
  today: string;
  average: Minor;
  embedded?: boolean;
}) {
  const theme = useTheme();
  const [hover, setHover] = useState<string | null>(null);
  const first = weekStart(from);
  const cells: string[] = [];
  for (let d = first; d <= to || cells.length % 7 !== 0; d = addDays(d, 1)) cells.push(d);
  let max = 1;
  for (const [d, v] of daily) if (d >= from && d <= to) max = Math.max(max, v);

  const grid = (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {WEEKDAYS.map((d) => (
          <ThemedText key={d} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: theme.colors.textMuted }}>{d}</ThemedText>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, wi) => (
        <View key={wi} style={{ flexDirection: 'row', gap: 6 }}>
          {cells.slice(wi * 7, wi * 7 + 7).map((d) => {
            const inMonth = d >= from && d <= to;
            const v = daily.get(d) ?? 0;
            const future = d > today;
            const alpha = v > 0 ? 0.12 + (v / max) * 0.6 : 0;
            const strong = alpha > 0.45;
            return (
              <Pressable
                key={d}
                disabled={!inMonth}
                onHoverIn={() => setHover(d)}
                onHoverOut={() => setHover((h) => (h === d ? null : h))}
                onPressIn={() => setHover(d)}
                accessibilityLabel={inMonth ? `${dayMonth(d)}: ${formatMoneyWhole(v)}` : undefined}
                style={{
                  flex: 1,
                  height: embedded ? 46 : 58,
                  borderRadius: 10,
                  paddingVertical: 6,
                  paddingHorizontal: embedded ? 5 : 8,
                  justifyContent: 'space-between',
                  opacity: inMonth ? 1 : 0.35,
                  backgroundColor: inMonth && v > 0 ? withAlpha(theme.colors.expense, alpha) : inMonth && !future ? theme.colors.background : 'transparent',
                  borderWidth: inMonth && future ? 1 : d === today ? 2 : 0,
                  borderStyle: future ? 'dashed' : 'solid',
                  borderColor: d === today ? theme.colors.primary : theme.colors.grabber,
                }}
              >
                <ThemedText style={{ fontSize: 12, color: strong ? (theme.dark ? theme.colors.text : '#FFFFFF') : theme.colors.textMuted, fontVariant: ['tabular-nums'] }}>
                  {String(Number(d.slice(8, 10)))}
                </ThemedText>
                {inMonth && v > 0 && (
                  <ThemedText numberOfLines={1} style={{ fontSize: embedded ? 11 : 13, fontWeight: '600', color: strong ? (theme.dark ? theme.colors.text : '#FFFFFF') : theme.colors.text, fontVariant: ['tabular-nums'] }}>
                    {embedded ? compact(v) : formatMoneyWhole(v)}
                  </ThemedText>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );

  const note = hover ? `${dayMonth(hover)}: ${formatMoneyWhole(daily.get(hover) ?? 0)}` : `в среднем ${formatMoneyWhole(average)} в день`;
  if (embedded)
    return (
      <View style={{ gap: 8 }}>
        <ThemedText style={{ fontSize: 12, color: theme.colors.textMuted }}>{note}</ThemedText>
        {grid}
      </View>
    );
  return (
    <Panel title="Траты по дням" note={note} style={{ flex: 1 }}>
      {grid}
    </Panel>
  );
}
