import { View } from 'react-native';

import { ChipGroup, ThemedText } from '@/components';
import type { CurrencyCode } from '@/domain/currency';
import { formatMoney, type Minor } from '@/domain/money';
import { useDbQuery } from '@/hooks';
import { fmt, t } from '@/i18n';
import { categoriesRepository } from '@/repositories/categories';
import { useTheme } from '@/theme';

const a = t.accounts.actions;

/** How a balance correction is written: a plain fix (not in analytics) or an expense/income in a category. */
export interface AdjustmentMode {
  record: boolean;
  categoryId: string | null;
}

export const FIX_ONLY: AdjustmentMode = { record: false, categoryId: null };

/**
 * Asked every time the balance is corrected by hand: «Просто поправить остаток» (default)
 * or «Записать расходом / доходом» with a category (expense when the balance goes down, income when up).
 */
export function AdjustmentChoice({
  delta,
  currency,
  value,
  onChange,
  error,
}: {
  delta: Minor;
  currency: CurrencyCode;
  value: AdjustmentMode;
  onChange: (m: AdjustmentMode) => void;
  error?: boolean;
}) {
  const theme = useTheme();
  const kind = delta > 0 ? 'income' : 'expense';
  const { data: cats } = useDbQuery(() => categoriesRepository.listTopLevel(kind), [kind]);
  if (delta === 0) return null;
  const diff = (delta > 0 ? '+' : '−') + formatMoney(Math.abs(delta), currency);
  return (
    <View style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.md }}>
      <ThemedText variant="caption">{fmt(a.adjustHow, { diff })}</ThemedText>
      <ChipGroup
        options={[
          { value: 'fix', label: a.adjustFix },
          { value: 'record', label: delta > 0 ? a.adjustRecordIncome : a.adjustRecordExpense },
        ]}
        value={value.record ? 'record' : 'fix'}
        onChange={(v) => onChange({ record: v === 'record', categoryId: v === 'record' ? value.categoryId : null })}
      />
      {value.record ? (
        <>
          <ThemedText variant="caption">{a.adjustCategory}</ThemedText>
          <ChipGroup
            options={(cats ?? []).map((c) => ({ value: c.id, label: c.name }))}
            value={value.categoryId ?? ''}
            onChange={(id) => onChange({ record: true, categoryId: id })}
          />
          {error && <ThemedText style={{ color: theme.colors.expense, fontSize: theme.fontSize.sm }}>{a.adjustNeedCategory}</ThemedText>}
        </>
      ) : (
        <ThemedText variant="caption">{a.adjustFixHint}</ThemedText>
      )}
    </View>
  );
}

/** Extra argument for accountsRepository.adjustBalance, or undefined for a plain fix. */
export function adjustmentRecord(m: AdjustmentMode): { categoryId: string; note: string } | undefined {
  return m.record && m.categoryId ? { categoryId: m.categoryId, note: a.adjustNote } : undefined;
}
