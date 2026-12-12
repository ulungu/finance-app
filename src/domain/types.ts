/** Enumerations shared between the DB schema and the UI. */
export const ACCOUNT_TYPES = ['regular', 'debt', 'savings'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const CATEGORY_KINDS = ['expense', 'income'] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

/**
 * Stored operation types. debt_in / debt_out move money on an account because of a personal debt
 * (borrowed or repaid to me / lent or repaid by me); they are not counted as income or expenses.
 * adjust_in / adjust_out record a manual correction of an account balance («Корректировка»):
 * they change the balance but are not income, expenses or budget.
 */
export const TRANSACTION_TYPES = ['expense', 'income', 'transfer', 'debt_in', 'debt_out', 'adjust_in', 'adjust_out'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/** Types the user enters on the operation screen. */
export const ENTRY_TYPES = ['expense', 'income', 'transfer'] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

export function isDebtType(t: TransactionType): t is 'debt_in' | 'debt_out' {
  return t === 'debt_in' || t === 'debt_out';
}

export function isAdjustmentType(t: TransactionType): t is 'adjust_in' | 'adjust_out' {
  return t === 'adjust_in' || t === 'adjust_out';
}

/** Types that add money to the account they are recorded on. */
export const INFLOW_TYPES: readonly TransactionType[] = ['income', 'debt_in', 'adjust_in'];

/** Personal debts: "i_owe" = я должна, "owed_to_me" = мне должны. */
export const DEBT_DIRECTIONS = ['i_owe', 'owed_to_me'] as const;
export type DebtDirection = (typeof DEBT_DIRECTIONS)[number];

export const RATE_SOURCES = ['bank', 'manual'] as const;
export type RateSource = (typeof RATE_SOURCES)[number];

export type ThemePreference = 'light' | 'dark' | 'system';

/** Tabs that can be chosen as the start screen. */
export const START_SCREENS = ['transactions', 'overview', 'accounts', 'categories', 'budget', 'calendar'] as const;
export type StartScreen = (typeof START_SCREENS)[number];
