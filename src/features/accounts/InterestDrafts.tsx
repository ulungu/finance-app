import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useMoneyMask } from '@/state/LockProvider';
import { Pressable, View } from 'react-native';

import { ThemedText } from '@/components';
import { dayMonth } from '@/domain/calendar';
import { dueInterest, interestOnPayout } from '@/domain/interest';
import { formatMoney } from '@/domain/money';
import { toIsoDate } from '@/domain/period';
import { useDbQuery } from '@/hooks';
import { fmt, t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { useTheme, withAlpha } from '@/theme';
import { interestActions, payoutAccountOf, useInterest } from './useInterest';

const it = t.accounts.interest;

/**
 * Top of «Операции»: interest payouts due by today, with «Записать» / «Пропустить».
 * Renders nothing unless some savings account has interest set up.
 */
export function InterestDrafts() {
  const theme = useTheme();
  const { mask } = useMoneyMask();
  const today = toIsoDate(new Date());
  const { map, handled } = useInterest();
  const { data: accounts } = useDbQuery(() => accountsRepository.listWithBalances());
  if (!accounts || Object.keys(map).length === 0) return null;
  const drafts = dueInterest(map, handled, today).filter((d) => accounts.some((a) => a.id === d.accountId && !a.archived && a.type === 'savings'));
  if (drafts.length === 0) return null;

  return (
    <View style={{ backgroundColor: theme.colors.surface, borderRadius: theme.radius.card, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 12, gap: 6 }}>
      <ThemedText variant="caption" style={{ fontSize: 12 }}>{it.draftTitle}</ThemedText>
      {drafts.map((d) => {
        const acc = accounts.find((a) => a.id === d.accountId)!;
        const cfg = map[d.accountId]!;
        const amount = interestOnPayout(cfg, acc.balance, d.date);
        const target = accounts.find((a) => a.id === payoutAccountOf(cfg, acc.id));
        const color = theme.colors.income;
        return (
          <View
            key={d.accountId}
            style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 8, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: theme.colors.border, padding: 10 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexGrow: 1, flexBasis: 220 }}>
              <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(color, 0.14) }}>
                <MaterialCommunityIcons name="percent-outline" size={18} color={color} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText numberOfLines={1} style={{ fontSize: 15, fontWeight: '500' }}>{acc.name}</ThemedText>
                <ThemedText numberOfLines={1} style={{ fontSize: 13, color: theme.colors.textMuted }}>
                  {[fmt(it.draftHint, { date: dayMonth(d.date) }), target && target.id !== acc.id ? `→ ${target.name}` : null].filter(Boolean).join(' · ')}
                </ThemedText>
              </View>
              <ThemedText numberOfLines={1} style={{ fontSize: 15, fontWeight: '600', color }}>{mask('+' + formatMoney(amount, acc.currency))}</ThemedText>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginLeft: 'auto' }}>
              <Pressable
                onPress={() => void interestActions.confirm(d, acc, cfg, accounts)}
                accessibilityRole="button"
                style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center', backgroundColor: theme.colors.primary }}
              >
                <ThemedText style={{ fontSize: 13, fontWeight: '600', color: theme.colors.onPrimary }}>{it.write}</ThemedText>
              </Pressable>
              <Pressable
                onPress={() => void interestActions.skip(d)}
                accessibilityRole="button"
                style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center', backgroundColor: theme.colors.background }}
              >
                <ThemedText style={{ fontSize: 13, color: theme.colors.textMuted }}>{it.skip}</ThemedText>
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}
