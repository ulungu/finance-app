/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalEtaMonth } from '../accounts';

test('goal ETA from the last 3 months of growth', () => {
  // grew 3000 over 3 months → 1000/month; 5000 left → 5 months after 2026-12
  assert.equal(goalEtaMonth(10000, 15000, [0, 5000, 7000, 8000, 9000, 10000], '2026-12'), '2027-05');
});

test('no ETA without growth, without goal, or when reached', () => {
  assert.equal(goalEtaMonth(10000, 15000, [10000, 10000, 10000, 10000, 10000, 10000], '2026-12'), null);
  assert.equal(goalEtaMonth(10000, 15000, [0, 0, 12000, 11000, 10500, 10000], '2026-12'), null);
  assert.equal(goalEtaMonth(10000, null, [0, 0, 0, 0, 0, 10000], '2026-12'), null);
  assert.equal(goalEtaMonth(20000, 15000, [0, 0, 0, 0, 0, 20000], '2026-12'), null);
});
