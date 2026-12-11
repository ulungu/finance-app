import { View } from 'react-native';

import { ThemedText } from '@/components';
import { formatMoney } from '@/domain/money';
import type { Bucket } from '@/domain/overview';
import { useTheme } from '@/theme';

/** Stacked bar chart: one bar per bucket, split by category color. */
export function BarChart({
  buckets,
  colorOf,
  height: HEIGHT = 140,
  mask = (text: string) => text,
}: {
  buckets: Bucket[];
  colorOf: (categoryId: string) => string;
  height?: number;
  /** Hides the scale label (incomes while the lock is closed). */
  mask?: (text: string) => string;
}) {
  const theme = useTheme();
  const max = Math.max(...buckets.map((b) => b.total), 1);
  const gap = buckets.length > 20 ? 1 : 3;
  const mid = Math.floor(buckets.length / 2);

  return (
    <View>
      <View style={{ height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap }}>
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, borderTopWidth: 1, borderColor: theme.colors.border }} />
        <View style={{ position: 'absolute', top: HEIGHT / 2, left: 0, right: 0, borderTopWidth: 1, borderColor: theme.colors.border }} />
        <ThemedText variant="caption" style={{ position: 'absolute', top: 2, right: 0, fontSize: 10 }}>
          {mask(formatMoney(max))}
        </ThemedText>
        {buckets.map((b, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: (b.total / max) * HEIGHT,
              borderTopLeftRadius: 3,
              borderTopRightRadius: 3,
              overflow: 'hidden',
              flexDirection: 'column-reverse',
            }}
          >
            {b.parts.map((p) => (
              <View key={p.categoryId} style={{ height: `${(p.value / b.total) * 100}%`, backgroundColor: colorOf(p.categoryId) }} />
            ))}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: theme.spacing.xs }}>
        <ThemedText variant="caption">{buckets[0]?.label}</ThemedText>
        <ThemedText variant="caption">{buckets[mid]?.label}</ThemedText>
        <ThemedText variant="caption">{buckets.at(-1)?.label}</ThemedText>
      </View>
    </View>
  );
}
