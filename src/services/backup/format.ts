/**
 * Backup format v1 (see «Формат бэкапа.md» in the project files): the one place that knows
 * sheet names, column headers, enum labels and how each column maps to a database field.
 */
import type { Account, Budget, Category, Debt, Rate, Transaction } from '@/db/schema';
import { CURRENCIES, type CurrencyCode } from '@/domain/currency';
import {
  boolToCell,
  dateToSerial,
  moneyToCell,
  parseBool,
  parseDate,
  parseMoney,
  parseNumber,
  text,
  type Cell,
} from './cells';

export const FORMAT_ID = 'fintrack-backup';
export const FORMAT_VERSION = 1;

export interface SettingRow {
  key: string;
  value: string;
}

/** Everything a backup holds: rows exactly as stored in SQLite. */
export interface Snapshot {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  debts: Debt[];
  budgets: Budget[];
  rates: Rate[];
  settings: SettingRow[];
}

/** Settings that travel with the data. Device-bound ones (PIN, last backup, sheet id) never do. */
export const PORTABLE_SETTINGS: Record<string, string> = {
  mainCurrency: 'Основная валюта',
  theme: 'Тема',
  ratesUpdatedAt: 'Курсы обновлены',
  monthStartDay: 'Начало месяца',
  startScreen: 'Начальный экран',
  numberFormat: 'Формат чисел',
  regularPayments: 'Регулярные платежи',
  regularHandled: 'Регулярные платежи: учтённые месяцы',
  accountInterest: 'Проценты по счетам',
  interestHandled: 'Проценты: учтённые выплаты',
};

export const SHEETS = {
  info: 'Инфо',
  accounts: 'Счета',
  categories: 'Категории',
  transactions: 'Операции',
  debts: 'Долги',
  budgets: 'Бюджет',
  rates: 'Курсы',
  settings: 'Настройки',
} as const;
export type SheetKey = keyof typeof SHEETS;

/** Enum labels shown in the sheet; codes are accepted on read too. */
export const ENUMS = {
  accountType: { regular: 'Обычный', debt: 'Долговой', savings: 'Накопительный' },
  categoryKind: { expense: 'Расход', income: 'Доход' },
  txType: { expense: 'Расход', income: 'Доход', transfer: 'Перевод', debt_in: 'Долг: получено', debt_out: 'Долг: отдано', adjust_in: 'Корректировка: +', adjust_out: 'Корректировка: −' },
  debtDirection: { i_owe: 'Я должна', owed_to_me: 'Мне должны' },
  rateSource: { bank: 'Банк', manual: 'Вручную' },
} as const;

export function enumLabel<K extends keyof typeof ENUMS>(kind: K, code: string): string {
  return (ENUMS[kind] as Record<string, string>)[code] ?? code;
}

export function parseEnum<K extends keyof typeof ENUMS>(kind: K, v: Cell): keyof (typeof ENUMS)[K] | null {
  const s = text(v).toLowerCase();
  for (const [code, label] of Object.entries(ENUMS[kind])) {
    if (s === code.toLowerCase() || s === (label as string).toLowerCase()) return code as keyof (typeof ENUMS)[K];
  }
  return null;
}

export function parseCurrency(v: Cell): CurrencyCode | null {
  const s = text(v).toUpperCase();
  return (CURRENCIES as readonly string[]).includes(s) ? (s as CurrencyCode) : null;
}

/** Lookups the writer needs for the human-readable (ⓘ) columns. */
export interface WriteContext {
  accountName: (id: string | null) => string;
  accountCurrency: (id: string | null) => string;
  categoryName: (id: string | null) => string;
  debtPerson: (id: string | null) => string;
  balance: (accountId: string) => number;
  inMain: (tx: Transaction) => number | null;
}

/**
 * Column of a data sheet.
 * - `get` produces the cell for export;
 * - `info` columns are written for people and ignored on restore;
 * - `required` columns must exist in the header for the sheet to be readable.
 */
export interface Column<R> {
  header: string;
  get: (row: R, ctx: WriteContext) => Cell;
  info?: boolean;
  required?: boolean;
  /** Spreadsheet number format for the column. */
  format?: 'date' | 'money' | 'rate';
  /** Grey service column at the end (ids, timestamps). */
  service?: boolean;
}

const s = (v: string | null | undefined): Cell => v ?? '';
const money = (v: number | null | undefined): Cell => (v == null ? '' : moneyToCell(v));
const date = (v: string | null | undefined): Cell => (v ? dateToSerial(v) : '');

const stamps = <R extends { createdAt: string; updatedAt: string }>(): Column<R>[] => [
  { header: 'Создано', get: (r) => r.createdAt, service: true },
  { header: 'Изменено', get: (r) => r.updatedAt, service: true },
];

export const ACCOUNT_COLUMNS: Column<Account>[] = [
  { header: 'Название', get: (r) => r.name, required: true },
  { header: 'Тип', get: (r) => enumLabel('accountType', r.type), required: true },
  { header: 'Валюта', get: (r) => r.currency, required: true },
  // Debt accounts keep a negative balance; the sheet shows the amount owed as a positive number.
  { header: 'Начальный остаток', get: (r) => moneyToCell(r.type === 'debt' ? -r.initialBalance : r.initialBalance), format: 'money' },
  { header: 'Кредитный лимит', get: (r) => money(r.creditLimit), format: 'money' },
  { header: 'Цель', get: (r) => money(r.goalAmount), format: 'money' },
  { header: 'В общем балансе', get: (r) => boolToCell(r.includeInTotal) },
  { header: 'Основной', get: (r) => boolToCell(r.isMain) },
  { header: 'Архив', get: (r) => boolToCell(r.archived) },
  { header: 'Описание', get: (r) => s(r.description) },
  { header: 'Иконка', get: (r) => r.icon },
  { header: 'Цвет', get: (r) => r.color },
  { header: 'Порядок', get: (r) => r.sortOrder },
  { header: 'Остаток сейчас', get: (r, c) => moneyToCell(c.balance(r.id)), info: true, format: 'money' },
  { header: 'Удалено', get: (r) => boolToCell(r.deleted) },
  ...stamps<Account>(),
  { header: 'ID', get: (r) => r.id, required: true, service: true },
];

export const CATEGORY_COLUMNS: Column<Category>[] = [
  { header: 'Тип', get: (r) => enumLabel('categoryKind', r.kind), required: true },
  { header: 'Категория', get: (r, c) => (r.parentId ? c.categoryName(r.parentId) : ''), info: true },
  { header: 'Название', get: (r) => r.name, required: true },
  { header: 'Иконка', get: (r) => r.icon },
  { header: 'Цвет', get: (r) => r.color },
  { header: 'Архив', get: (r) => boolToCell(r.archived) },
  { header: 'Порядок', get: (r) => r.sortOrder },
  { header: 'Удалено', get: (r) => boolToCell(r.deleted) },
  ...stamps<Category>(),
  { header: 'ID родителя', get: (r) => s(r.parentId), service: true },
  { header: 'ID', get: (r) => r.id, required: true, service: true },
];

export const TRANSACTION_COLUMNS: Column<Transaction>[] = [
  { header: 'Дата', get: (r) => date(r.date), required: true, format: 'date' },
  { header: 'Время', get: (r) => s(r.time) },
  { header: 'Тип', get: (r) => enumLabel('txType', r.type), required: true },
  { header: 'Счёт', get: (r, c) => c.accountName(r.accountId), info: true },
  { header: 'Категория', get: (r, c) => c.categoryName(r.categoryId), info: true },
  { header: 'Подкатегория', get: (r, c) => c.categoryName(r.subcategoryId), info: true },
  { header: 'Сумма', get: (r) => moneyToCell(r.amount), required: true, format: 'money' },
  { header: 'Валюта', get: (r) => r.currency, required: true },
  { header: 'Сумма по счёту', get: (r) => money(r.accountAmount), format: 'money' },
  { header: 'На счёт', get: (r, c) => c.accountName(r.toAccountId), info: true },
  { header: 'Сумма зачисления', get: (r) => money(r.toAmount), format: 'money' },
  { header: 'Валюта зачисления', get: (r, c) => (r.toAccountId ? c.accountCurrency(r.toAccountId) : ''), info: true },
  { header: 'Курс', get: (r) => r.rate ?? '', format: 'rate' },
  { header: 'Заметка', get: (r) => s(r.note) },
  { header: 'Долг', get: (r, c) => c.debtPerson(r.debtId), info: true },
  { header: 'В основной валюте', get: (r, c) => c.inMain(r) ?? '', info: true, format: 'money' },
  ...stamps<Transaction>(),
  { header: 'ID счёта', get: (r) => r.accountId, required: true, service: true },
  { header: 'ID категории', get: (r) => s(r.categoryId), service: true },
  { header: 'ID подкатегории', get: (r) => s(r.subcategoryId), service: true },
  { header: 'ID счёта-получателя', get: (r) => s(r.toAccountId), service: true },
  { header: 'ID долга', get: (r) => s(r.debtId), service: true },
  { header: 'ID', get: (r) => r.id, required: true, service: true },
];

export const DEBT_COLUMNS: Column<Debt>[] = [
  { header: 'Кто', get: (r) => r.person, required: true },
  { header: 'Направление', get: (r) => enumLabel('debtDirection', r.direction), required: true },
  { header: 'Сумма', get: (r) => moneyToCell(r.amount), required: true, format: 'money' },
  { header: 'Валюта', get: (r) => r.currency, required: true },
  { header: 'Возвращено', get: (r) => moneyToCell(r.repaidAmount), format: 'money' },
  { header: 'Осталось', get: (r) => moneyToCell(Math.max(r.amount - r.repaidAmount, 0)), info: true, format: 'money' },
  { header: 'Вернуть до', get: (r) => date(r.dueDate), format: 'date' },
  { header: 'Закрыт', get: (r) => boolToCell(r.closed) },
  { header: 'В моих финансах', get: (r) => boolToCell(r.includeInFinances) },
  { header: 'Комментарий', get: (r) => s(r.comment) },
  ...stamps<Debt>(),
  { header: 'ID', get: (r) => r.id, required: true, service: true },
];

export const BUDGET_COLUMNS: Column<Budget>[] = [
  { header: 'Месяц', get: (r) => r.month, required: true },
  {
    header: 'Категория',
    get: (r, c) => (r.categoryId ? c.categoryName(r.categoryId) : r.accountId ? c.accountName(r.accountId) : 'Все расходы'),
    info: true,
  },
  { header: 'Лимит', get: (r) => moneyToCell(r.limitAmount), required: true, format: 'money' },
  ...stamps<Budget>(),
  { header: 'ID категории', get: (r) => s(r.categoryId), service: true },
  // Added after the format note: plans for savings accounts. Optional column, so the format version stays 1.
  { header: 'ID счёта', get: (r) => s(r.accountId), service: true },
  { header: 'ID', get: (r) => r.id, required: true, service: true },
];

export const RATE_COLUMNS: Column<Rate>[] = [
  { header: 'Дата', get: (r) => dateToSerial(r.date), required: true, format: 'date' },
  { header: 'Валюта', get: (r) => r.currency, required: true },
  { header: 'Курс к PRB', get: (r) => r.rateToPrb, required: true, format: 'rate' },
  { header: 'Источник', get: (r) => enumLabel('rateSource', r.source) },
  { header: 'Изменено', get: (r) => r.updatedAt, service: true },
];

export const SETTING_COLUMNS: Column<SettingRow>[] = [
  { header: 'Настройка', get: (r) => PORTABLE_SETTINGS[r.key] ?? r.key, info: true },
  {
    header: 'Значение',
    get: (r) => {
      try {
        const v: unknown = JSON.parse(r.value);
        return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : r.value;
      } catch {
        return r.value;
      }
    },
    info: true,
  },
  { header: 'Ключ', get: (r) => r.key, required: true, service: true },
  { header: 'Значение JSON', get: (r) => r.value, required: true, service: true },
];

export { parseBool, parseDate, parseMoney, parseNumber };
