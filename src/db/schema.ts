/**
 * SQLite schema (Drizzle ORM).
 *
 * Conventions:
 * - ids are UUID strings (see domain/id.ts) so backups to Google Sheets can be restored safely;
 * - money is INTEGER minor units (kopecks/cents), never REAL;
 * - every syncable row has created_at / updated_at (ISO strings) and a soft-delete flag `deleted`;
 * - dates of operations are local ISO dates "YYYY-MM-DD" (time is optional, kept separately).
 *
 * After editing this file run `npm run db:generate` to create a new migration in ./drizzle.
 */
import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { CURRENCIES } from '@/domain/currency';
import {
  ACCOUNT_TYPES,
  CATEGORY_KINDS,
  DEBT_DIRECTIONS,
  RATE_SOURCES,
  TRANSACTION_TYPES,
} from '@/domain/types';

const syncColumns = {
  createdAt: text('created_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  updatedAt: text('updated_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  deleted: integer('deleted', { mode: 'boolean' }).notNull().default(false),
};

export const accounts = sqliteTable('accounts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type', { enum: ACCOUNT_TYPES }).notNull().default('regular'),
  currency: text('currency', { enum: CURRENCIES }).notNull(),
  icon: text('icon').notNull().default('wallet'),
  color: text('color').notNull().default('#4B57C8'),
  description: text('description'),
  /**
   * Opening balance, signed. Current balance = initialBalance + sum of operations.
   * Debt accounts keep a negative balance (amount owed).
   */
  initialBalance: integer('initial_balance').notNull().default(0),
  creditLimit: integer('credit_limit'),
  /** Savings goal (v2). */
  goalAmount: integer('goal_amount'),
  includeInTotal: integer('include_in_total', { mode: 'boolean' }).notNull().default(true),
  isMain: integer('is_main', { mode: 'boolean' }).notNull().default(false),
  archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  ...syncColumns,
});

export const categories = sqliteTable(
  'categories',
  {
    id: text('id').primaryKey(),
    kind: text('kind', { enum: CATEGORY_KINDS }).notNull(),
    name: text('name').notNull(),
    icon: text('icon').notNull().default('tag'),
    color: text('color').notNull().default('#4B57C8'),
    /** Null for top-level categories, otherwise the parent category id (subcategory). */
    parentId: text('parent_id'),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    ...syncColumns,
  },
  (t) => [index('categories_parent_idx').on(t.parentId)],
);

/**
 * One row per operation.
 * - expense/income: accountId + categoryId (+ subcategoryId), amount in `currency`.
 *   If `currency` differs from the account currency, `accountAmount` holds the converted value
 *   and `rate` the rate used.
 * - transfer: accountId (from) -> toAccountId, `amount` debited, `toAmount` credited,
 *   `rate` = toAmount / amount (editable by hand, e.g. exchange office rate).
 */
export const transactions = sqliteTable(
  'transactions',
  {
    id: text('id').primaryKey(),
    type: text('type', { enum: TRANSACTION_TYPES }).notNull(),
    date: text('date').notNull(),
    time: text('time'),
    accountId: text('account_id').notNull(),
    categoryId: text('category_id'),
    subcategoryId: text('subcategory_id'),
    amount: integer('amount').notNull(),
    currency: text('currency', { enum: CURRENCIES }).notNull(),
    accountAmount: integer('account_amount'),
    toAccountId: text('to_account_id'),
    toAmount: integer('to_amount'),
    rate: real('rate'),
    note: text('note'),
    /** Set when the operation was created from repaying a personal debt. */
    debtId: text('debt_id'),
    ...syncColumns,
  },
  (t) => [
    index('transactions_date_idx').on(t.date),
    index('transactions_account_idx').on(t.accountId),
    index('transactions_to_account_idx').on(t.toAccountId),
    index('transactions_category_idx').on(t.categoryId),
  ],
);

/** Personal debts (вкладка «Долги»): loans to and from people. */
export const debts = sqliteTable('debts', {
  id: text('id').primaryKey(),
  person: text('person').notNull(),
  direction: text('direction', { enum: DEBT_DIRECTIONS }).notNull(),
  amount: integer('amount').notNull(),
  currency: text('currency', { enum: CURRENCIES }).notNull(),
  dueDate: text('due_date'),
  comment: text('comment'),
  repaidAmount: integer('repaid_amount').notNull().default(0),
  closed: integer('closed', { mode: 'boolean' }).notNull().default(false),
  includeInFinances: integer('include_in_finances', { mode: 'boolean' }).notNull().default(true),
  ...syncColumns,
});

/**
 * Monthly plan, in the main currency. `month` is "YYYY-MM".
 * A row targets either a category (expense limit or expected income) or a savings account (planned deposit).
 * A value stays in force for later months until a newer row for the same target replaces it.
 */
export const budgets = sqliteTable(
  'budgets',
  {
    id: text('id').primaryKey(),
    month: text('month').notNull(),
    categoryId: text('category_id'),
    accountId: text('account_id'),
    limitAmount: integer('limit_amount').notNull(),
    ...syncColumns,
  },
  (t) => [index('budgets_month_idx').on(t.month)],
);

/** Exchange rates: price of 1 unit of `currency` in PRB on `date`. */
export const rates = sqliteTable(
  'rates',
  {
    date: text('date').notNull(),
    currency: text('currency', { enum: CURRENCIES }).notNull(),
    rateToPrb: real('rate_to_prb').notNull(),
    source: text('source', { enum: RATE_SOURCES }).notNull(),
    updatedAt: text('updated_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (t) => [primaryKey({ columns: [t.date, t.currency] })],
);

/** Key/value app settings (theme, main currency, last sync time, ...). Values are JSON. */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  /** Set by a trigger when a synced (portable) setting changes; see drizzle/0002 and services/sync. */
  updatedAt: text('updated_at').notNull().default('1970-01-01T00:00:00.000Z'),
});

/**
 * Rows changed on this phone and not yet sent to Supabase. Filled by SQLite triggers (drizzle/0002),
 * so repositories need no changes. `rowKey` is the id; for rates "date|currency", for settings the key.
 * `version` grows with every change, so a row edited again while a push is in flight stays queued.
 */
export const syncOutbox = sqliteTable(
  'sync_outbox',
  {
    tbl: text('tbl').notNull(),
    rowKey: text('row_key').notNull(),
    version: integer('version').notNull(),
  },
  (t) => [primaryKey({ columns: [t.tbl, t.rowKey] })],
);

/**
 * Device-bound sync bookkeeping (user the data is linked to, last pull time, ...).
 * While a row with key "applying" exists the outbox triggers are silent: used when writing rows from the cloud.
 */
export const syncState = sqliteTable('sync_state', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type Debt = typeof debts.$inferSelect;
export type NewDebt = typeof debts.$inferInsert;
export type Budget = typeof budgets.$inferSelect;
export type Rate = typeof rates.$inferSelect;
