/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { evaluate, pressKey, type CalcKey } from '../calculator';
import { formatTyped } from '../money';

const typeKeys = (keys: string): string => [...keys].reduce((e, k) => pressKey(e, k as CalcKey), '');

test('a typed comma stays visible before any decimals', () => {
  assert.equal(typeKeys('150,'), '150,');
  assert.equal(formatTyped('150,', 'space_comma'), '150,');
  assert.equal(formatTyped('150,', 'comma_dot'), '150.');
  assert.equal(formatTyped('1500,', 'space_comma'), '1 500,');
  assert.equal(formatTyped(typeKeys(','), 'space_comma'), '0,');
});

test('typed decimals are shown as typed (no padding to two digits)', () => {
  assert.equal(formatTyped('150,5', 'space_comma'), '150,5');
  assert.equal(formatTyped('150,05', 'space_comma'), '150,05');
  assert.equal(formatTyped('1234567', 'comma_dot'), '1,234,567');
  assert.equal(formatTyped('', 'space_comma'), '0');
});

test('an amount with a trailing comma is saved as a whole number', () => {
  assert.equal(evaluate('150,'), 150);
  assert.equal(evaluate('150,5'), 150.5);
});
