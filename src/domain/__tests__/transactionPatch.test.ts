/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { CurrencyCode } from '../currency';
import { patchTransaction, type EntryTx } from '../transactionPatch';

const CURRENCY: Record<string, CurrencyCode> = { card: 'PRB', cash: 'PRB', usd: 'USD', eur: 'EUR' };
const currencyOf = (id: string) => CURRENCY[id] ?? null;
const rates = { USD: 16, EUR: 20 };

const expense: EntryTx = {
  type: 'expense',
  date: '2026-12-22',
  accountId: 'card',
  categoryId: 'fun',
  subcategoryId: 'gym',
  amount: 15000,
  currency: 'PRB',
  toAccountId: null,
  toAmount: null,
  rate: null,
  note: 'зал',
};
const transfer: EntryTx = {
  ...expense,
  type: 'transfer',
  categoryId: null,
  subcategoryId: null,
  accountId: 'usd',
  currency: 'USD',
  toAccountId: 'card',
  amount: 10000,
  toAmount: 165000,
  rate: 16.5,
};

test('new amount: everything else stays', () => {
  const { record } = patchTransaction(expense, { amount: 20050 }, currencyOf, rates);
  assert.deepEqual(record, { ...expense, amount: 20050 });
});

test('zero amount is refused', () => {
  assert.equal(patchTransaction(expense, { amount: 0 }, currencyOf, rates).error, 'amount');
});

test('new category drops the subcategory and can turn an expense into an income', () => {
  const { record } = patchTransaction(expense, { type: 'income', categoryId: 'salary' }, currencyOf, rates);
  assert.equal(record?.type, 'income');
  assert.equal(record?.categoryId, 'salary');
  assert.equal(record?.subcategoryId, null);
});

test('the same category picked again keeps the subcategory', () => {
  assert.equal(patchTransaction(expense, { type: 'expense', categoryId: 'fun' }, currencyOf, rates).record?.subcategoryId, 'gym');
});

test('new account brings its currency', () => {
  const { record } = patchTransaction(expense, { accountId: 'usd' }, currencyOf, rates);
  assert.equal(record?.accountId, 'usd');
  assert.equal(record?.currency, 'USD');
});

test('transfer: same pair of currencies keeps the hand-made credited amount and rate', () => {
  const { record } = patchTransaction(transfer, { toAccountId: 'cash' }, currencyOf, rates);
  assert.equal(record?.toAmount, 165000);
  assert.equal(record?.rate, 16.5);
});

test('transfer: new amount is credited by its own rate', () => {
  assert.equal(patchTransaction(transfer, { amount: 20000 }, currencyOf, rates).record?.toAmount, 330000);
});

test('transfer: another pair takes the official rate, none is an error', () => {
  const { record } = patchTransaction(transfer, { toAccountId: 'eur' }, currencyOf, rates);
  assert.equal(record?.toAmount, 8000);
  assert.equal(record?.rate, 0.8);
  assert.equal(patchTransaction(transfer, { toAccountId: 'eur' }, currencyOf, {}).error, 'rate');
});

test('transfer: one currency on both sides credits the same amount', () => {
  const { record } = patchTransaction(transfer, { accountId: 'cash' }, currencyOf, rates);
  assert.equal(record?.toAmount, 10000);
  assert.equal(record?.rate, null);
  assert.equal(patchTransaction(transfer, { accountId: 'card' }, currencyOf, rates).error, 'sameAccount');
});
