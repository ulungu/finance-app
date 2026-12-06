import { Pressable, View } from 'react-native';

import { shiftPeriod, type Period } from '@/domain/period';
import { t } from '@/i18n';
import { useFilters } from '@/state/FiltersProvider';
import { useTheme } from '@/theme';
import { ThemedText } from './ThemedText';

function label(p: Period): string {
  if (p.kind === 'all') return t.period.all;
  if (p.kind === 'month' && p.from) {
    const [y, m] = p.from.split('-').map(Number) as [number, number];
    return new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  }
  return p.from === p.to ? (p.from ?? '') : `${p.from} — ${p.to}`;
}

/** ‹ period › control. TODO: tapping the label opens the period picker (day/week/month/year/all/range). */
export function PeriodSwitcher() {
  const theme = useTheme();
  const { period, setPeriod } = useFilters();
  const arrow = { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      <Pressable style={arrow} onPress={() => setPeriod(shiftPeriod(period, -1))}>
        <ThemedText>‹</ThemedText>
      </Pressable>
      <ThemedText>{label(period)}</ThemedText>
      <Pressable style={arrow} onPress={() => setPeriod(shiftPeriod(period, 1))}>
        <ThemedText>›</ThemedText>
      </Pressable>
    </View>
  );
}
