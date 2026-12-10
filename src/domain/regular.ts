import { daysInMonth } from './calendar';
import type { Minor } from './money';

/** A payment that repeats every month on the same day (rent, internet, salary…). */
export interface RegularPayment {
  id: string;
  name: string;
  /** Day of month 1–31; short months use their last day. */
  day: number;
  accountId: string;
  categoryId: string | null;
  /** In the account's currency, always positive. */
  amount: Minor;
  type: 'expense' | 'income';
  active: boolean;
}

/** Payment id → last month ("YYYY-MM") whose draft was confirmed or skipped. */
export type RegularHandled = Record<string, string>;

/** ISO date the payment falls on in `month` ("YYYY-MM"). */
export function dueDate(p: Pick<RegularPayment, 'day'>, month: string): string {
  const day = Math.min(Math.max(1, Math.round(p.day)), daysInMonth(month));
  return `${month}-${String(day).padStart(2, '0')}`;
}

export function isHandled(p: Pick<RegularPayment, 'id'>, month: string, handled: RegularHandled): boolean {
  const last = handled[p.id];
  return last != null && last >= month;
}

/** Active payments due on or before `today` this month whose draft was neither confirmed nor skipped. */
export function dueDrafts(payments: RegularPayment[], handled: RegularHandled, today: string): RegularPayment[] {
  const month = today.slice(0, 7);
  return payments
    .filter((p) => p.active && dueDate(p, month) <= today && !isHandled(p, month, handled))
    .sort((a, b) => a.day - b.day);
}

/** An operation that most likely came from this payment (same note, amount and type). */
export function matchesRegular(
  tx: { type: string; amount: Minor; note: string | null; accountId: string },
  payments: RegularPayment[],
): boolean {
  return payments.some((p) => p.type === tx.type && p.amount === tx.amount && p.accountId === tx.accountId && (tx.note ?? '') === p.name);
}

export interface ForecastPoint {
  date: string;
  balance: Minor;
  forecast: boolean;
}

export interface PlannedItem {
  date: string;
  /** Signed, in the main currency: income +, payments −. */
  amount: Minor;
}

/**
 * Balance per day of the current month: actual up to today, then a forecast that spends the average daily
 * spending so far (without regular payments) and applies the planned items on their days.
 * Planned items dated today or earlier (not confirmed yet) are applied on the first forecast day.
 */
export function monthForecast({
  month,
  today,
  endOfDayBalance,
  avgDaily,
  planned,
}: {
  month: string;
  today: string;
  /** Actual balance at the end of each day up to today, keyed by ISO date. */
  endOfDayBalance: (iso: string) => Minor;
  avgDaily: Minor;
  planned: PlannedItem[];
}): ForecastPoint[] {
  const days = daysInMonth(month);
  const points: ForecastPoint[] = [];
  let bal = 0;
  let overdue = planned.filter((p) => p.date <= today).reduce((s, p) => s + p.amount, 0);
  for (let d = 1; d <= days; d++) {
    const iso = `${month}-${String(d).padStart(2, '0')}`;
    if (iso <= today) {
      bal = endOfDayBalance(iso);
      points.push({ date: iso, balance: bal, forecast: false });
      continue;
    }
    bal += overdue - avgDaily;
    overdue = 0;
    for (const p of planned) if (p.date === iso) bal += p.amount;
    points.push({ date: iso, balance: Math.round(bal), forecast: true });
  }
  return points;
}

/** The day with the least money from today on (null when today is outside the points). */
export function lowestAhead(points: ForecastPoint[], today: string): ForecastPoint | null {
  let low: ForecastPoint | null = null;
  for (const p of points) if (p.date >= today && (!low || p.balance < low.balance)) low = p;
  return low;
}
