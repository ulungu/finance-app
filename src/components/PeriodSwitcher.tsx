import { useState, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { formatRuDate, parseRuDate } from '@/domain/debts';
import { humanDate, periodContaining, shiftPeriod, type Period } from '@/domain/period';
import { t } from '@/i18n';
import { useFilters } from '@/state/FiltersProvider';
import { useTheme } from '@/theme';
import { Button } from './Button';
import { FormField } from './FormField';
import { ListRow } from './ListRow';
import { IconBadge } from './IconBadge';
import { LineIcon } from './LineIcon';
import { AdaptiveSheet, anchorOf, type Anchor } from './Popover';
import { SquareIconButton } from './TopBar';
import { ThemedText } from './ThemedText';

function short(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}.${m}`;
}

export function periodLabel(p: Period): string {
  if (p.kind === 'all' || !p.from || !p.to) return t.period.all;
  switch (p.kind) {
    case 'day':
      return humanDate(p.from);
    case 'month': {
      const [y, m] = p.from.split('-').map(Number) as [number, number];
      const s = new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(/\s*г\.?$/, '');
      return s.charAt(0).toUpperCase() + s.slice(1);
    }
    case 'year':
      return p.from.slice(0, 4);
    case 'week':
      return `${short(p.from)} — ${short(p.to)}`;
    case 'range':
      return `${formatRuDate(p.from)} — ${formatRuDate(p.to)}`;
  }
}

function PeriodSheet({ value, anchor, onPick, onClose }: { value: Period; anchor: Anchor | null; onPick: (p: Period) => void; onClose: () => void }) {
  const theme = useTheme();
  const web = Platform.OS === 'web';
  const [from, setFrom] = useState(formatRuDate(value.from));
  const [to, setTo] = useState(formatRuDate(value.to));
  const [error, setError] = useState(false);

  const options: { label: string; icon: string; period: () => Period }[] = [
    { label: t.period.today, icon: 'calendar-today', period: () => periodContaining('day') },
    { label: t.period.week, icon: 'calendar-week', period: () => periodContaining('week') },
    { label: t.period.month, icon: 'calendar-month', period: () => periodContaining('month') },
    { label: t.period.year, icon: 'calendar-blank-multiple', period: () => periodContaining('year') },
    { label: t.period.all, icon: 'infinity', period: () => periodContaining('all') },
  ];

  function applyRange() {
    const a = parseRuDate(from);
    const b = parseRuDate(to);
    if (!a || !b || a > b) return setError(true);
    onPick({ kind: 'range', from: a, to: b });
  }

  return (
    <AdaptiveSheet anchor={anchor} webWidth={340} webMaxHeight={560} onClose={onClose}>
      <View style={{ paddingBottom: web ? theme.spacing.md : 0 }}>
        <ThemedText variant="title" style={{ fontSize: web ? 16 : 20, padding: theme.spacing.lg, paddingTop: web ? 14 : 8, paddingBottom: web ? 6 : theme.spacing.lg }}>
          {t.period.title}
        </ThemedText>
        {options.map((o) => (
          <ListRow
            key={o.label}
            left={<IconBadge icon={o.icon} color={theme.colors.primary} size={32} />}
            title={o.label}
            onPress={() => onPick(o.period())}
          />
        ))}
        <View style={{ padding: theme.spacing.lg, paddingBottom: 0 }}>
          <ThemedText variant="caption" style={{ marginBottom: theme.spacing.sm }}>{t.period.range}</ThemedText>
          <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
            <View style={{ flex: 1 }}>
              <FormField label={t.period.from} value={from} onChangeText={(v) => { setFrom(v); setError(false); }} placeholder="01.12.2026" keyboardType="numbers-and-punctuation" />
            </View>
            <View style={{ flex: 1 }}>
              <FormField label={t.period.to} value={to} onChangeText={(v) => { setTo(v); setError(false); }} placeholder="31.12.2026" keyboardType="numbers-and-punctuation" />
            </View>
          </View>
          {error && <ThemedText style={{ color: theme.colors.expense, marginBottom: theme.spacing.sm }}>{t.period.rangeInvalid}</ThemedText>}
          <Button title={t.period.apply} onPress={applyRange} />
        </View>
      </View>
    </AdaptiveSheet>
  );
}

/**
 * Period row (style Б): «Декабрь 2026 ▾» on the left opens the picker, ‹ › on the right shift the period.
 * `extra` goes before the arrows (the feed puts its search button there).
 */
export function PeriodSwitcher({ extra, compact = false }: { extra?: ReactNode; compact?: boolean }) {
  const theme = useTheme();
  const { period, setPeriod } = useFilters();
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const canShift = period.kind !== 'all' && period.kind !== 'range';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: compact ? 0 : 6, paddingBottom: compact ? 0 : 10 }}>
      <Pressable
        onPress={(e) => {
          setAnchor(anchorOf(e));
          setOpen(true);
        }}
        accessibilityRole="button"
        style={{ height: 40, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 6 }}
      >
        <ThemedText style={{ fontWeight: '600', fontSize: 17 }}>{periodLabel(period)}</ThemedText>
        <LineIcon name="chevronDown" size={16} strokeWidth={2} color={theme.colors.text} />
      </Pressable>
      <View style={{ flex: 1 }} />
      {extra}
      <SquareIconButton icon="chevronLeft" label="Предыдущий период" disabled={!canShift} onPress={() => setPeriod(shiftPeriod(period, -1))} />
      <SquareIconButton icon="chevronRight" label="Следующий период" disabled={!canShift} onPress={() => setPeriod(shiftPeriod(period, 1))} />
      {open && (
        <PeriodSheet
          value={period}
          anchor={anchor}
          onClose={() => setOpen(false)}
          onPick={(p) => {
            setPeriod(p);
            setOpen(false);
          }}
        />
      )}
    </View>
  );
}
