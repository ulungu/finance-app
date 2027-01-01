import type { ImportData, ProblemOperation } from '@/domain/import1money';
import { NEW_CATEGORY } from '@/domain/import1moneyPlan';
import type { CurrencyCode } from '@/domain/currency';
import { fmt, t } from '@/i18n';
import { signed } from './words';

const tt = t.import1m;
type Known = ProblemOperation['known'];

export const accountName = (data: ImportData, id: string | null | undefined): string => data.accounts.find((a) => a.sourceId === id)?.name ?? '';

export function categoryName(data: ImportData, id: string | null | undefined): string {
  if (id === NEW_CATEGORY.expense || id === NEW_CATEGORY.income) return tt.newCategoryName;
  return data.categories.find((c) => c.sourceId === id)?.name ?? '';
}

/** «Расход, Кафе», «Перевод на счёт «Копилка»», «Корректировка остатка». */
export function kindText(data: ImportData, o: Known): string {
  if (o.adjustment) return tt.review.adjustment;
  if (o.type === 'transfer') return fmt(tt.review.transferTo, { name: accountName(data, o.toAccountId) });
  return [o.type ? tt.review.types[o.type] : '', categoryName(data, o.categoryId)].filter(Boolean).join(', ');
}

/** «−60 PRB»; «нет суммы» when the file has none. */
export function amountText(data: ImportData, currencies: Record<string, CurrencyCode>, o: Known): string {
  if (!o.amount || o.amount < 0) return tt.review.noAmount;
  const code = data.accounts.find((a) => a.sourceId === o.accountId)?.currencyCode;
  return signed(o.amount, code == null ? undefined : currencies[code], o.type === 'expense' ? '−' : o.type === 'income' ? '+' : '');
}
