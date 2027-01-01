/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { budgetMonth, KNOWN_CURRENCIES, parseDecimal, parseSnapshot, type RawDest, type RawOperation, type RawSnapshot } from '../import1money';
import { importId, missingCurrencies, NEW_CATEGORY, planImport, reviewProblems, type ExistingData, type ImportOptions, type TransactionRow } from '../import1moneyPlan';

// Invented data: never put rows of a real backup here.
const dest = (id: string, type: number, name: string, rest: Partial<RawDest> = {}): RawDest => ({
  id, type, name, currency: '10409', color: -1, description: null, archived: 0, balance: null, limit: null, goal: null,
  inTotal: null, accountOrder: null, categoryOrder: null, parentId: null, ...rest,
});
const at = (day: number, hour = 12) => String(new Date(2026, 4, day, hour).getTime());
const op = (id: string, type: number, accountId: string, destId: string, amount: string, rest: Partial<RawOperation> = {}): RawOperation => ({
  id, type, at: at(10), scheduled: 0, accountId, destId, amount, destAmount: amount, note: null, ...rest,
});

const raw = (rest: Partial<RawSnapshot> = {}): RawSnapshot => ({
  exportedAt: '2026-06-01T00:00:00.000Z',
  budgetPeriodType: 2,
  dests: [
    dest('1', 0, 'Карта', { balance: '-50.5', accountOrder: 0, inTotal: 1 }),
    dest('2', 2, 'Копилка', { balance: '10', accountOrder: 1, inTotal: 0, currency: '10118' }),
    dest('3', 4, 'Все счета', { inTotal: 1 }),
    dest('4', 0, 'Зарплата'),
    dest('5', 1, 'Досуг ', { categoryOrder: 0 }),
    dest('6', 1, 'Спортзал', { parentId: '5' }),
  ],
  operations: [
    op('11', 1, '1', '4', '200'),
    op('12', 0, '1', '5', '20.25', { at: at(11, 9), note: ' кино ' }),
    op('13', 0, '1', '6', '30'),
    op('14', 2, '1', '2', '16', { destAmount: '1' }),
  ],
  budgets: [],
  ...rest,
});
const EMPTY: ExistingData = { accounts: [], categories: [], transactions: [], budgets: [] };
const options = (rest: Partial<ImportOptions> = {}): ImportOptions => ({ mode: 'merge', currencies: KNOWN_CURRENCIES, mainCurrency: 'PRB', ...rest });

const existingTx = (id: string, rest: Partial<TransactionRow> = {}): TransactionRow => ({
  id, type: 'expense', date: '2026-05-11', time: null, accountId: 'card', categoryId: null, subcategoryId: null, amount: 2025,
  currency: 'PRB', accountAmount: null, toAccountId: null, toAmount: null, rate: null, note: null, deleted: false, createdAt: '', ...rest,
});
const withCard = (transactions: TransactionRow[] = []): ExistingData => ({
  ...EMPTY,
  accounts: [{
    id: 'card', name: 'карта', type: 'regular', currency: 'PRB', icon: 'cash', color: '#111111', description: null, initialBalance: 50000,
    creditLimit: null, goalAmount: null, includeInTotal: true, isMain: true, archived: false, sortOrder: 0, deleted: false,
  }],
  transactions,
});

test('amounts are read exactly', () => {
  assert.equal(parseDecimal('-109.79'), -10979);
  assert.equal(parseDecimal('0.5'), 50);
  assert.equal(parseDecimal('3.335'), 334);
  assert.equal(parseDecimal('1e5'), null);
  assert.equal(parseDecimal(''), null);
});

test('accounts and categories are told apart although their type numbers overlap', () => {
  const d = parseSnapshot(raw());
  assert.deepEqual(d.accounts.map((a) => [a.name, a.type, a.balance]), [['Карта', 'regular', -5050 + 20000 - 2025 - 3000 - 1600], ['Копилка', 'savings', 1100]]);
  assert.deepEqual(d.categories.map((c) => [c.name, c.kind, c.parentId]), [['Досуг', 'expense', null], ['Зарплата', 'income', null], ['Спортзал', 'expense', '5']]);
  assert.deepEqual(d.problems, []);
});

test('unclear operations go to problems and can be completed by the person', () => {
  const d = parseSnapshot(raw({
    operations: [
      op('21', 0, '1', '99', '5'),
      op('22', 7, '1', '5', '5'),
      op('23', 0, '98', '5', 'abc', { at: null }),
      op('24', 0, '1', '4', '5'),
      op('25', 0, '1', '5', '5', { scheduled: 1 }),
    ],
  }));
  assert.equal(d.operations.length, 0);
  assert.deepEqual(d.problems.map((p) => p.reasons), [['no_category'], ['unknown_type'], ['bad_date', 'bad_amount', 'no_account'], ['no_category'], ['scheduled']]);
  const plan = planImport(d, EMPTY, options({ resolutions: { '21': { categoryId: '6' }, '22': 'skip', '23': { accountId: '1' }, '25': { confirmed: true } } }));
  assert.deepEqual(plan.transactions.map((t) => t.id), [importId('operation', '21'), importId('operation', '25')]);
  assert.equal(plan.transactions[0]!.categoryId, importId('category', '5'));
  assert.equal(plan.transactions[0]!.subcategoryId, importId('category', '6'));
  assert.deepEqual(plan.summary.unresolved.map((p) => p.sourceId), ['22', '23', '24']);
});

test('decisions are applied step by step, and «Из 1Money» is created only when it is used', () => {
  const d = parseSnapshot(raw({ operations: [op('51', 0, '1', '99', 'x')] }));
  assert.deepEqual(reviewProblems(d, { '51': { categoryId: NEW_CATEGORY.expense } })[0]!.reasons, ['bad_amount']);
  const plan = planImport(d, EMPTY, options({ resolutions: { '51': { categoryId: NEW_CATEGORY.expense, amount: 700 } } }));
  assert.deepEqual(plan.transactions.map((t) => [t.amount, t.categoryId]), [[700, importId('category', NEW_CATEGORY.expense)]]);
  assert.equal(plan.categories.filter((c) => c.name === 'Из 1Money').length, 1);
  assert.equal(planImport(d, EMPTY, options({ resolutions: { '51': 'skip' } })).categories.length, 3);
});

test('an expense without a category can become a correction; leaving it out is visible in the balance', () => {
  const d = parseSnapshot(raw({ operations: [op('41', 0, '1', '1', '5')] }));
  assert.deepEqual(d.problems.map((p) => p.reasons), [['no_category']]);
  const fixed = planImport(d, EMPTY, options({ resolutions: { '41': { adjustment: true } } }));
  assert.deepEqual([fixed.transactions[0]!.type, fixed.transactions[0]!.categoryId, fixed.summary.added.adjustment], ['adjust_out', null, 1]);
  assert.equal(fixed.summary.accounts[0]!.after, fixed.summary.accounts[0]!.fileBalance);
  const left = planImport(d, EMPTY, options()).summary.accounts[0]!;
  assert.equal(left.after - left.fileBalance, 500);
});

test('a problem the person has already sorted out is not asked again', () => {
  const d = parseSnapshot(raw({ operations: [op('41', 0, '1', '1', '5')] }));
  const p = planImport(d, EMPTY, options({ resolutions: { '41': { adjustment: true } } }));
  const again = planImport(d, { accounts: p.accounts, categories: p.categories, transactions: p.transactions, budgets: p.budgets }, options());
  assert.deepEqual([again.summary.alreadyImported, again.summary.unresolved, again.transactions], [1, [], []]);
});

test('an expense written onto another account is a transfer; such an income is left to the person', () => {
  const d = parseSnapshot(raw({ operations: [op('42', 0, '1', '2', '16', { destAmount: '1' }), op('43', 1, '1', '2', '16', { destAmount: '1' })] }));
  assert.deepEqual(d.operations.map((o) => [o.type, o.amount, o.toAmount, o.toAccountId, o.categoryId]), [['transfer', 1600, 100, '2', null]]);
  assert.deepEqual(d.problems.map((p) => [p.sourceId, p.reasons, p.known.toAccountId]), [['43', ['account_as_category'], '2']]);
  const e = planImport(d, EMPTY, options({ resolutions: { '43': { categoryId: '4' } } })).transactions[1]!;
  assert.deepEqual([e.type, e.toAccountId, e.toAmount], ['income', null, null]);
});

test('plans are written only for months where they change', () => {
  assert.equal(budgetMonth(106), '2026-12');
  const d = parseSnapshot(raw({
    budgets: [
      { period: 100, destId: '5', amount: '10' }, { period: 101, destId: '5', amount: '10' },
      { period: 103, destId: '5', amount: '7' }, { period: 103, destId: '6', amount: '7' },
    ],
  }));
  assert.deepEqual(d.budgets, [
    { categoryId: '5', month: '2026-06', limit: 1000 },
    { categoryId: '5', month: '2026-08', limit: 0 },
    { categoryId: '5', month: '2026-09', limit: 700 },
  ]);
  assert.equal(d.budgetsSkipped, 1);
});

test('empty app: everything is added and balances equal the file', () => {
  const plan = planImport(parseSnapshot(raw()), EMPTY, options());
  assert.deepEqual(plan.summary.added, { expense: 2, income: 1, transfer: 1, adjustment: 0 });
  for (const a of plan.summary.accounts) assert.equal(a.after, a.fileBalance);
  const transfer = plan.transactions.find((t) => t.type === 'transfer')!;
  assert.deepEqual([transfer.currency, transfer.toAmount, transfer.rate], ['PRB', 100, 100 / 1600]);
  assert.equal(plan.accounts.filter((a) => a.isMain).length, 1);
});

test('merge keeps the balance shown in the app and skips operations it already has', () => {
  const plan = planImport(parseSnapshot(raw()), withCard([existingTx('mine')]), options());
  const card = plan.summary.accounts[0]!;
  assert.deepEqual([card.status, card.before, card.after], ['matched', 47975, 47975]);
  assert.deepEqual(plan.summary.duplicates.map((x) => [x.operation.sourceId, x.existingId]), [['12', 'mine']]);
  assert.equal(plan.accounts.find((a) => a.id === 'card')!.initialBalance, 50000 - (20000 - 3000 - 1600));
  assert.equal(planImport(parseSnapshot(raw()), withCard([existingTx('mine')]), options({ keepDuplicates: new Set(['12']) })).transactions.length, 4);
});

test('one entered operation hides only one of two equal operations in the file', () => {
  const twice = raw({ operations: [op('31', 0, '1', '5', '20.25', { at: at(11) }), op('32', 0, '1', '5', '20.25', { at: at(11, 15) })] });
  const plan = planImport(parseSnapshot(twice), withCard([existingTx('mine')]), options());
  assert.equal(plan.summary.duplicates.length, 1);
  assert.equal(plan.transactions.length, 1);
});

/** What the database holds after a plan is applied to an app without data. */
const applied = (data: ReturnType<typeof parseSnapshot>): ExistingData => {
  const p = planImport(data, EMPTY, options());
  return { accounts: p.accounts, categories: p.categories, transactions: p.transactions, budgets: p.budgets };
};

test('importing again adds only new operations, and the balance follows them', () => {
  const first = applied(parseSnapshot(raw()));
  const again = planImport(parseSnapshot(raw()), first, options());
  assert.equal(again.summary.alreadyImported, 4);
  assert.deepEqual([again.accounts, again.categories, again.transactions, again.budgets], [[], [], [], []]);
  const more = parseSnapshot(raw({ operations: [...raw().operations, op('15', 0, '1', '5', '1')] }));
  const plan = planImport(more, first, options());
  assert.equal(plan.transactions.length, 1);
  for (const a of plan.summary.accounts) assert.equal(a.after, a.fileBalance);
});

test('replace removes what is not in the file and takes its balances', () => {
  const app = withCard([existingTx('mine')]);
  app.categories.push({ id: 'old', kind: 'expense', name: 'Старая', icon: 'tag', color: '#111111', parentId: null, archived: false, sortOrder: 0, deleted: false });
  const plan = planImport(parseSnapshot(raw()), app, options({ mode: 'replace' }));
  assert.deepEqual(plan.remove, { accounts: [], categories: ['old'], transactions: ['mine'], budgets: [] });
  assert.equal(plan.transactions.length, 4);
  for (const a of plan.summary.accounts) assert.equal(a.after, a.fileBalance);
  assert.equal(plan.accounts.find((a) => a.name === 'карта')!.id, 'card');
});

test('an unknown currency must be chosen first', () => {
  const d = parseSnapshot(raw());
  assert.deepEqual(missingCurrencies(d, { '10409': 'MDL' }), ['10118']);
  assert.throws(() => planImport(d, EMPTY, options({ currencies: { '10409': 'MDL' } })));
});

test('ids are valid, stable and different for every kind', () => {
  const id = importId('operation', '400000000000123');
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(id, importId('account', '400000000000123'));
  assert.notEqual(importId('budget', '5', 1), importId('budget', '5', 2));
});
