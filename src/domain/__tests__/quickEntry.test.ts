/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseQuickEntry, quickToDraft } from '../quickEntry';
import { buildTransaction } from '../transactionDraft';

const categories = [
  { id: 'food', name: 'Продукты', kind: 'expense' as const, parentId: null },
  { id: 'cafe', name: 'Кафе', kind: 'expense' as const, parentId: null },
  { id: 'coffee', name: 'Кофе', kind: 'expense' as const, parentId: 'cafe' },
  { id: 'salary', name: 'Зарплата', kind: 'income' as const, parentId: null },
];
const accounts = [
  { id: 'card', name: 'Карта', currency: 'PRB' as const, isMain: true },
  { id: 'cash', name: 'Наличные', currency: 'PRB' as const },
  { id: 'usd', name: 'Доллары', currency: 'USD' as const },
];
const ctx = { categories, accounts, today: '2026-12-10' };

test('expense with expression, account, date and note', () => {
  const p = parseQuickEntry('продукты 120+45 нал вчера шериф', ctx);
  assert.equal(p.type, 'expense');
  assert.equal(p.amountMajor, 165);
  assert.equal(p.categoryId, 'food');
  assert.equal(p.accountId, 'cash');
  assert.equal(p.date, '2026-12-09');
  assert.equal(p.note, 'шериф');
  assert.deepEqual(p.missing, []);
});

test('subcategory picks its parent', () => {
  const p = parseQuickEntry('кофе 45', ctx);
  assert.equal(p.categoryId, 'cafe');
  assert.equal(p.subcategoryId, 'coffee');
  assert.equal(p.accountId, 'card');
});

test('leading plus and income category = income', () => {
  assert.equal(parseQuickEntry('+15000 зарп', ctx).type, 'income');
  assert.equal(parseQuickEntry('15000 зарплата', ctx).categoryId, 'salary');
  assert.equal(parseQuickEntry('15000 зарплата', ctx).type, 'income');
});

test('transfer with arrow and with «на»', () => {
  const a = parseQuickEntry('карта → нал 500', ctx);
  assert.equal(a.type, 'transfer');
  assert.equal(a.accountId, 'card');
  assert.equal(a.toAccountId, 'cash');
  const b = parseQuickEntry('500 карта на нал', ctx);
  assert.equal(b.toAccountId, 'cash');
  const c = parseQuickEntry('→ нал 200', ctx);
  assert.equal(c.accountId, 'card');
  assert.equal(c.toAccountId, 'cash');
});

test('missing amount and category are reported', () => {
  assert.deepEqual(parseQuickEntry('что-то', ctx).missing, ['amount', 'category']);
  assert.deepEqual(parseQuickEntry('300', ctx).missing, ['category']);
});

test('dd.mm dates, future ones go to last year', () => {
  assert.equal(parseQuickEntry('5.12 кафе 10', ctx).date, '2026-12-05');
  assert.equal(parseQuickEntry('25.12 кафе 10', ctx).date, '2025-12-25');
  assert.equal(parseQuickEntry('кафе 12,50', ctx).amountMajor, 12.5);
});

test('cross-currency transfer uses the PRB cross rate', () => {
  const p = parseQuickEntry('доллары → карта 10', ctx);
  const d = quickToDraft(p, accounts, { USD: 16.1 });
  const { record } = buildTransaction(d);
  assert.equal(record?.amount, 1000);
  assert.equal(record?.toAmount, 16100);
});
