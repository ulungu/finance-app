import type { ComponentProps } from 'react';

import { AmountSheet } from '@/components';
import { fmt, t } from '@/i18n';

/** Bottom sheet with the calculator keypad for a monthly amount. */
export function BudgetSheet(props: Omit<ComponentProps<typeof AmountSheet>, 'hint'>) {
  return <AmountSheet {...props} hint={fmt(t.budget.sheetHint, { currency: props.currency })} />;
}
