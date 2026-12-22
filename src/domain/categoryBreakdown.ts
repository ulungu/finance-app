import type { CurrencyCode } from './currency';
import type { Minor } from './money';
import { convert, type RateTable } from './rates';

/** Operations of one category grouped by subcategory and currency, as aggregated by the repository. */
export interface BreakdownRow {
  subcategoryId: string | null;
  currency: CurrencyCode;
  total: Minor;
  count: number;
}

export interface CategoryBreakdown {
  count: number;
  total: Minor;
  /** Biggest first; id null = operations without a subcategory (or whose subcategory was deleted). */
  parts: { id: string | null; value: Minor; share: number }[];
}

/** Whole percent of `part` in `whole`; anything above zero is at least 1 %. */
export function sharePercent(part: Minor, whole: Minor): number {
  return whole > 0 && part > 0 ? Math.max(1, Math.round((part / whole) * 100)) : 0;
}

/**
 * What the category sheet shows: the number of operations, the total and its split by subcategories.
 * `parts` is empty when no operation has a known subcategory: a single «без подкатегории» row would say nothing.
 */
export function categoryBreakdown(
  rows: BreakdownRow[],
  knownSubs: ReadonlySet<string>,
  main: CurrencyCode,
  rates: RateTable,
): CategoryBreakdown {
  const bySub = new Map<string | null, Minor>();
  let count = 0;
  let total = 0;
  for (const r of rows) {
    const value = convert(rates, r.total, r.currency, main) ?? 0;
    const id = r.subcategoryId && knownSubs.has(r.subcategoryId) ? r.subcategoryId : null;
    bySub.set(id, (bySub.get(id) ?? 0) + value);
    count += r.count;
    total += value;
  }
  const parts = [...bySub.entries()]
    .filter(([, value]) => value > 0)
    .map(([id, value]) => ({ id, value, share: sharePercent(value, total) }))
    .sort((a, b) => b.value - a.value);
  return { count, total, parts: parts.some((p) => p.id !== null) ? parts : [] };
}

/** «1 операция», «2 операции», «5 операций». */
export function operationsWord(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'операция';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'операции';
  return 'операций';
}
