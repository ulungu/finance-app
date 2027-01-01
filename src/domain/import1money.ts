/**
 * Import of a 1Money backup, step 1: raw rows of one snapshot → accounts, categories, operations and plans
 * in our terms. Pure: no database, no React Native. Step 2 (what to write) is import1moneyPlan.ts.
 *
 * What the columns mean was worked out from a real file (1Money has no published format):
 * - `de` holds accounts AND categories, and `_ty` is a separate enum for each. Rows with a balance (`_a_m_b`) are
 *   accounts: 0 regular, 1 debt, 2 savings. Rows without one are categories: 0 income, 1 expense; 4 is «Все счета».
 * - `_a_m_b` is the OPENING balance: current = opening + operations.
 * - `tr._ty`: 0 expense, 1 income, 2 transfer. `_d_i` is the category, or the receiving account of a transfer.
 *   An expense whose `_d_i` is an account is a transfer too: only then do the balances equal those 1Money shows.
 * - `bs._bid` counts months from February 2018 (106 = December 2026).
 */
import type { CurrencyCode } from './currency';
import type { Minor } from './money';
import { toIsoDate } from './period';
import type { AccountType, CategoryKind, EntryType } from './types';

/** Ids are read as text, so no driver can round or wrap them. */
export interface RawDest {
  id: string;
  type: number;
  currency: string | null;
  color: number | null;
  name: string | null;
  description: string | null;
  archived: number | null;
  balance: string | null;
  limit: string | null;
  goal: string | null;
  inTotal: number | null;
  accountOrder: number | null;
  categoryOrder: number | null;
  parentId: string | null;
}

export interface RawOperation {
  id: string;
  type: number;
  /** Milliseconds since 1970, as text. */
  at: string | null;
  scheduled: number | null;
  accountId: string | null;
  destId: string | null;
  amount: string | null;
  destAmount: string | null;
  note: string | null;
}

export interface RawBudget {
  period: number;
  destId: string;
  amount: string;
}

export interface RawSnapshot {
  /** When 1Money made the snapshot, ISO. */
  exportedAt: string;
  dests: RawDest[];
  operations: RawOperation[];
  budgets: RawBudget[];
  /** 2 = monthly plans; anything else is not read. */
  budgetPeriodType: number | null;
}

export interface ImportAccount {
  sourceId: string;
  name: string;
  type: AccountType;
  /** 1Money's own currency code; see KNOWN_CURRENCIES. */
  currencyCode: string;
  description: string | null;
  color: string;
  icon: string;
  initialBalance: Minor;
  /** Opening balance + operations, the problem ones included as far as they are understood (by their written type). */
  balance: Minor;
  creditLimit: Minor | null;
  goalAmount: Minor | null;
  includeInTotal: boolean;
  archived: boolean;
  order: number;
}

export interface ImportCategory {
  sourceId: string;
  kind: CategoryKind;
  name: string;
  currencyCode: string;
  color: string;
  icon: string;
  parentId: string | null;
  archived: boolean;
  order: number;
}

export interface ImportOperation {
  sourceId: string;
  type: EntryType;
  /** Local date and time on this device. */
  date: string;
  time: string;
  /** The same moment as ISO: keeps the order within a day. */
  at: string;
  accountId: string;
  /** Category or subcategory; null for transfers. */
  categoryId: string | null;
  toAccountId: string | null;
  amount: Minor;
  toAmount: Minor | null;
  note: string | null;
  /** An expense or income without a category: becomes «Корректировка», which changes the balance only. */
  adjustment?: boolean;
}

export type ProblemReason =
  | 'unknown_type'
  | 'bad_date'
  | 'bad_amount'
  | 'no_account'
  | 'no_to_account'
  | 'no_category'
  /**
   * Written as an income, but another account (`known.toAccountId`) stands in place of the category. Never seen in
   * a real file, so the direction of the money is not known: the person decides. (Such an expense is a transfer.)
   */
  | 'account_as_category'
  /** A planned operation that has not happened yet. */
  | 'scheduled';

/** An operation that could not be read or placed. What was understood is kept for the person to finish. */
export interface ProblemOperation {
  sourceId: string;
  reasons: ProblemReason[];
  known: Partial<Omit<ImportOperation, 'sourceId'>>;
}

export interface ImportBudget {
  categoryId: string;
  month: string;
  /** 0 = the plan ends in this month. */
  limit: Minor;
}

export interface ImportData {
  exportedAt: string;
  accounts: ImportAccount[];
  categories: ImportCategory[];
  operations: ImportOperation[];
  problems: ProblemOperation[];
  budgets: ImportBudget[];
  /** Plans that could not be read (not monthly, unknown category). */
  budgetsSkipped: number;
  /** Last month that has plans, "YYYY-MM". */
  budgetsUntil: string | null;
  /** Expenses onto another own account, read as transfers. */
  expensesAsTransfers: number;
}

/**
 * 1Money stores a number instead of a currency. These three were taken from a real file by the account names;
 * the currency table in it is empty, so the person confirms them before importing.
 */
export const KNOWN_CURRENCIES: Record<string, CurrencyCode> = { '10002': 'EUR', '10118': 'USD', '10409': 'PRB' };

/** Month number 0 of `bs._bid`. */
const BUDGET_EPOCH = { year: 2018, month: 2 };

/** "-1234.56" → -123456. Null when it is not a plain decimal number. */
export function parseDecimal(text: string | null): Minor | null {
  const m = /^\s*(-?)(\d+)(?:[.,](\d+))?\s*$/.exec(text ?? '');
  if (!m) return null;
  const frac = `${m[3] ?? ''}000`;
  const minor = Number(m[2]) * 100 + Number(frac.slice(0, 2)) + (Number(frac[2]) >= 5 ? 1 : 0);
  if (!Number.isSafeInteger(minor)) return null;
  return m[1] && minor ? -minor : minor;
}

export function budgetMonth(period: number): string {
  const n = BUDGET_EPOCH.year * 12 + (BUDGET_EPOCH.month - 1) + period;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
}

/** Signed ARGB integer → "#RRGGBB". */
function hexColor(argb: number | null): string {
  if (argb == null) return '#4B57C8';
  return `#${(argb & 0xffffff).toString(16).padStart(6, '0').toUpperCase()}`;
}

/** 1Money icon numbers mean nothing to us: the icon is guessed from the name (values from CATEGORY_ICONS). */
const ICONS: [RegExp, string][] = [
  [/продукт|супермаркет|еда/i, 'cart'],
  [/кафе|ресторан|обед/i, 'coffee'],
  [/спортзал|фитнес/i, 'dumbbell'],
  [/досуг|развлеч|кино/i, 'ticket'],
  [/транспорт|такси|проезд/i, 'bus'],
  [/машин|авто|бензин/i, 'car'],
  [/здоров|аптек|врач/i, 'heart-pulse'],
  [/подар/i, 'gift'],
  [/коммунал|квартир|дом|жиль/i, 'home'],
  [/путешеств|отпуск|отдых/i, 'airplane'],
  [/одежд/i, 'tshirt-crew'],
  [/покупк/i, 'shopping'],
  [/связь|телефон/i, 'cellphone'],
  [/интернет/i, 'wifi'],
  [/учеб|образован|школ/i, 'school'],
  [/спорт/i, 'dumbbell'],
  [/зарплат|работ/i, 'briefcase'],
];

function categoryIcon(name: string): string {
  return ICONS.find(([re]) => re.test(name))?.[1] ?? 'tag';
}

function accountIcon(name: string, type: AccountType): string {
  if (/карт|card|банк/i.test(name)) return 'credit-card-outline';
  if (/налич|кошел/i.test(name)) return 'wallet-outline';
  return type === 'savings' ? 'piggy-bank-outline' : 'wallet-outline';
}

const ACCOUNT_TYPE: Record<number, AccountType> = { 0: 'regular', 1: 'debt', 2: 'savings' };
const CATEGORY_KIND: Record<number, CategoryKind> = { 0: 'income', 1: 'expense' };
const ENTRY_TYPE: Record<number, EntryType> = { 0: 'expense', 1: 'income', 2: 'transfer' };

function positive(text: string | null): Minor | null {
  const v = parseDecimal(text);
  return v != null && v > 0 ? v : null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Problems left in an operation, complete or not. Empty = it can be imported. */
export function findProblems(
  op: ProblemOperation['known'],
  accounts: ReadonlySet<string>,
  kindOf: ReadonlyMap<string, CategoryKind>,
): ProblemReason[] {
  const out: ProblemReason[] = [];
  if (!op.type) out.push('unknown_type');
  if (!op.date) out.push('bad_date');
  if (!op.amount || op.amount < 0 || (op.type === 'transfer' && (!op.toAmount || op.toAmount < 0))) out.push('bad_amount');
  if (!op.accountId || !accounts.has(op.accountId)) out.push('no_account');
  if (op.type === 'transfer') {
    if (!op.toAccountId || !accounts.has(op.toAccountId) || op.toAccountId === op.accountId) out.push('no_to_account');
  } else if (op.type && !op.adjustment && (!op.categoryId || kindOf.get(op.categoryId) !== op.type)) out.push('no_category');
  return out;
}

function readOperation(raw: RawOperation, accounts: ReadonlySet<string>): ProblemOperation['known'] {
  const written = ENTRY_TYPE[raw.type];
  const type = written === 'expense' && raw.destId && raw.destId !== raw.accountId && accounts.has(raw.destId) ? 'transfer' : written;
  const known: ProblemOperation['known'] = { note: raw.note?.trim() || null };
  if (type) known.type = type;
  const ms = raw.at ? Number(raw.at) : NaN;
  const when = new Date(ms);
  if (ms > 0 && !Number.isNaN(when.getTime())) {
    known.date = toIsoDate(when);
    known.time = `${pad(when.getHours())}:${pad(when.getMinutes())}`;
    known.at = when.toISOString();
  }
  const amount = parseDecimal(raw.amount);
  if (amount != null) known.amount = amount;
  if (raw.accountId) known.accountId = raw.accountId;
  known.categoryId = type === 'transfer' ? null : raw.destId;
  known.toAccountId = type === 'transfer' ? raw.destId : null;
  known.toAmount = type === 'transfer' ? (parseDecimal(raw.destAmount) ?? amount) : null;
  return known;
}

/** Plans by month → only the months where the plan changes (our plans stay in force until the next row). */
function readBudgets(raw: RawSnapshot, categories: Map<string, ImportCategory>): { budgets: ImportBudget[]; skipped: number; until: string | null } {
  if (raw.budgetPeriodType !== 2) return { budgets: [], skipped: raw.budgets.length, until: null };
  let skipped = 0;
  const byCategory = new Map<string, Map<number, Minor>>();
  for (const b of raw.budgets) {
    const amount = parseDecimal(b.amount);
    const category = categories.get(b.destId);
    if (amount === 0) continue;
    // Plans in the app belong to top-level categories only.
    if (amount == null || amount < 0 || !category || category.parentId) {
      skipped++;
      continue;
    }
    const plans = byCategory.get(b.destId) ?? new Map<number, Minor>();
    plans.set(b.period, amount);
    byCategory.set(b.destId, plans);
  }
  const last = Math.max(...raw.budgets.map((b) => b.period));
  const budgets: ImportBudget[] = [];
  for (const [categoryId, plans] of byCategory) {
    let current = 0;
    for (let p = Math.min(...plans.keys()); p <= last; p++) {
      const limit = plans.get(p) ?? 0;
      if (limit !== current) budgets.push({ categoryId, month: budgetMonth(p), limit });
      current = limit;
    }
  }
  return { budgets, skipped, until: budgets.length ? budgetMonth(last) : null };
}

/** What an operation does to the account balances. */
export function movements(op: Pick<ImportOperation, 'type' | 'accountId' | 'toAccountId' | 'amount' | 'toAmount'>): [string, Minor][] {
  const own: [string, Minor] = [op.accountId, op.type === 'income' ? op.amount : -op.amount];
  return op.type === 'transfer' && op.toAccountId ? [own, [op.toAccountId, op.toAmount ?? op.amount]] : [own];
}

export function parseSnapshot(raw: RawSnapshot): ImportData {
  const accounts: ImportAccount[] = [];
  const categories = new Map<string, ImportCategory>();
  for (const d of raw.dests) {
    const name = d.name?.trim() || 'Без названия';
    if (d.balance != null) {
      const type = ACCOUNT_TYPE[d.type] ?? 'regular';
      const initial = parseDecimal(d.balance) ?? 0;
      accounts.push({
        sourceId: d.id,
        name,
        type,
        currencyCode: d.currency ?? '',
        description: d.description?.trim() || null,
        color: hexColor(d.color),
        icon: accountIcon(name, type),
        initialBalance: initial,
        balance: initial,
        creditLimit: positive(d.limit),
        goalAmount: positive(d.goal),
        includeInTotal: d.inTotal !== 0,
        archived: Boolean(d.archived),
        order: d.accountOrder ?? 0,
      });
    } else {
      const kind = CATEGORY_KIND[d.type];
      if (!kind) continue; // «Все счета»
      categories.set(d.id, {
        sourceId: d.id,
        kind,
        name,
        currencyCode: d.currency ?? '',
        color: hexColor(d.color),
        icon: categoryIcon(name),
        parentId: d.parentId,
        archived: Boolean(d.archived),
        order: d.categoryOrder ?? Number.MAX_SAFE_INTEGER,
      });
    }
  }
  // A parent that is missing, or itself a subcategory, cannot be used: one level only.
  const isTop = new Set([...categories.values()].filter((c) => !c.parentId).map((c) => c.sourceId));
  for (const c of categories.values()) if (c.parentId && !isTop.has(c.parentId)) c.parentId = null;
  accounts.sort((a, b) => a.order - b.order);

  const accountById = new Map(accounts.map((a) => [a.sourceId, a]));
  const accountIds = new Set(accountById.keys());
  const kindOf = new Map([...categories.values()].map((c) => [c.sourceId, c.kind]));
  const operations: ImportOperation[] = [];
  const problems: ProblemOperation[] = [];
  let expensesAsTransfers = 0;
  for (const r of raw.operations) {
    const known = readOperation(r, accountIds);
    let reasons = findProblems(known, accountIds, kindOf);
    if (known.type !== 'transfer' && r.destId && r.destId !== r.accountId && accountIds.has(r.destId)) {
      known.categoryId = null;
      known.toAccountId = r.destId;
      known.toAmount = parseDecimal(r.destAmount) ?? known.amount ?? null;
      reasons = reasons.map((x) => (x === 'no_category' ? 'account_as_category' : x));
    }
    if (!r.scheduled && known.type && known.amount && known.accountId) {
      for (const [id, delta] of movements(known as ImportOperation)) {
        const account = accountById.get(id);
        if (account) account.balance += delta;
      }
    }
    if (r.scheduled) reasons.push('scheduled');
    if (reasons.length) {
      problems.push({ sourceId: r.id, reasons, known });
      continue;
    }
    if (known.type === 'transfer' && ENTRY_TYPE[r.type] === 'expense') expensesAsTransfers++;
    operations.push({ ...known, sourceId: r.id } as ImportOperation);
  }

  const { budgets, skipped, until } = readBudgets(raw, categories);
  return {
    exportedAt: raw.exportedAt,
    accounts,
    categories: [...categories.values()].sort((a, b) => a.order - b.order),
    operations,
    problems,
    budgets,
    budgetsSkipped: skipped,
    budgetsUntil: until,
    expensesAsTransfers,
  };
}
