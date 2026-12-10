import { daysInMonth, shiftMonth } from './calendar';
import type { Minor } from './money';

/**
 * Interest on a savings account (вклад / накопительный счёт). Optional: an account without a config
 * behaves exactly as before — no drafts, no forecast changes.
 */
export type InterestPayout = 'monthly' | 'end';

export interface AccountInterest {
  /** Annual rate in percent, e.g. 12.5. */
  rate: number;
  /** Paid every month (on the day of `startDate`) or once at the end of the term (`endDate`). */
  payout: InterestPayout;
  /** Monthly only: interest stays on the account and earns interest itself. */
  capitalize: boolean;
  /** Monthly without capitalization: account the interest is paid to (null = this account). */
  payoutAccountId: string | null;
  /** ISO date the deposit was opened; its day of month is the monthly payout day. */
  startDate: string;
  /** End of the term; required for `payout: 'end'`, optional for monthly. */
  endDate: string | null;
}

/** Savings account id → its interest settings (synced setting `accountInterest`). */
export type AccountInterestMap = Record<string, AccountInterest>;

/** Savings account id → last payout date ("YYYY-MM-DD") whose operation was written or skipped. */
export type InterestHandled = Record<string, string>;

function dayOn(month: string, day: number): string {
  return `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`;
}

function daysBetween(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

/** First payout date strictly after `after` (null when the term is over). */
export function nextPayoutDate(cfg: AccountInterest, after: string): string | null {
  if (cfg.payout === 'end') return cfg.endDate && cfg.endDate > after ? cfg.endDate : null;
  const day = Number(cfg.startDate.slice(8, 10));
  let month = shiftMonth(cfg.startDate.slice(0, 7), 1);
  const afterMonth = after.slice(0, 7);
  if (month < afterMonth) month = afterMonth;
  for (let i = 0; i < 3; i++) {
    const d = dayOn(month, day);
    if (d > after) return cfg.endDate && d > cfg.endDate ? null : d;
    month = shiftMonth(month, 1);
  }
  return null;
}

/** Payout date before `date` (or the opening date for the first one). */
export function previousPayoutDate(cfg: AccountInterest, date: string): string {
  if (cfg.payout === 'end') return cfg.startDate;
  const prev = dayOn(shiftMonth(date.slice(0, 7), -1), Number(cfg.startDate.slice(8, 10)));
  return prev < cfg.startDate ? cfg.startDate : prev;
}

/** Simple interest on `balance` for `days` days at the annual `rate`. */
export function interestFor(balance: Minor, rate: number, days: number): Minor {
  if (balance <= 0 || rate <= 0 || days <= 0) return 0;
  return Math.round((balance * rate * days) / 100 / 365);
}

/** Interest for the period that ends on payout date `date`. */
export function interestOnPayout(cfg: AccountInterest, balance: Minor, date: string): Minor {
  return interestFor(balance, cfg.rate, daysBetween(previousPayoutDate(cfg, date), date));
}

export interface InterestDraft {
  accountId: string;
  date: string;
}

/**
 * The earliest payout due on or before `today` that is neither written nor skipped, one per account.
 * Accounts without a handled mark start counting from their opening date.
 */
export function dueInterest(map: AccountInterestMap, handled: InterestHandled, today: string): InterestDraft[] {
  const out: InterestDraft[] = [];
  for (const [accountId, cfg] of Object.entries(map)) {
    if (!(cfg.rate > 0)) continue;
    const after = handled[accountId] ?? cfg.startDate;
    const d = nextPayoutDate(cfg, after < cfg.startDate ? cfg.startDate : after);
    if (d && d <= today) out.push({ accountId, date: d });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** What the user is told to expect: about this much per month, or this much at the end of the term. */
export function expectedInterest(cfg: AccountInterest, balance: Minor): { amount: Minor; perMonth: boolean; date: string | null } {
  if (cfg.payout === 'end') {
    const days = cfg.endDate ? daysBetween(cfg.startDate, cfg.endDate) : 0;
    return { amount: interestFor(balance, cfg.rate, days), perMonth: false, date: cfg.endDate };
  }
  return { amount: balance > 0 ? Math.round((balance * cfg.rate) / 100 / 12) : 0, perMonth: true, date: null };
}

/** Whether the interest stays on the account and so helps reach its goal. */
export function interestGrowsAccount(cfg: AccountInterest): boolean {
  return cfg.rate > 0 && (cfg.payout === 'end' || cfg.capitalize || !cfg.payoutAccountId);
}

/**
 * Month ("YYYY-MM") when the goal is reached at the monthly pace `growth`, adding interest that stays
 * on the account: monthly interest compounds when capitalized (or is paid onto the account itself),
 * end-of-term interest lands in the month the term ends. Null when not reached within 100 years.
 */
export function goalEtaWithInterest(balance: Minor, goal: Minor, growth: number, currentMonth: string, cfg: AccountInterest): string | null {
  if (balance >= goal) return null;
  const endMonth = cfg.endDate ? cfg.endDate.slice(0, 7) : null;
  let bal = balance;
  let month = currentMonth;
  for (let i = 1; i <= 1200; i++) {
    month = shiftMonth(month, 1);
    const active = month > cfg.startDate.slice(0, 7) && (!endMonth || month <= endMonth);
    if (cfg.payout === 'monthly' && active) {
      const interest = Math.max(0, (bal * cfg.rate) / 100 / 12);
      bal += cfg.capitalize || !cfg.payoutAccountId ? interest : 0;
    }
    if (cfg.payout === 'end' && endMonth === month && cfg.endDate) bal += interestFor(Math.round(bal), cfg.rate, daysBetween(cfg.startDate, cfg.endDate));
    bal += growth;
    if (bal >= goal) return month;
    if (growth <= 0 && (cfg.payout === 'end' ? !endMonth || month >= endMonth : !interestGrowsAccount(cfg) || (endMonth != null && month >= endMonth))) return null;
  }
  return null;
}
