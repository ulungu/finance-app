/** Database snapshot → sheet values (format v1, section 4). Pure: the Google client only uploads the result. */
import type { Transaction } from '@/db/schema';
import type { CurrencyCode } from '@/domain/currency';
import { convert, type RateTable } from '@/domain/rates';
import { checksum, moneyToCell, type Cell } from './cells';
import {
  ACCOUNT_COLUMNS,
  BUDGET_COLUMNS,
  CATEGORY_COLUMNS,
  DEBT_COLUMNS,
  FORMAT_ID,
  FORMAT_VERSION,
  PORTABLE_SETTINGS,
  RATE_COLUMNS,
  SETTING_COLUMNS,
  SHEETS,
  TRANSACTION_COLUMNS,
  type Column,
  type SheetKey,
  type Snapshot,
  type WriteContext,
} from './format';

export interface WriteMeta {
  appVersion: string;
  schemaVersion: string;
  exportedAt: string;
  mainCurrency: CurrencyCode;
  /** Latest known rates, only for the ⓘ «В основной валюте» column. */
  rates: RateTable;
}

export interface SheetData {
  /** Header row first. */
  values: Cell[][];
  columns: Column<never>[] | null;
}

export type Workbook = Record<SheetKey, SheetData>;

/** Account balances computed the same way the app does: opening balance + operations. */
export function computeBalances(snap: Pick<Snapshot, 'accounts' | 'transactions'>): Map<string, number> {
  const bal = new Map(snap.accounts.map((a) => [a.id, a.initialBalance]));
  const add = (id: string | null, v: number) => {
    if (id && bal.has(id)) bal.set(id, bal.get(id)! + v);
  };
  for (const t of snap.transactions) {
    if (t.deleted) continue;
    const own = t.accountAmount ?? t.amount;
    if (t.type === 'income' || t.type === 'debt_in' || t.type === 'adjust_in') add(t.accountId, own);
    else add(t.accountId, -own);
    if (t.type === 'transfer') add(t.toAccountId, t.toAmount ?? t.amount);
  }
  return bal;
}

/** Live rows, plus deleted accounts/categories that live rows still point to (format 1.3). */
export function exportableSnapshot(snap: Snapshot): Snapshot {
  const tx = snap.transactions.filter((t) => !t.deleted);
  const budgets = snap.budgets.filter((b) => !b.deleted);
  const categories0 = snap.categories.filter((c) => !c.deleted);
  const usedAccounts = new Set<string>();
  const usedCategories = new Set<string>();
  for (const t of tx) {
    usedAccounts.add(t.accountId);
    if (t.toAccountId) usedAccounts.add(t.toAccountId);
    if (t.categoryId) usedCategories.add(t.categoryId);
    if (t.subcategoryId) usedCategories.add(t.subcategoryId);
  }
  for (const b of budgets) {
    if (b.categoryId) usedCategories.add(b.categoryId);
    if (b.accountId) usedAccounts.add(b.accountId);
  }
  for (const c of categories0) if (c.parentId) usedCategories.add(c.parentId);
  // A kept deleted subcategory needs its parent too.
  for (const c of snap.categories) if (usedCategories.has(c.id) && c.parentId) usedCategories.add(c.parentId);
  return {
    accounts: snap.accounts.filter((a) => !a.deleted || usedAccounts.has(a.id)),
    categories: snap.categories.filter((c) => !c.deleted || usedCategories.has(c.id)),
    transactions: tx,
    debts: snap.debts.filter((d) => !d.deleted),
    budgets,
    rates: snap.rates,
    settings: snap.settings.filter((s) => s.key in PORTABLE_SETTINGS),
  };
}

const ACCOUNT_TYPE_ORDER = { regular: 0, savings: 1, debt: 2 } as const;

function sortForExport(s: Snapshot): Snapshot {
  const byOrder = (a: { sortOrder: number; name: string }, b: { sortOrder: number; name: string }) =>
    a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
  const tops = s.categories
    .filter((c) => !c.parentId)
    .sort((a, b) => (a.kind === b.kind ? byOrder(a, b) : a.kind === 'expense' ? -1 : 1));
  const children = (id: string) => s.categories.filter((c) => c.parentId === id).sort(byOrder);
  const treeIds = new Set<string>();
  const categories = tops.flatMap((c) => [c, ...children(c.id)]);
  categories.forEach((c) => treeIds.add(c.id));
  // Orphan subcategories (parent missing) still go out so the reader can report them.
  categories.push(...s.categories.filter((c) => !treeIds.has(c.id)));
  return {
    ...s,
    accounts: [...s.accounts].sort((a, b) => ACCOUNT_TYPE_ORDER[a.type] - ACCOUNT_TYPE_ORDER[b.type] || byOrder(a, b)),
    categories,
    transactions: [...s.transactions].sort(
      (a, b) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '') || b.createdAt.localeCompare(a.createdAt),
    ),
    debts: [...s.debts].sort(
      (a, b) => Number(a.closed) - Number(b.closed) || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'),
    ),
    budgets: [...s.budgets].sort((a, b) => b.month.localeCompare(a.month)),
    rates: [...s.rates].sort((a, b) => b.date.localeCompare(a.date) || a.currency.localeCompare(b.currency)),
  };
}

function table<R>(columns: Column<R>[], rows: R[], ctx: WriteContext): SheetData {
  return {
    values: [columns.map((c) => c.header), ...rows.map((r) => columns.map((c) => c.get(r, ctx)))],
    columns: columns as unknown as Column<never>[],
  };
}

export function snapshotToWorkbook(full: Snapshot, meta: WriteMeta): Workbook {
  const snap = sortForExport(exportableSnapshot(full));
  const accounts = new Map(snap.accounts.map((a) => [a.id, a]));
  const categories = new Map(snap.categories.map((c) => [c.id, c]));
  const debts = new Map(snap.debts.map((d) => [d.id, d]));
  const balances = computeBalances(snap);

  const ctx: WriteContext = {
    accountName: (id) => (id ? (accounts.get(id)?.name ?? '') : ''),
    accountCurrency: (id) => (id ? (accounts.get(id)?.currency ?? '') : ''),
    categoryName: (id) => (id ? (categories.get(id)?.name ?? '') : ''),
    debtPerson: (id) => (id ? (debts.get(id)?.person ?? '') : ''),
    balance: (id) => balances.get(id) ?? 0,
    inMain: (t: Transaction) => {
      if (t.type === 'transfer') return null;
      const v = convert(meta.rates, t.amount, t.currency, meta.mainCurrency);
      return v == null ? null : moneyToCell(v);
    },
  };

  const data = {
    accounts: table(ACCOUNT_COLUMNS, snap.accounts, ctx),
    categories: table(CATEGORY_COLUMNS, snap.categories, ctx),
    transactions: table(TRANSACTION_COLUMNS, snap.transactions, ctx),
    debts: table(DEBT_COLUMNS, snap.debts, ctx),
    budgets: table(BUDGET_COLUMNS, snap.budgets, ctx),
    rates: table(RATE_COLUMNS, snap.rates, ctx),
    settings: table(SETTING_COLUMNS, snap.settings, ctx),
  };

  const amountSum = snap.transactions.reduce((s, t) => s + t.amount, 0);
  const info: Cell[][] = [
    ['Параметр', 'Значение'],
    ['Формат', FORMAT_ID],
    ['Версия формата', FORMAT_VERSION],
    ['Версия схемы БД', meta.schemaVersion],
    ['Версия приложения', meta.appVersion],
    ['Состояние', 'готово'],
    ['Выгружено', meta.exportedAt],
    ['Основная валюта', meta.mainCurrency],
    [`Строк: ${SHEETS.accounts}`, snap.accounts.length],
    [`Строк: ${SHEETS.categories}`, snap.categories.length],
    [`Строк: ${SHEETS.transactions}`, snap.transactions.length],
    [`Строк: ${SHEETS.debts}`, snap.debts.length],
    [`Строк: ${SHEETS.budgets}`, snap.budgets.length],
    [`Строк: ${SHEETS.rates}`, snap.rates.length],
    [`Строк: ${SHEETS.settings}`, snap.settings.length],
    ['Сумма операций, копеек', amountSum],
    ['Контрольная сумма', workbookChecksum(data)],
    [],
    [
      'Памятка',
      'Этот файл — резервная копия приложения «Финансы». Можно смотреть, фильтровать и строить сводные. Правки делайте в приложении; если правите здесь, не трогайте серые колонки.',
    ],
  ];

  return { info: { values: info, columns: null }, ...data };
}

/** Hash of all data sheets as stored, to notice later hand edits (format 2.1). */
export function workbookChecksum(data: Partial<Record<SheetKey, SheetData>>): string {
  const keys: SheetKey[] = ['accounts', 'categories', 'transactions', 'debts', 'budgets', 'rates', 'settings'];
  return checksum(keys.map((k) => JSON.stringify(data[k]?.values ?? [])).join('|'));
}
