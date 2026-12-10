/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dueDate, dueDrafts, lowestAhead, monthForecast, type RegularPayment } from '../regular';

const pay = (over: Partial<RegularPayment>): RegularPayment => ({
  id: 'p',
  name: 'Интернет',
  day: 5,
  accountId: 'a',
  categoryId: 'c',
  amount: 20000,
  type: 'expense',
  active: true,
  ...over,
});

test('due date clamps to the last day of short months', () => {
  assert.equal(dueDate({ day: 31 }, '2027-02'), '2027-02-28');
  assert.equal(dueDate({ day: 5 }, '2026-12'), '2026-12-05');
});

test('drafts: due, active and not handled this month', () => {
  const list = [pay({ id: 'a', day: 5 }), pay({ id: 'b', day: 20 }), pay({ id: 'c', day: 1, active: false }), pay({ id: 'd', day: 2 })];
  const ids = dueDrafts(list, { d: '2026-12' }, '2026-12-10').map((p) => p.id);
  assert.deepEqual(ids, ['a']);
  // handled last month does not hide this month's draft
  assert.deepEqual(dueDrafts([pay({ id: 'a' })], { a: '2026-11' }, '2026-12-10').map((p) => p.id), ['a']);
});

test('forecast: actual until today, then average spending and planned items', () => {
  const pts = monthForecast({
    month: '2027-02',
    today: '2027-02-26',
    endOfDayBalance: () => 1000,
    avgDaily: 100,
    planned: [
      { date: '2027-02-20', amount: -50 }, // overdue → first forecast day
      { date: '2027-02-28', amount: 500 },
    ],
  });
  assert.equal(pts.length, 28);
  assert.deepEqual(pts.slice(25), [
    { date: '2027-02-26', balance: 1000, forecast: false },
    { date: '2027-02-27', balance: 850, forecast: true },
    { date: '2027-02-28', balance: 1250, forecast: true },
  ]);
  assert.deepEqual(lowestAhead(pts, '2027-02-26'), { date: '2027-02-27', balance: 850, forecast: true });
});
