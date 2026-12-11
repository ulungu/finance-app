import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMoneyMask } from '@/state/LockProvider';
import { Pressable, View } from 'react-native';

import { ThemedText } from '@/components';
import { dayMonth } from '@/domain/calendar';
import { formatMoney } from '@/domain/money';
import { toIsoDate } from '@/domain/period';
import { dueDate, dueDrafts } from '@/domain/regular';
import { useDbQuery } from '@/hooks';
import { fmt, t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { categoriesRepository } from '@/repositories/categories';
import { useTheme, withAlpha } from '@/theme';
import { regularActions, useRegular } from './useRegular';

const r = t.calendar.regular;

/** Top of «Операции»: regular payments due by today that are not written yet, with «Подтвердить» / «Пропустить». */
export function RegularDrafts() {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const today = toIsoDate(new Date());
  const { payments, handled } = useRegular();
  const { data: accounts } = useDbQuery(() => accountsRepository.listWithBalances());
  const { data: categories } = useDbQuery(() => categoriesRepository.listAll());
  const drafts = dueDrafts(payments, handled, today);
  if (drafts.length === 0 || !accounts) return null;

  return (
    <View style={{ backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, paddingVertical: 10, paddingHorizontal: 16, marginBottom: 12, gap: 2 }}>
      <ThemedText variant="caption" style={{ fontSize: 12, marginBottom: 4 }}>{r.draftTitle}</ThemedText>
      {drafts.map((p) => {
        const acc = accounts.find((a) => a.id === p.accountId);
        const cat = categories?.find((c) => c.id === p.categoryId);
        const color = p.type === 'income' ? theme.colors.income : theme.colors.expense;
        const date = dueDate(p, today.slice(0, 7));
        return (
          <View
            key={p.id}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: theme.colors.border, paddingHorizontal: 10, marginBottom: 4 }}
          >
            <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(color, 0.14) }}>
              <MaterialCommunityIcons name="calendar-sync-outline" size={18} color={color} />
            </View>
            <ThemedText numberOfLines={1} style={{ flex: 1, minWidth: 110, fontSize: 15, fontWeight: '500' }}>{p.name}</ThemedText>
            <ThemedText numberOfLines={1} style={{ flex: 1.2, minWidth: 100, fontSize: 14, color: theme.colors.textMuted }}>
              {[cat?.name, date === today ? null : fmt(r.draftDue, { date: dayMonth(date) })].filter(Boolean).join(' · ')}
            </ThemedText>
            <ThemedText numberOfLines={1} style={{ width: 90, fontSize: 14, color: theme.colors.textMuted }}>{acc?.name ?? ''}</ThemedText>
            <ThemedText numberOfLines={1} style={{ width: 110, textAlign: 'right', fontSize: 15, fontWeight: '600', color }}>
              {mask((p.type === 'income' ? '+' : '−') + formatMoney(p.amount, acc?.currency), p.type === 'income')}
            </ThemedText>
            <Pressable
              onPress={() => void regularActions.confirm(p, today)}
              accessibilityRole="button"
              style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center', backgroundColor: theme.colors.primary }}
            >
              <ThemedText style={{ fontSize: 13, fontWeight: '600', color: theme.colors.onPrimary }}>{r.confirm}</ThemedText>
            </Pressable>
            <Pressable
              onPress={() => void regularActions.skip(p, today)}
              accessibilityRole="button"
              style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center', backgroundColor: theme.colors.background }}
            >
              <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{r.skip}</ThemedText>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
