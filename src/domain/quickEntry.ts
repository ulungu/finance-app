/**
 * Quick entry line («кофе 120+45 карта вчера»): parses free text into an operation draft.
 * Pure: the caller passes the categories and accounts from the database.
 *
 * Rules:
 * - a number or a calculator expression (120+45, 3*40, 99,90) is the amount; the first one wins;
 * - a leading "+" means income (only income categories are matched then);
 * - a word that starts a category / subcategory name picks it (case-insensitive prefix, at least 2 letters);
 *   an income category makes the operation an income;
 * - a word that starts an account name picks the account (default: the main account);
 * - «карта → нал», «карта на нал» or simply two accounts = transfer from the first to the second;
 * - «сегодня», «вчера», «позавчера», dd.mm or dd.mm.yyyy set the date;
 * - everything else goes to the note.
 */
import { parseAmountExpr } from './calculator';
import type { CurrencyCode } from './currency';
import { addDays } from './period';
import { crossRate, type RateTable } from './rates';
import type { TransactionDraft } from './transactionDraft';
import type { CategoryKind, EntryType } from './types';

export interface QuickCategory {
  id: string;
  name: string;
  kind: CategoryKind;
  parentId: string | null;
  archived?: boolean;
}

export interface QuickAccount {
  id: string;
  name: string;
  currency: CurrencyCode;
  isMain?: boolean;
  archived?: boolean;
}

export type QuickMissing = 'amount' | 'category' | 'toAccount';

export interface QuickParse {
  type: EntryType;
  /** Amount in major units, null when no number was typed. */
  amountMajor: number | null;
  /** The expression as typed (for the chip), e.g. "120+45". */
  amountText: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  accountId: string | null;
  /** True when the account was typed, false when it is the default one. */
  accountTyped: boolean;
  toAccountId: string | null;
  date: string;
  dateTyped: boolean;
  note: string;
  missing: QuickMissing[];
}

const DATE_WORDS: Record<string, number> = { сегодня: 0, вчера: -1, позавчера: -2 };
const ARROWS = new Set(['→', '->', '=>']);
const MIN_MATCH = 2;

/** dd.mm or dd.mm.yy(yy) → ISO date. The year defaults to the latest one that is not in the future. */
export function parseDayMonth(token: string, today: string): string | null {
  const m = /^(\d{1,2})\.(\d{2})(?:\.(\d{2}|\d{4}))?$/.exec(token);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12 || day < 1) return null;
  let year = m[3] ? Number(m[3]) : Number(today.slice(0, 4));
  if (m[3] && m[3].length === 2) year += 2000;
  const daysIn = new Date(year, month, 0).getDate();
  if (day > daysIn) return null;
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (!m[3] && iso > today) return `${year - 1}${iso.slice(4)}`;
  return iso;
}

/** How well a typed word matches a name: 3 exact, 2 start of the name, 1 start of a later word, 0 none. */
export function matchScore(word: string, name: string): number {
  const w = word.toLowerCase();
  const n = name.toLowerCase().trim();
  if (w.length < MIN_MATCH) return 0;
  if (n === w) return 3;
  if (n.startsWith(w)) return 2;
  if (n.split(/[\s\-–—/,.()«»"]+/).some((part) => part.startsWith(w))) return 1;
  return 0;
}

function best<T extends { name: string }>(word: string, items: T[]): { item: T; score: number } | null {
  let found: { item: T; score: number } | null = null;
  for (const item of items) {
    const score = matchScore(word, item.name);
    if (score > (found?.score ?? 0)) found = { item, score };
  }
  return found;
}

export function defaultAccount<A extends QuickAccount>(accounts: A[]): A | null {
  const usable = accounts.filter((a) => !a.archived);
  return usable.find((a) => a.isMain) ?? usable[0] ?? null;
}

export function parseQuickEntry(
  input: string,
  ctx: { categories: QuickCategory[]; accounts: QuickAccount[]; today: string },
): QuickParse {
  let text = input.trim();
  const plus = text.startsWith('+');
  if (plus) text = text.slice(1).trim();
  // "карта→нал" → "карта → нал"
  const tokens = text
    .replace(/(->|=>|→)/g, ' → ')
    .split(/\s+/)
    .filter(Boolean);

  const categories = ctx.categories.filter((c) => !c.archived && (!plus || c.kind === 'income'));
  const accounts = ctx.accounts.filter((a) => !a.archived);
  const byId = new Map(ctx.categories.map((c) => [c.id, c]));

  let amountMajor: number | null = null;
  let amountText: string | null = null;
  let category: QuickCategory | null = null;
  let subcategory: QuickCategory | null = null;
  const typedAccounts: QuickAccount[] = [];
  let arrow = false;
  let date = ctx.today;
  let dateTyped = false;
  const note: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    const low = tok.toLowerCase();

    if (ARROWS.has(tok)) {
      arrow = true;
      continue;
    }
    // «на» between two accounts (or after one) marks a transfer, otherwise it is part of the note.
    if (low === 'на' && typedAccounts.length === 1 && i + 1 < tokens.length) {
      const next = best(tokens[i + 1]!, accounts);
      if (next && next.item.id !== typedAccounts[0]!.id) {
        arrow = true;
        continue;
      }
    }
    if (low in DATE_WORDS) {
      date = addDays(ctx.today, DATE_WORDS[low]!);
      dateTyped = true;
      continue;
    }
    const dm = parseDayMonth(tok, ctx.today);
    if (dm) {
      date = dm;
      dateTyped = true;
      continue;
    }
    if (amountMajor == null) {
      const v = parseAmountExpr(tok);
      if (v != null) {
        amountMajor = v;
        amountText = tok;
        continue;
      }
    }

    // Subcategory of the chosen category first.
    if (category && !subcategory) {
      const sub = best(
        tok,
        categories.filter((c) => c.parentId === category!.id),
      );
      if (sub) {
        subcategory = sub.item;
        continue;
      }
    }

    const cat: { item: QuickCategory; score: number } | null = category ? null : best(tok, categories);
    const acc = typedAccounts.length >= 2 ? null : best(tok, accounts.filter((a) => !typedAccounts.includes(a)));
    // After an arrow only an account makes sense; otherwise the better match wins, a tie goes to the category.
    if (acc && (arrow || !cat || acc.score > cat.score)) {
      typedAccounts.push(acc.item);
      continue;
    }
    if (cat) {
      if (cat.item.parentId) {
        subcategory = cat.item;
        category = byId.get(cat.item.parentId) ?? null;
        if (!category) subcategory = null;
      } else {
        category = cat.item;
      }
      if (category) continue;
    }
    note.push(tok);
  }

  const isTransfer = arrow || typedAccounts.length >= 2;
  const fallback = defaultAccount(accounts);
  let accountId: string | null;
  let toAccountId: string | null = null;
  if (isTransfer) {
    if (typedAccounts.length >= 2) {
      accountId = typedAccounts[0]!.id;
      toAccountId = typedAccounts[1]!.id;
    } else if (typedAccounts.length === 1) {
      // «→ нал 100»: from the main account to the typed one.
      const to = typedAccounts[0]!;
      toAccountId = to.id;
      accountId = (fallback && fallback.id !== to.id ? fallback : accounts.find((a) => a.id !== to.id))?.id ?? null;
    } else {
      accountId = fallback?.id ?? null;
    }
  } else {
    accountId = typedAccounts[0]?.id ?? fallback?.id ?? null;
  }

  const type: EntryType = isTransfer ? 'transfer' : plus || category?.kind === 'income' ? 'income' : 'expense';
  const missing: QuickMissing[] = [];
  if (amountMajor == null) missing.push('amount');
  if (type === 'transfer' ? !toAccountId : !category) missing.push(type === 'transfer' ? 'toAccount' : 'category');

  return {
    type,
    amountMajor,
    amountText,
    categoryId: isTransfer ? null : (category?.id ?? null),
    subcategoryId: isTransfer ? null : (subcategory?.id ?? null),
    accountId,
    accountTyped: typedAccounts.length > 0,
    toAccountId,
    date,
    dateTyped,
    note: (isTransfer && category ? [category.name, ...note] : note).join(' '),
    missing,
  };
}

/**
 * Draft for buildTransaction(): the same path the operation window uses.
 * Transfers between currencies take the official cross rate through PRB.
 */
export function quickToDraft(p: QuickParse, accounts: QuickAccount[], rates: RateTable): TransactionDraft {
  const from = accounts.find((a) => a.id === p.accountId) ?? null;
  const to = accounts.find((a) => a.id === p.toAccountId) ?? null;
  const rate = p.type === 'transfer' && from && to && from.currency !== to.currency ? crossRate(rates, from.currency, to.currency) : null;
  return {
    type: p.type,
    date: p.date,
    accountId: from?.id ?? null,
    accountCurrency: from?.currency ?? null,
    categoryId: p.categoryId,
    subcategoryId: p.subcategoryId,
    toAccountId: to?.id ?? null,
    toAccountCurrency: to?.currency ?? null,
    amountMajor: p.amountMajor ?? 0,
    note: p.note,
    rate,
    creditedOverride: null,
  };
}

/** True when the text looks like an operation to record, not a search (starts with a number or "+number"). */
export { parseAmountExpr };

export function looksLikeEntry(text: string): boolean {
  return /^\+?\s*\d/.test(text.trim());
}
