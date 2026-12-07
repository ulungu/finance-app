import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatRuDate, parseRuDate } from '@/domain/debts';
import { humanDate, periodContaining, shiftPeriod, type Period } from '@/domain/period';
import { t } from '@/i18n';
import { useFilters } from '@/state/FiltersProvider';
import { useTheme } from '@/theme';
import { Button } from './Button';
import { FormField } from './FormField';
import { ListRow } from './ListRow';
import { IconBadge } from './IconBadge';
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
      const s = new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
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

function PeriodSheet({ value, onPick, onClose }: { value: Period; onPick: (p: Period) => void; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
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
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={onClose} />
      <View
        style={{
          backgroundColor: theme.colors.background,
          borderTopLeftRadius: theme.radius.lg,
          borderTopRightRadius: theme.radius.lg,
          paddingBottom: insets.bottom + theme.spacing.md,
        }}
      >
        <ThemedText variant="title" style={{ textAlign: 'center', padding: theme.spacing.lg }}>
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
    </Modal>
  );
}

/** « [📅 period ▾] » row: double chevrons shift the period, the chip opens the picker (prototype `.per`). */
export function PeriodSwitcher() {
  const theme = useTheme();
  const { period, setPeriod } = useFilters();
  const [open, setOpen] = useState(false);
  const canShift = period.kind !== 'all' && period.kind !== 'range';
  const arrow = {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    opacity: canShift ? 1 : 0.3,
  };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 4,
        marginBottom: theme.spacing.sm,
      }}
    >
      <Pressable style={arrow} disabled={!canShift} onPress={() => setPeriod(shiftPeriod(period, -1))}>
        <MaterialCommunityIcons name="chevron-double-left" size={24} color={theme.colors.textMuted} />
      </Pressable>
      <Pressable
        onPress={() => setOpen(true)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          height: 44,
          paddingHorizontal: 18,
          borderRadius: 22,
          backgroundColor: theme.colors.primarySoft,
        }}
      >
        <MaterialCommunityIcons name="calendar-blank-outline" size={18} color={theme.colors.primaryInk} />
        <ThemedText style={{ fontWeight: '600', color: theme.colors.primaryInk }}>{periodLabel(period)}</ThemedText>
        <MaterialCommunityIcons name="chevron-down" size={18} color={theme.colors.primaryInk} />
      </Pressable>
      <Pressable style={arrow} disabled={!canShift} onPress={() => setPeriod(shiftPeriod(period, 1))}>
        <MaterialCommunityIcons name="chevron-double-right" size={24} color={theme.colors.textMuted} />
      </Pressable>
      {open && (
        <PeriodSheet
          value={period}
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
