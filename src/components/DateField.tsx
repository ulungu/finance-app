import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { toIsoDate } from '@/domain/period';
import { t } from '@/i18n';
import { useTheme } from '@/theme';
import { DatePickerSheet } from './DatePicker';
import { anchorOf, type Anchor } from './Popover';
import { ThemedText } from './ThemedText';

/** «5 декабря 2026». */
function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.?$/, '');
}

/**
 * Optional date as a form field: a tap opens the calendar (popover under the field on the web,
 * a sheet on the phone); ✕ clears it.
 */
export function DateField({ label, value, onChange }: { label: string; value: string | null; onChange: (iso: string | null) => void }) {
  const theme = useTheme();
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: theme.spacing.xs, marginBottom: theme.spacing.md }}>
      <ThemedText variant="caption">{label}</ThemedText>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.md,
          borderWidth: 1,
          borderColor: theme.colors.border,
        }}
      >
        <Pressable
          onPress={(e) => {
            setAnchor(anchorOf(e));
            setOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={label}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.md }}
        >
          <MaterialCommunityIcons name="calendar-blank-outline" size={18} color={theme.colors.textMuted} />
          <ThemedText style={{ fontSize: theme.fontSize.md, color: value ? theme.colors.text : theme.colors.textMuted }}>
            {value ? longDate(value) : t.dateField.none}
          </ThemedText>
        </Pressable>
        {value ? (
          <Pressable onPress={() => onChange(null)} accessibilityRole="button" accessibilityLabel={t.dateField.clear} hitSlop={6} style={{ padding: theme.spacing.md }}>
            <MaterialCommunityIcons name="close" size={18} color={theme.colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <DatePickerSheet
        visible={open}
        value={value ?? toIsoDate(new Date())}
        anchor={anchor}
        title={label}
        onClose={() => setOpen(false)}
        onPick={(iso) => {
          onChange(iso);
          setOpen(false);
        }}
      />
    </View>
  );
}
