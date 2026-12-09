import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ThemedText } from '@/components';
import type { CurrencyCode } from '@/domain/currency';
import { formatMoneyWhole, type Minor } from '@/domain/money';
import { addDays } from '@/domain/period';
import { fmt, t } from '@/i18n';
import { useTheme } from '@/theme';
import { HoverNote, MONTHS_SHORT, Panel, useWidth } from './Panel';

const GAP = 4;
const LABELS = 30;
const DAY_NAMES = ['Пн', '', 'Ср', '', 'Пт', '', 'Вс'];
const OPACITY = [0, 0.28, 0.5, 0.75, 1];

/** Monday of the week that contains `iso`. */
function weekStart(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const shift = (new Date(y, m - 1, d).getDay() + 6) % 7;
  return addDays(iso, -shift);
}

/** Level 1–4 by quartiles of the days with spending, so one huge day does not flatten the rest. */
function levels(values: Minor[]): (v: Minor) => number {
  const sorted = values.filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  return (v) => (v <= 0 ? 0 : 1 + cuts.filter((c) => v > c).length);
}

function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' });
}

/** Spending per day for the last year: weeks are columns, darker cells mean more spent. */
export function SpendCalendar({ daily, end, weeks, main }: { daily: Map<string, Minor>; end: string; weeks: number; main: CurrencyCode }) {
  const theme = useTheme();
  const [w, onLayout] = useWidth();
  const [hover, setHover] = useState<string | null>(null);
  const cell = 20;
  const fit = Math.max(8, Math.floor((w - LABELS + GAP) / (cell + GAP)));
  const shown = Math.min(weeks, fit);
  const size = w > 0 ? Math.min(28, Math.floor((w - LABELS + GAP) / shown) - GAP) : cell;
  const first = addDays(weekStart(end), -(shown - 1) * 7);
  const level = levels([...daily.values()]);

  const cols = Array.from({ length: shown }, (_, wi) => Array.from({ length: 7 }, (__, di) => addDays(first, wi * 7 + di)));

  return (
    <Panel
      title={t.overview.dash.calendar}
      note={
        <HoverNote
          fallback={t.overview.dash.calendarNote}
          text={hover ? fmt(t.overview.dash.calendarHover, { day: dayLabel(hover), amount: formatMoneyWhole(daily.get(hover) ?? 0, main) }) : null}
        />
      }
    >
      <View onLayout={onLayout} style={{ flexDirection: 'row' }}>
        <View style={{ width: LABELS, gap: GAP }}>
          {DAY_NAMES.map((d, i) => (
            <ThemedText key={i} variant="caption" style={{ height: size, lineHeight: size, fontSize: 11 }}>{d}</ThemedText>
          ))}
        </View>
        {w > 0 && (
          <View style={{ flexDirection: 'row', gap: GAP }}>
            {cols.map((days, wi) => {
              return (
                <View key={wi} style={{ gap: GAP }}>
                  {days.map((d) => {
                    if (d > end) return <View key={d} style={{ width: size, height: size }} />;
                    const lv = level(daily.get(d) ?? 0);
                    return (
                      <Pressable
                        key={d}
                        onHoverIn={() => setHover(d)}
                        onHoverOut={() => setHover((h) => (h === d ? null : h))}
                        onPressIn={() => setHover(d)}
                        accessibilityLabel={`${dayLabel(d)}: ${formatMoneyWhole(daily.get(d) ?? 0, main)}`}
                        style={{ width: size, height: size, borderRadius: Math.min(5, size / 4), backgroundColor: lv ? theme.colors.primary : theme.colors.surface2, opacity: lv ? OPACITY[lv] : 1 }}
                      />
                    );
                  })}
                </View>
              );
            })}
          </View>
        )}
      </View>
      <View style={{ height: 14, marginTop: -6, marginLeft: LABELS }}>
        {cols.map((days, wi) => {
          const first1 = days.find((d) => d.endsWith('-01') && d <= end);
          return first1 ? (
            <ThemedText key={wi} variant="caption" style={{ position: 'absolute', left: wi * (size + GAP), top: 0, fontSize: 11 }}>
              {MONTHS_SHORT[Number(first1.slice(5, 7)) - 1]}
            </ThemedText>
          ) : null;
        })}
      </View>
    </Panel>
  );
}
