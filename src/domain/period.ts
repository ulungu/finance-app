/** Period selected in the shared header; used by Categories, Transactions, Budget, Overview. */
export type PeriodKind = 'day' | 'week' | 'month' | 'year' | 'all' | 'range';

export interface Period {
  kind: PeriodKind;
  /** Inclusive start, ISO date YYYY-MM-DD. Null for "all time". */
  from: string | null;
  /** Inclusive end, ISO date YYYY-MM-DD. Null for "all time". */
  to: string | null;
}

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Builds a period of the given kind that contains `anchor`. Week starts on Monday. */
export function periodContaining(kind: Exclude<PeriodKind, 'range'>, anchor = new Date()): Period {
  const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  switch (kind) {
    case 'day':
      return { kind, from: toIsoDate(d), to: toIsoDate(d) };
    case 'week': {
      const shift = (d.getDay() + 6) % 7;
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - shift);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
      return { kind, from: toIsoDate(start), to: toIsoDate(end) };
    }
    case 'month':
      return {
        kind,
        from: toIsoDate(new Date(d.getFullYear(), d.getMonth(), 1)),
        to: toIsoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
      };
    case 'year':
      return {
        kind,
        from: toIsoDate(new Date(d.getFullYear(), 0, 1)),
        to: toIsoDate(new Date(d.getFullYear(), 11, 31)),
      };
    case 'all':
      return { kind, from: null, to: null };
  }
}

/** Moves the period one step back (-1) or forward (+1). Ranges and "all" do not shift. */
export function shiftPeriod(period: Period, step: -1 | 1): Period {
  if (period.kind === 'all' || period.kind === 'range' || !period.from) return period;
  const [y, m, d] = period.from.split('-').map(Number) as [number, number, number];
  const anchor = new Date(y, m - 1, d);
  switch (period.kind) {
    case 'day':
      anchor.setDate(anchor.getDate() + step);
      break;
    case 'week':
      anchor.setDate(anchor.getDate() + 7 * step);
      break;
    case 'month':
      anchor.setMonth(anchor.getMonth() + step);
      break;
    case 'year':
      anchor.setFullYear(anchor.getFullYear() + step);
      break;
  }
  return periodContaining(period.kind, anchor);
}
