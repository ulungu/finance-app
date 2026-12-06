import type { Minor } from './money';
import type { DebtDirection } from './types';

/**
 * Money movement on the account when a debt is created or repaid.
 * - «мне должны» (owed_to_me): I lent → money leaves (debt_out); they repay → money arrives (debt_in).
 * - «я должна» (i_owe): I borrowed → money arrives (debt_in); I repay → money leaves (debt_out).
 */
export function debtOperationType(direction: DebtDirection, event: 'create' | 'repay'): 'debt_in' | 'debt_out' {
  const lent = direction === 'owed_to_me';
  return lent === (event === 'create') ? 'debt_out' : 'debt_in';
}

export function remaining(d: { amount: Minor; repaidAmount: Minor }): Minor {
  return Math.max(d.amount - d.repaidAmount, 0);
}

/** Applies a repayment; the debt closes when nothing is left. Repayment is capped by the remainder. */
export function applyRepayment(d: { amount: Minor; repaidAmount: Minor }, payment: Minor): { repaidAmount: Minor; closed: boolean; applied: Minor } {
  const applied = Math.min(Math.max(payment, 0), remaining(d));
  const repaidAmount = d.repaidAmount + applied;
  return { repaidAmount, closed: repaidAmount >= d.amount, applied };
}

export function isOverdue(dueDate: string | null, today: string): boolean {
  return !!dueDate && dueDate < today;
}

/** Parses "ДД.ММ.ГГГГ" (or "Д.М.ГГГГ") into ISO "YYYY-MM-DD"; empty → null; invalid → undefined. */
export function parseRuDate(input: string): string | null | undefined {
  const s = input.trim();
  if (!s) return null;
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (!m) return undefined;
  const [, dd, mm, yyyy] = m as unknown as [string, string, string, string];
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  if (d.getDate() !== Number(dd) || d.getMonth() !== Number(mm) - 1) return undefined;
  return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
}

export function formatRuDate(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}
