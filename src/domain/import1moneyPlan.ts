/**
 * Import of a 1Money backup, step 2: compares what was read with what the app already has and decides
 * which rows to write. Pure; nothing is saved until repositories/import1money applies the plan.
 *
 * Ids are derived from 1Money's own ids, so importing the same (or a newer) file again recognises its rows.
 */
import type { CurrencyCode } from './currency';
import { findProblems, movements, type ImportData, type ImportOperation, type ProblemOperation, type ProblemReason } from './import1money';
import type { Minor } from './money';
import type { AccountType, CategoryKind, TransactionType } from './types';

/** merge: history is added to what the app has. replace: accounts, categories, operations and plans become the file's. */
export type ImportMode = 'merge' | 'replace';

export interface AccountRow {
  id: string;
  name: string;
  type: AccountType;
  currency: CurrencyCode;
  icon: string;
  color: string;
  description: string | null;
  initialBalance: Minor;
  creditLimit: Minor | null;
  goalAmount: Minor | null;
  includeInTotal: boolean;
  isMain: boolean;
  archived: boolean;
  sortOrder: number;
  deleted: boolean;
}
export interface CategoryRow {
  id: string;
  kind: CategoryKind;
  name: string;
  icon: string;
  color: string;
  parentId: string | null;
  archived: boolean;
  sortOrder: number;
  deleted: boolean;
}
export interface TransactionRow {
  id: string;
  type: TransactionType;
  date: string;
  time: string | null;
  accountId: string;
  categoryId: string | null;
  subcategoryId: string | null;
  amount: Minor;
  currency: CurrencyCode;
  accountAmount: Minor | null;
  toAccountId: string | null;
  toAmount: Minor | null;
  rate: number | null;
  note: string | null;
  deleted: boolean;
  createdAt: string;
}
export interface BudgetRow {
  id: string;
  month: string;
  categoryId: string | null;
  accountId: string | null;
  limitAmount: Minor;
  deleted: boolean;
}

/** Rows of the app, deleted ones included. */
export interface ExistingData {
  accounts: AccountRow[];
  categories: CategoryRow[];
  transactions: TransactionRow[];
  budgets: BudgetRow[];
}

/**
 * What the person decided about a problem operation: leave it out, or the missing parts
 * (`{ categoryId }`, `{ type: 'transfer' }`, `{ adjustment: true }`, …). Ids are 1Money ids from the file.
 */
export type Resolution =
  | 'skip'
  | (Partial<Omit<ImportOperation, 'sourceId'>> & {
      /** A planned operation is imported only when the person says so. */
      confirmed?: boolean;
    });
export type Resolutions = Record<string, Resolution>;

/** Category id for a resolution: «Из 1Money» is created for the operations that have no better place. */
export const NEW_CATEGORY: Record<CategoryKind, string> = { expense: '1', income: '2' };
const NEW_CATEGORY_NAME = 'Из 1Money';

export interface ImportOptions {
  mode: ImportMode;
  /** 1Money currency code → currency. Every account of the file needs one (see missingCurrencies). */
  currencies: Record<string, CurrencyCode>;
  mainCurrency: CurrencyCode;
  /** By sourceId of the problem. Problems without a decision are not imported. */
  resolutions?: Resolutions;
  /** sourceIds of operations to write although the app seems to have them already. */
  keepDuplicates?: ReadonlySet<string>;
}

export interface Duplicate {
  operation: ImportOperation;
  /** The operation already in the app. */
  existingId: string;
}

export interface AccountResult {
  sourceId: string;
  id: string;
  name: string;
  currency: CurrencyCode;
  /** new: added. matched: the app already had it. */
  status: 'new' | 'matched';
  /** In 1Money. Differs from `after` when problem operations are left out. */
  fileBalance: Minor;
  /** In the app now; null for a new account. */
  before: Minor | null;
  after: Minor;
}

export interface ImportPlan {
  /** Full rows to insert, or to overwrite when the id exists. Only rows that change are listed. */
  accounts: AccountRow[];
  categories: CategoryRow[];
  transactions: TransactionRow[];
  budgets: BudgetRow[];
  /** Ids to mark deleted (replace only). */
  remove: { accounts: string[]; categories: string[]; transactions: string[]; budgets: string[] };
  summary: {
    accounts: AccountResult[];
    /** Categories and subcategories of the file, «Из 1Money» included. */
    categories: number;
    /** 1Money ids of the categories the app does not have yet. */
    newCategories: string[];
    added: { expense: number; income: number; transfer: number; adjustment: number };
    /** Written by an earlier import of 1Money (or deleted in the app since). */
    alreadyImported: number;
    /** Same day, account, amount and type as an operation entered in the app. */
    duplicates: Duplicate[];
    /** Problems left out: skipped by the person or still not clear. */
    unresolved: ProblemOperation[];
    budgets: number;
    /** Plans left out because their category is not in the app's main currency. */
    budgetsOtherCurrency: number;
  };
}

type IdKind = 'account' | 'category' | 'operation' | 'budget';
const ID_KIND: Record<IdKind, number> = { account: 1, category: 2, operation: 3, budget: 4 };

/** 1Money numeric id → a UUID that is always the same. `extra` (0–65535) separates plans of one category. */
export function importId(kind: IdKind, sourceId: string, extra = 0): string {
  const n = Number(sourceId);
  if (!/^\d+$/.test(sourceId) || !Number.isSafeInteger(n)) throw new Error(`Unexpected 1Money id: ${sourceId}`);
  const hex = n.toString(16).padStart(15, '0');
  return `10000000-${extra.toString(16).padStart(4, '0')}-400${ID_KIND[kind]}-8${hex.slice(0, 3)}-${hex.slice(3)}`;
}

/** Currency codes of the file's accounts that the person still has to name. */
export function missingCurrencies(data: ImportData, currencies: Record<string, CurrencyCode>): string[] {
  return [...new Set(data.accounts.map((a) => a.currencyCode))].filter((c) => !currencies[c]);
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

const INFLOW: readonly TransactionType[] = ['income', 'debt_in', 'adjust_in'];

/** Current balances, counted like accountsRepository does. */
function balances(accounts: AccountRow[], transactions: TransactionRow[]): Map<string, Minor> {
  const out = new Map(accounts.map((a) => [a.id, a.initialBalance]));
  const add = (id: string, v: Minor) => out.set(id, (out.get(id) ?? 0) + v);
  for (const t of transactions) {
    if (t.deleted) continue;
    const own = t.accountAmount ?? t.amount;
    add(t.accountId, INFLOW.includes(t.type) ? own : -own);
    if (t.type === 'transfer' && t.toAccountId) add(t.toAccountId, t.toAmount ?? t.amount);
  }
  return out;
}

const dayKey = (t: Pick<TransactionRow, 'type' | 'date' | 'accountId' | 'toAccountId' | 'amount' | 'accountAmount'>) =>
  [t.type, t.date, t.accountId, t.toAccountId ?? '', t.accountAmount ?? t.amount].join('|');

/** A problem operation with the person's decision applied. */
function decided(p: ProblemOperation, decision: Exclude<Resolution, 'skip'>): ProblemOperation['known'] {
  const { confirmed: _confirmed, ...parts } = decision;
  const op = { ...p.known, ...parts };
  if (op.type === 'transfer') {
    op.categoryId = null;
    op.toAmount ??= op.amount;
    op.adjustment = false;
  } else {
    op.toAccountId = null;
    op.toAmount = null;
    if (op.adjustment) op.categoryId = null;
  }
  return op;
}

/**
 * The problem operations as they stand after the person's decisions: what is known now and what is still
 * missing. An operation without reasons is ready (or skipped).
 */
export function reviewProblems(data: ImportData, resolutions: Resolutions): { problem: ProblemOperation; skipped: boolean; known: ProblemOperation['known']; reasons: ProblemReason[] }[] {
  const accountIds = new Set(data.accounts.map((a) => a.sourceId));
  const kindOf = new Map(data.categories.map((c) => [c.sourceId, c.kind]));
  for (const kind of ['expense', 'income'] as const) kindOf.set(NEW_CATEGORY[kind], kind);
  return data.problems.map((problem) => {
    const decision = resolutions[problem.sourceId];
    if (decision === 'skip') return { problem, skipped: true, known: problem.known, reasons: [] };
    if (!decision) return { problem, skipped: false, known: problem.known, reasons: problem.reasons };
    const known = decided(problem, decision);
    const wasAccount = problem.reasons.includes('account_as_category');
    const reasons = findProblems(known, accountIds, kindOf).map((x) => (x === 'no_category' && wasAccount ? 'account_as_category' : x));
    if (problem.reasons.includes('scheduled') && !decision.confirmed) reasons.push('scheduled');
    return { problem, skipped: false, known, reasons };
  });
}

/** Operations of the file plus the problems the person completed; the rest of the problems stay unresolved. */
export function resolvedOperations(data: ImportData, resolutions: Resolutions): { operations: ImportOperation[]; unresolved: ProblemOperation[] } {
  const operations = [...data.operations];
  const unresolved: ProblemOperation[] = [];
  for (const { problem, skipped, known, reasons } of reviewProblems(data, resolutions)) {
    if (skipped || reasons.length) {
      unresolved.push(skipped ? problem : { ...problem, reasons, known });
      continue;
    }
    const decision = resolutions[problem.sourceId] as Exclude<Resolution, 'skip'>;
    const time = known.time ?? '12:00';
    // A date typed by the person wins over the moment stored in the file.
    const at = decision.date || !known.at ? new Date(`${known.date}T${time}:00`).toISOString() : known.at;
    operations.push({ ...known, time, at, sourceId: problem.sourceId } as ImportOperation);
  }
  return { operations, unresolved };
}

/** Adds «Из 1Money» to the file's categories when a decision needs it. */
function withNewCategories(data: ImportData, operations: ImportOperation[]): ImportData {
  const used = (['expense', 'income'] as const).filter((kind) => operations.some((o) => o.categoryId === NEW_CATEGORY[kind]));
  if (!used.length) return data;
  const added = used.map((kind) => ({
    sourceId: NEW_CATEGORY[kind], kind, name: NEW_CATEGORY_NAME, currencyCode: '', color: '#5A6872', icon: 'tag',
    parentId: null, archived: false, order: Number.MAX_SAFE_INTEGER,
  }));
  return { ...data, categories: [...data.categories, ...added] };
}

/** The file without the problem operations that an earlier import already brought in with the person's decision. */
export function withoutImportedProblems(data: ImportData, existing: ExistingData): ImportData {
  const known = new Set(existing.transactions.map((t) => t.id));
  const problems = data.problems.filter((p) => !known.has(importId('operation', p.sourceId)));
  return problems.length === data.problems.length ? data : { ...data, problems };
}

export function planImport(source: ImportData, existing: ExistingData, options: ImportOptions): ImportPlan {
  const file = options.mode === 'merge' ? withoutImportedProblems(source, existing) : source;
  const { operations, unresolved } = resolvedOperations(file, options.resolutions ?? {});
  const data = withNewCategories(file, operations);
  const missing = missingCurrencies(data, options.currencies);
  if (missing.length) throw new Error(`No currency chosen for 1Money codes: ${missing.join(', ')}`);
  const replace = options.mode === 'replace';

  // Accounts: the same one is recognised by an earlier import, then by name and currency.
  const liveAccounts = existing.accounts.filter((a) => !a.deleted);
  const before = balances(liveAccounts, existing.transactions);
  const takenAccounts = new Set<string>();
  const accountMatch = new Map<string, AccountRow>();
  const claimAccount = (sourceId: string, found: AccountRow | undefined) => {
    if (!found || takenAccounts.has(found.id)) return;
    takenAccounts.add(found.id);
    accountMatch.set(sourceId, found);
  };
  for (const a of data.accounts) claimAccount(a.sourceId, liveAccounts.find((x) => x.id === importId('account', a.sourceId)));
  for (const a of data.accounts) {
    if (accountMatch.has(a.sourceId)) continue;
    const currency = options.currencies[a.currencyCode];
    claimAccount(
      a.sourceId,
      liveAccounts.find((x) => !takenAccounts.has(x.id) && x.currency === currency && norm(x.name) === norm(a.name)),
    );
  }
  const accountId = new Map(data.accounts.map((a) => [a.sourceId, accountMatch.get(a.sourceId)?.id ?? importId('account', a.sourceId)]));
  const currencyOf = new Map(data.accounts.map((a) => [a.sourceId, options.currencies[a.currencyCode]!]));

  // Categories: parents first, so subcategories are compared inside the matched parent.
  const liveCategories = existing.categories.filter((c) => !c.deleted);
  const takenCategories = new Set<string>();
  const categoryMatch = new Map<string, CategoryRow>();
  const categoryId = new Map<string, string>();
  const ordered = [...data.categories].sort((a, b) => Number(Boolean(a.parentId)) - Number(Boolean(b.parentId)));
  for (const c of ordered) {
    const own = importId('category', c.sourceId);
    const parent = c.parentId ? categoryId.get(c.parentId)! : null;
    const free = liveCategories.filter((x) => !takenCategories.has(x.id));
    const found =
      free.find((x) => x.id === own) ??
      free.find((x) => x.kind === c.kind && (x.parentId ?? null) === parent && norm(x.name) === norm(c.name));
    if (found) {
      takenCategories.add(found.id);
      categoryMatch.set(c.sourceId, found);
    }
    categoryId.set(c.sourceId, found?.id ?? own);
  }
  const parentOf = new Map(data.categories.map((c) => [c.sourceId, c.parentId]));

  // Operations.
  const byId = new Map(existing.transactions.map((t) => [t.id, t]));
  const fileIds = new Set(operations.map((o) => importId('operation', o.sourceId)));
  const entered = new Map<string, TransactionRow[]>();
  if (!replace) {
    for (const t of existing.transactions) {
      // Rows of this very import are recognised by id; each other row can hide only one operation of the file.
      if (!t.deleted && !fileIds.has(t.id)) entered.set(dayKey(t), [...(entered.get(dayKey(t)) ?? []), t]);
    }
  }
  const transactions: TransactionRow[] = [];
  const duplicates: Duplicate[] = [];
  const added = { expense: 0, income: 0, transfer: 0, adjustment: 0 };
  const moved = new Map<string, Minor>();
  let alreadyImported = source.problems.length - file.problems.length;
  const candidates: { op: ImportOperation; row: TransactionRow }[] = [];
  for (const op of operations) {
    const id = importId('operation', op.sourceId);
    if (!replace && byId.has(id)) {
      alreadyImported++;
      continue;
    }
    const from = currencyOf.get(op.accountId)!;
    const to = op.toAccountId ? currencyOf.get(op.toAccountId)! : null;
    const parent = op.categoryId ? parentOf.get(op.categoryId) : null;
    candidates.push({
      op,
      row: {
        id,
        type: op.adjustment ? (op.type === 'income' ? 'adjust_in' : 'adjust_out') : op.type,
        date: op.date,
        time: op.time,
        accountId: accountId.get(op.accountId)!,
        categoryId: op.categoryId ? categoryId.get(parent ?? op.categoryId)! : null,
        subcategoryId: op.categoryId && parent ? categoryId.get(op.categoryId)! : null,
        amount: op.amount,
        currency: from,
        accountAmount: null,
        toAccountId: op.toAccountId ? accountId.get(op.toAccountId)! : null,
        toAmount: op.toAmount,
        rate: to && to !== from && op.toAmount ? op.toAmount / op.amount : null,
        note: op.note,
        deleted: false,
        createdAt: op.at,
      },
    });
  }
  // Two passes, so an entry is paired with the operation of the same category when there is one.
  const paired = new Map<string, string>();
  for (const sameCategory of [true, false]) {
    for (const { op, row } of candidates) {
      if (paired.has(op.sourceId) || options.keepDuplicates?.has(op.sourceId)) continue;
      const list = entered.get(dayKey(row));
      const i = list?.findIndex((t) => !sameCategory || t.categoryId === row.categoryId) ?? -1;
      if (i >= 0) paired.set(op.sourceId, list!.splice(i, 1)[0]!.id);
    }
  }
  for (const { op, row } of candidates) {
    const existingId = paired.get(op.sourceId);
    if (existingId) {
      duplicates.push({ operation: op, existingId });
      continue;
    }
    transactions.push(row);
    added[op.adjustment ? 'adjustment' : op.type]++;
    for (const [source, delta] of movements(op)) moved.set(source, (moved.get(source) ?? 0) + delta);
  }

  // Account rows and balances.
  const accounts: AccountRow[] = [];
  const results: AccountResult[] = [];
  const lastOrder = (rows: { sortOrder: number }[]) => rows.reduce((m, r) => Math.max(m, r.sortOrder), -1);
  let order = replace ? 0 : lastOrder(liveAccounts) + 1;
  const hasMain = liveAccounts.some((a) => a.isMain && (!replace || takenAccounts.has(a.id)));
  const main = hasMain ? undefined : data.accounts.find((a) => a.type === 'regular' && !a.archived)?.sourceId;
  for (const a of data.accounts) {
    const id = accountId.get(a.sourceId)!;
    const match = accountMatch.get(a.sourceId);
    const delta = moved.get(a.sourceId) ?? 0;
    let row: AccountRow;
    if (match && !replace) {
      // The balance the person sees in the app is the true one: older history goes "under" it.
      // An account that came from 1Money itself just follows its new operations.
      const initialBalance = match.id === importId('account', a.sourceId) ? match.initialBalance : match.initialBalance - delta;
      row = { ...match, initialBalance };
      if (initialBalance !== match.initialBalance) accounts.push(row);
    } else {
      row = {
        id,
        name: match?.name ?? a.name,
        type: a.type,
        currency: currencyOf.get(a.sourceId)!,
        icon: match?.icon ?? a.icon,
        color: match?.color ?? a.color,
        description: match?.description ?? a.description,
        initialBalance: a.initialBalance,
        creditLimit: a.creditLimit,
        goalAmount: a.goalAmount ?? match?.goalAmount ?? null,
        includeInTotal: match?.includeInTotal ?? a.includeInTotal,
        isMain: match?.isMain || main === a.sourceId,
        archived: a.archived,
        sortOrder: order++,
        deleted: false,
      };
      accounts.push(row);
    }
    const was = match ? (before.get(id) ?? 0) : null;
    results.push({
      sourceId: a.sourceId,
      id,
      name: row.name,
      currency: row.currency,
      status: match ? 'matched' : 'new',
      fileBalance: a.balance,
      before: was,
      after: match && !replace ? was! - match.initialBalance + row.initialBalance + delta : row.initialBalance + delta,
    });
  }

  const categories: CategoryRow[] = [];
  let categoryOrder = replace ? 0 : lastOrder(liveCategories) + 1;
  for (const c of ordered) {
    const match = categoryMatch.get(c.sourceId);
    if (match && !replace) continue;
    categories.push({
      id: categoryId.get(c.sourceId)!,
      kind: c.kind,
      name: match?.name ?? c.name,
      icon: match?.icon ?? c.icon,
      color: match?.color ?? c.color,
      parentId: c.parentId ? categoryId.get(c.parentId)! : null,
      archived: c.archived,
      sortOrder: categoryOrder++,
      deleted: false,
    });
  }

  // Plans. Merge: only months before the first plan the app already has for that category.
  const firstPlan = new Map<string, string>();
  if (!replace) {
    for (const b of existing.budgets) {
      if (b.deleted || !b.categoryId) continue;
      const cur = firstPlan.get(b.categoryId);
      if (!cur || b.month < cur) firstPlan.set(b.categoryId, b.month);
    }
  }
  const categoryCurrency = new Map(data.categories.map((c) => [c.sourceId, options.currencies[c.currencyCode]]));
  const budgets: BudgetRow[] = [];
  let budgetsOtherCurrency = 0;
  for (const b of data.budgets) {
    if (categoryCurrency.get(b.categoryId) !== options.mainCurrency) {
      budgetsOtherCurrency++;
      continue;
    }
    const target = categoryId.get(b.categoryId)!;
    const first = firstPlan.get(target);
    if (first && b.month >= first) continue;
    const [y, m] = b.month.split('-').map(Number) as [number, number];
    budgets.push({
      id: importId('budget', b.categoryId, y * 12 + m),
      month: b.month,
      categoryId: target,
      accountId: null,
      limitAmount: b.limit,
      deleted: false,
    });
  }

  const remove: ImportPlan['remove'] = { accounts: [], categories: [], transactions: [], budgets: [] };
  if (replace) {
    const keptBudgets = new Set(budgets.map((b) => b.id));
    const live = <T extends { id: string; deleted: boolean }>(rows: T[], keep: (r: T) => boolean) =>
      rows.filter((r) => !r.deleted && !keep(r)).map((r) => r.id);
    remove.accounts = live(existing.accounts, (a) => takenAccounts.has(a.id));
    remove.categories = live(existing.categories, (c) => takenCategories.has(c.id));
    remove.transactions = live(existing.transactions, (t) => fileIds.has(t.id));
    // Savings plans are not in the file: they stay while their account stays.
    remove.budgets = live(existing.budgets, (b) => keptBudgets.has(b.id) || Boolean(b.accountId && takenAccounts.has(b.accountId)));
  }

  return {
    accounts,
    categories,
    transactions,
    budgets,
    remove,
    summary: {
      accounts: results,
      categories: data.categories.length,
      newCategories: data.categories.filter((c) => !categoryMatch.has(c.sourceId)).map((c) => c.sourceId),
      added,
      alreadyImported,
      duplicates,
      unresolved,
      budgets: budgets.length,
      budgetsOtherCurrency,
    },
  };
}
