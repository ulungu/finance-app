/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalEtaMonth } from '../accounts';
import { dueInterest, expectedInterest, interestOnPayout, nextPayoutDate, type AccountInterest } from '../interest';

const monthly: AccountInterest = { rate: 12, payout: 'monthly', capitalize: true, payoutAccountId: null, startDate: '2026-01-31', endDate: null };
const term: AccountInterest = { rate: 10, payout: 'end', capitalize: false, payoutAccountId: null, startDate: '2026-01-01', endDate: '2027-01-01' };

test('monthly payouts fall on the opening day, clamped to short months', () => {
  assert.equal(nextPayoutDate(monthly, '2026-01-31'), '2026-02-28');
  assert.equal(nextPayoutDate(monthly, '2026-02-28'), '2026-03-31');
  assert.equal(nextPayoutDate({ ...monthly, endDate: '2026-03-15' }, '2026-02-28'), null);
  assert.equal(nextPayoutDate(term, '2026-05-01'), '2027-01-01');
  assert.equal(nextPayoutDate(term, '2027-01-01'), null);
});

test('interest for the period: balance × rate × days / 365', () => {
  // 100 000.00 at 12 % for 28 days (31.01 → 28.02)
  assert.equal(interestOnPayout(monthly, 10_000_000, '2026-02-28'), Math.round((10_000_000 * 12 * 28) / 100 / 365));
  // a year at 10 %
  assert.equal(interestOnPayout(term, 1_000_000, '2027-01-01'), 100_000);
  assert.equal(interestOnPayout(term, -5, '2027-01-01'), 0);
});

test('drafts: one per account, earliest unhandled, nothing without config', () => {
  assert.deepEqual(dueInterest({}, {}, '2026-12-10'), []);
  assert.deepEqual(dueInterest({ a: monthly }, { a: '2026-11-30' }, '2026-12-10'), []);
  assert.deepEqual(dueInterest({ a: monthly }, { a: '2026-10-31' }, '2026-12-10'), [{ accountId: 'a', date: '2026-11-30' }]);
  assert.deepEqual(dueInterest({ a: term }, {}, '2026-12-10'), []);
  assert.deepEqual(dueInterest({ a: term }, {}, '2027-01-02'), [{ accountId: 'a', date: '2027-01-01' }]);
  assert.deepEqual(dueInterest({ a: { ...monthly, rate: 0 } }, {}, '2026-12-10'), []);
});

test('expected income', () => {
  assert.deepEqual(expectedInterest(monthly, 1_200_000), { amount: 12_000, perMonth: true, date: null });
  assert.equal(expectedInterest(term, 1_000_000).amount, 100_000);
});

test('goal ETA: unchanged without interest, earlier with capitalized interest', () => {
  const hist = [0, 5000, 7000, 8000, 9000, 10000];
  assert.equal(goalEtaMonth(10000, 15000, hist, '2026-12'), '2027-05');
  assert.equal(goalEtaMonth(10000, 15000, hist, '2026-12', null), '2027-05');
  assert.equal(goalEtaMonth(10000, 15000, hist, '2026-12', { ...monthly, rate: 60 }), '2027-04');
  // no deposits at all, but interest alone gets there: 100 000 → 110 000 at 12 % ≈ 10 months
  const flat = [100000, 100000, 100000, 100000];
  assert.equal(goalEtaMonth(100000, 110000, flat, '2026-12'), null);
  assert.equal(goalEtaMonth(100000, 110000, flat, '2026-12', monthly), '2027-10');
  // interest paid to another account does not help
  assert.equal(goalEtaMonth(100000, 110000, flat, '2026-12', { ...monthly, capitalize: false, payoutAccountId: 'card' }), null);
  // end-of-term interest lands in the end month
  assert.equal(goalEtaMonth(100000, 105000, flat, '2026-12', term), '2027-01');
});
