import { useMemo, useState } from 'react';
import { Platform, Pressable, View, type TextStyle } from 'react-native';

import { sumInCurrency } from '@/domain/accounts';
import { CURRENCY_INFO } from '@/domain/currency';
import { formatMoney, formatNumber, toMajor } from '@/domain/money';
import { useDbQuery, useMainCurrency, useRates } from '@/hooks';
import { t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { useFilters } from '@/state/FiltersProvider';
import { useLock } from '@/state/LockProvider';
import { useTheme } from '@/theme';
import { withAlpha } from '@/theme/colors';
import { PickerSheet } from './PickerSheet';
import { LineIcon } from './LineIcon';
import { ThemedText } from './ThemedText';

const ALL = '__all__';

/** Stand-in digits drawn blurred while the amount is hidden: the real number is never rendered, so even a failed blur shows nothing. */
const HIDDEN_DIGITS = '000 000';
const HIDDEN_RIGHT = '•••';

/** Blur look without native modules (works in OTA updates): CSS blur on the web, a soft text shadow on the phone. */
function blurStyle(color: string): TextStyle {
  if (Platform.OS === 'web') return { filter: 'blur(7px)', userSelect: 'none' } as TextStyle;
  return {
    color: withAlpha(color, 0.02),
    textShadowColor: withAlpha(color, 0.6),
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 14,
  };
}

/**
 * Header title: «Все счета» / selected account with its balance. Tapping the name picks the account filter.
 * The amount is blurred until tapped (so people around cannot see it); a second tap or sending the app to the background hides it again.
 */
export function AccountHeader({ inline = false }: { inline?: boolean }) {
  const theme = useTheme();
  const main = useMainCurrency();
  const rates = useRates();
  const { accountId, setAccountId } = useFilters();
  const { amountsHidden: hidden, setAmountsHidden } = useLock();
  const [open, setOpen] = useState(false);
  const { data: accounts } = useDbQuery(() => accountsRepository.listWithBalances());

  const active = useMemo(() => (accounts ?? []).filter((a) => !a.archived), [accounts]);
  const selected = active.find((a) => a.id === accountId) ?? null;
  const total = useMemo(
    () =>
      sumInCurrency(
        active.filter((a) => a.includeInTotal).map((a) => ({ amount: a.balance, currency: a.currency })),
        main,
        rates,
      ).total,
    [active, main, rates],
  );

  const shownAmount = selected ? selected.balance : total;
  const shownCurrency = selected ? selected.currency : main;

  return (
    <>
      <View style={inline ? { flexDirection: 'row', alignItems: 'baseline', gap: 8 } : { alignItems: 'flex-start' }}>
        <Pressable onPress={() => setOpen(true)} hitSlop={8} accessibilityRole="button">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <ThemedText numberOfLines={1} style={{ fontSize: 14, fontWeight: inline ? '400' : '500', color: theme.colors.textMuted }}>
              {selected?.name ?? t.header.allAccounts}
            </ThemedText>
            {!inline && <LineIcon name="chevronDown" size={14} strokeWidth={2.2} color={theme.colors.textMuted} />}
          </View>
        </Pressable>
        <Pressable
          onPress={() => setAmountsHidden(!hidden)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={hidden ? t.security.showAmount : t.security.hideAmount}
        >
          <ThemedText numberOfLines={1} style={{ fontSize: inline ? 22 : 28, fontWeight: '600', letterSpacing: -0.5 }}>
            {hidden ? (
              <ThemedText style={[{ fontSize: inline ? 22 : 28, fontWeight: '600', letterSpacing: -0.5 }, blurStyle(theme.colors.text)]}>
                {HIDDEN_DIGITS}
              </ThemedText>
            ) : (
              formatNumber(toMajor(shownAmount))
            )}
            <ThemedText style={{ fontSize: inline ? 14 : 16, fontWeight: '500', color: theme.colors.textMuted }}>
              {' '}{CURRENCY_INFO[shownCurrency].symbol}
            </ThemedText>
          </ThemedText>
        </Pressable>
      </View>
      <PickerSheet
        visible={open}
        title={t.header.show}
        items={[
          { id: ALL, title: t.header.allAccounts, icon: 'layers-outline', color: theme.colors.primary, right: hidden ? HIDDEN_RIGHT : formatMoney(total, main) },
          ...active.map((a) => ({ id: a.id, title: a.name, icon: a.icon, color: a.color, right: hidden ? HIDDEN_RIGHT : formatMoney(a.balance, a.currency) })),
        ]}
        onClose={() => setOpen(false)}
        onPick={(id) => {
          setAccountId(id === ALL ? null : id);
          setOpen(false);
        }}
      />
    </>
  );
}
