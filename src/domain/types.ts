/** Enumerations shared between the DB schema and the UI. */
export const ACCOUNT_TYPES = ['regular', 'debt', 'savings'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const CATEGORY_KINDS = ['expense', 'income'] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

export const TRANSACTION_TYPES = ['expense', 'income', 'transfer'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/** Personal debts: "i_owe" = я должна, "owed_to_me" = мне должны. */
export const DEBT_DIRECTIONS = ['i_owe', 'owed_to_me'] as const;
export type DebtDirection = (typeof DEBT_DIRECTIONS)[number];

export const RATE_SOURCES = ['bank', 'manual'] as const;
export type RateSource = (typeof RATE_SOURCES)[number];

export type ThemePreference = 'light' | 'dark' | 'system';
