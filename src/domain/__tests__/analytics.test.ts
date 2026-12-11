/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { capitalHistory, capitalSince, dailyExpenses, planFact, type AnTx, type Money } from '../analytics';
import { budgetTotals } from '../budget';

const m: Money = { main: 'PRB', rates: {} };

const tx = (over: Partial<AnTx>): AnTx => ({
  type: 'expense',
  date: '2026-12-01',
  accountId: 'card',
  toAccountId: null,
  categoryId: null,
  subcategoryId: null,
  amount: 100,
  currency: 'PRB',
  accountAmount: null,
  toAmount: null,
  ...over,
});

test('plan and fact: only expense limits, not income or savings plans', () => {
  const limits = new Map([
    ['food', 3000],
    ['salary', 18000],
    ['a:piggy', 5000],
  ]);
  const rows = planFact(new Map([['food', 1000]]), limits, 0.5, new Set(['food']));
  assert.deepEqual(rows.map((r) => r.categoryId), ['food']);
  assert.equal(rows[0]!.spent, 1000);
  // Without the set of expense categories the old behaviour stays (income plan counted).
  assert.equal(planFact(new Map(), limits, 0.5).length, 2);
});

test('capital history includes personal debts the same way as the KPI', () => {
  // Card had 13500, lent 1000 to Аня on Dec 3 from it: card 12500 now, Аня owes 1000.
  const txs = [tx({ type: 'debt_out', date: '2026-12-03', amount: 1000, debtId: 'anya' })];
  const debts = [{ id: 'anya', direction: 'owed_to_me' as const, remaining: 1000, currency: 'PRB' as const, since: '2026-12-03' }];
  const pts = capitalHistory([{ id: 'card', currency: 'PRB', balance: 12500 }], txs, ['2026-11', '2026-12'], m, debts);
  assert.deepEqual(pts, [
    { month: '2026-11', assets: 13500, debts: 0 },
    { month: '2026-12', assets: 13500, debts: 0 },
  ]);
});

test('capital history: a debt I owe, partly repaid later, counts by its remainder at month end', () => {
  // Borrowed 2000 in Nov, repaid 500 in Dec: 1500 left now.
  const txs = [
    tx({ type: 'debt_in', date: '2026-11-10', amount: 2000, debtId: 'd' }),
    tx({ type: 'debt_out', date: '2026-12-02', amount: 500, debtId: 'd' }),
  ];
  const debts = [{ id: 'd', direction: 'i_owe' as const, remaining: 1500, currency: 'PRB' as const, since: '2026-11-10' }];
  const pts = capitalHistory([{ id: 'card', currency: 'PRB', balance: 1500 }], txs, ['2026-10', '2026-11', '2026-12'], m, debts);
  assert.deepEqual(
    pts.map((p) => [p.assets, p.debts]),
    [
      [0, 0],
      [2000, 2000],
      [1500, 1500],
    ],
  );
});

test('capital chart starts at the month of the first operation', () => {
  const pts = ['2026-09', '2026-10', '2026-11', '2026-12'].map((month) => ({ month, assets: 1, debts: 0 }));
  assert.deepEqual(capitalSince(pts, '2026-10-05').map((p) => p.month), ['2026-10', '2026-11', '2026-12']);
  assert.deepEqual(capitalSince(pts, null).map((p) => p.month), ['2026-12']);
  assert.deepEqual(capitalSince(pts, '2027-01-01').map((p) => p.month), ['2026-12']);
});

test('daily totals for the calendar: expenses and income apart', () => {
  const txs = [
    tx({ type: 'income', date: '2026-12-05', amount: 15000 }),
    tx({ type: 'expense', date: '2026-12-05', amount: 300 }),
    tx({ type: 'income', date: '2026-11-05', amount: 15000 }),
  ];
  const r = { from: '2026-12-01', to: '2026-12-31' };
  assert.deepEqual([...dailyExpenses(txs, m, r, 'income')], [['2026-12-05', 15000]]);
  assert.deepEqual([...dailyExpenses(txs, m, r)], [['2026-12-05', 300]]);
});

test('budget header compares the plan with spending in planned categories only', () => {
  const rows = [
    { plan: 1500, done: 900 },
    { plan: 0, done: 7000 },
  ];
  assert.deepEqual(budgetTotals(rows), { plan: 1500, done: 900, rest: 600 });
  // No plan at all: everything spent is shown.
  assert.deepEqual(budgetTotals([{ plan: 0, done: 700 }, { plan: 0, done: 300 }]), { plan: 0, done: 1000, rest: -1000 });
});
