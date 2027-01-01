import type { ImportCategory, ImportData, ProblemOperation, ProblemReason } from '@/domain/import1money';
import type { Resolution, Resolutions, reviewProblems } from '@/domain/import1moneyPlan';
import type { CurrencyCode } from '@/domain/currency';

export type Reviewed = ReturnType<typeof reviewProblems>[number];

/** What is asked first when an operation has several gaps: an answer may change or remove the later questions. */
const ORDER: ProblemReason[] = ['unknown_type', 'scheduled', 'account_as_category', 'no_account', 'no_to_account', 'no_category', 'bad_date', 'bad_amount'];

export const firstReason = (reasons: ProblemReason[]): ProblemReason => ORDER.find((r) => reasons.includes(r))!;

export interface Group {
  key: string;
  reason: ProblemReason;
  items: Reviewed[];
}

/** Operations still without a decision, together when one answer can fit them all. */
export function groupProblems(review: Reviewed[]): Group[] {
  const groups = new Map<string, Group>();
  for (const item of review) {
    if (item.skipped || !item.reasons.length) continue;
    const reason = firstReason(item.reasons);
    const { type, accountId, toAccountId } = item.known;
    const same = reason === 'no_category' ? type : reason === 'no_to_account' ? accountId : reason === 'account_as_category' ? `${accountId}|${toAccountId ?? item.problem.known.toAccountId}` : '';
    const key = `${reason}|${same ?? ''}`;
    const group = groups.get(key) ?? { key, reason, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => ORDER.indexOf(a.reason) - ORDER.indexOf(b.reason));
}

export type Patch = Exclude<Resolution, 'skip'>;

/** Adds an answer to the earlier ones of each operation; 'skip' and null replace them. */
export function resolve(resolutions: Resolutions, items: Reviewed[], answer: 'skip' | null | ((item: Reviewed) => Patch)): Resolutions {
  const next = { ...resolutions };
  for (const item of items) {
    const id = item.problem.sourceId;
    const before = resolutions[id];
    if (answer === null) delete next[id];
    else if (answer === 'skip') next[id] = 'skip';
    else next[id] = { ...(before && before !== 'skip' ? before : {}), ...answer(item) };
  }
  return next;
}

/** An income with an account in place of its category: back to what the file says, so a category can be set. */
const asWritten = ({ type, accountId, amount }: ProblemOperation['known']): Patch => ({ type, accountId, amount });

export function toCategory(item: Reviewed, categoryId: string | 'adjustment'): Patch {
  const base = item.problem.reasons.includes('account_as_category') ? asWritten(item.problem.known) : {};
  return categoryId === 'adjustment' ? { ...base, adjustment: true } : { ...base, adjustment: false, categoryId };
}

/** The money came from the account that stands in place of the category. */
export function toTransferFrom({ problem: { known } }: Reviewed): Patch {
  return { type: 'transfer', accountId: known.toAccountId ?? undefined, toAccountId: known.accountId, amount: known.toAmount ?? known.amount, toAmount: known.amount };
}

export function toAccount(data: ImportData, currencies: Record<string, CurrencyCode>, item: Reviewed, toAccountId: string): Patch {
  const currency = (id: string | undefined) => currencies[data.accounts.find((a) => a.sourceId === id)?.currencyCode ?? ''];
  const written = item.problem.known.toAmount;
  // The file holds no amount of its own for the other currency: 0 makes it a question about the amount.
  const unknown = currency(item.known.accountId) !== currency(toAccountId) && (written == null || written === item.known.amount);
  return { toAccountId, toAmount: unknown ? 0 : written };
}

export interface CategoryOption {
  category: ImportCategory;
  indent: boolean;
}

/** Categories of one kind, subcategories under their parents. */
export function categoryTree(data: ImportData, kind: ImportCategory['kind']): CategoryOption[] {
  const own = data.categories.filter((c) => c.kind === kind);
  return own
    .filter((c) => !c.parentId)
    .flatMap((p) => [{ category: p, indent: false }, ...own.filter((c) => c.parentId === p.sourceId).map((c) => ({ category: c, indent: true }))]);
}
