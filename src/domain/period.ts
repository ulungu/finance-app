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

let monthStartDay = 1;

/** Day of month (1–28) the "month" period starts on, e.g. salary day. Applied from settings. */
export function setMonthStartDay(day: number): void {
  monthStartDay = Math.min(28, Math.max(1, Math.round(day) || 1));
}

export function getMonthStartDay(): number {
  return monthStartDay;
}

/** Start of the (possibly shifted) month containing `d`. */
function monthStart(d: Date): Date {
  const start = new Date(d.getFullYear(), d.getMonth(), monthStartDay);
  return d < start ? new Date(d.getFullYear(), d.getMonth() - 1, monthStartDay) : start;
}

/** "YYYY-MM" of the budget month an ISO date belongs to (named by the month it starts in). */
export function monthOf(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return toIsoDate(monthStart(new Date(y, m - 1, d))).slice(0, 7);
}

/** First and last ISO day of a "YYYY-MM" budget month, honouring the month start day. */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return {
    from: toIsoDate(new Date(y, m - 1, monthStartDay)),
    to: toIsoDate(new Date(y, m, monthStartDay - 1)),
  };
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
      return { kind, ...monthRange(toIsoDate(monthStart(d)).slice(0, 7)) };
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

/** Adds days to an ISO date (YYYY-MM-DD). */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return toIsoDate(new Date(y, m - 1, d + days));
}

/** «Сегодня», «Вчера» or "5 декабря 2026". */
export function humanDate(iso: string, today = new Date()): string {
  const t = toIsoDate(today);
  if (iso === t) return 'Сегодня';
  if (iso === addDays(t, -1)) return 'Вчера';
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}
