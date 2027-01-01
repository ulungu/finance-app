import type { ImportData, ImportOperation } from '@/domain/import1money';
import type { ImportOptions } from '@/domain/import1moneyPlan';
import type { Minor } from '@/domain/money';

/** Months from `from` to `to` ("YYYY-MM"), both included. */
export function monthsBetween(from: string, to: string): number {
  const n = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
  return Math.max(1, n(to) - n(from) + 1);
}

/** Operations per category; a subcategory counts in its parent too. */
export function countByCategory(data: ImportData, operations: ImportOperation[]): Map<string, number> {
  const parentOf = new Map(data.categories.map((c) => [c.sourceId, c.parentId]));
  const out = new Map<string, number>();
  const add = (id: string) => out.set(id, (out.get(id) ?? 0) + 1);
  for (const o of operations) {
    if (!o.categoryId) continue;
    add(o.categoryId);
    const parent = parentOf.get(o.categoryId);
    if (parent) add(parent);
  }
  return out;
}

/** Limits in force in the last month of the file, largest first. Only those in the app's main currency are imported. */
export function lastLimits(data: ImportData, options: Pick<ImportOptions, 'currencies' | 'mainCurrency'>): { categoryId: string; limit: Minor }[] {
  const currency = new Map(data.categories.map((c) => [c.sourceId, options.currencies[c.currencyCode]]));
  const last = new Map<string, { month: string; limit: Minor }>();
  for (const b of data.budgets) {
    if (currency.get(b.categoryId) !== options.mainCurrency) continue;
    const cur = last.get(b.categoryId);
    if (!cur || b.month >= cur.month) last.set(b.categoryId, b);
  }
  return [...last.entries()]
    .filter(([, b]) => b.limit > 0)
    .map(([categoryId, b]) => ({ categoryId, limit: b.limit }))
    .sort((a, b) => b.limit - a.limit);
}
