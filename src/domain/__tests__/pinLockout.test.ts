/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NO_FAILURES, pauseAfter, registerFailure, waitLeft } from '../pinLockout';

test('first five wrong attempts are free, then the pause doubles up to 30 minutes', () => {
  assert.deepEqual([1, 2, 3, 4].map(pauseAfter), [0, 0, 0, 0]);
  assert.equal(pauseAfter(5), 30_000);
  assert.equal(pauseAfter(6), 60_000);
  assert.equal(pauseAfter(7), 120_000);
  assert.equal(pauseAfter(20), 30 * 60_000);
});

test('registerFailure counts attempts and sets the pause from now', () => {
  let s = NO_FAILURES;
  for (let i = 0; i < 4; i++) s = registerFailure(s, 1000);
  assert.deepEqual(s, { count: 4, until: 0 });
  s = registerFailure(s, 1000);
  assert.deepEqual(s, { count: 5, until: 31_000 });
  assert.equal(waitLeft(s, 11_000), 20_000);
  assert.equal(waitLeft(s, 40_000), 0);
});
