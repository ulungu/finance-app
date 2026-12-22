/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { catSolid, CATEGORY_PALETTE } from '../../theme/palette';
import { categoryBreakdown, operationsWord, sharePercent } from '../categoryBreakdown';

test('category breakdown: subcategories biggest first, the rest and deleted ones together', () => {
  const b = categoryBreakdown(
    [
      { subcategoryId: 'gym', currency: 'PRB', total: 6000, count: 2 },
      { subcategoryId: 'cinema', currency: 'PRB', total: 9000, count: 1 },
      { subcategoryId: null, currency: 'PRB', total: 3000, count: 3 },
      { subcategoryId: 'deleted', currency: 'PRB', total: 2000, count: 1 },
    ],
    new Set(['gym', 'cinema']),
    'PRB',
    {},
  );
  assert.equal(b.count, 7);
  assert.equal(b.total, 20000);
  assert.deepEqual(b.parts, [
    { id: 'cinema', value: 9000, share: 45 },
    { id: 'gym', value: 6000, share: 30 },
    { id: null, value: 5000, share: 25 },
  ]);
});

test('category breakdown: no split when nothing has a subcategory', () => {
  const b = categoryBreakdown([{ subcategoryId: null, currency: 'PRB', total: 500, count: 2 }], new Set(['gym']), 'PRB', {});
  assert.equal(b.total, 500);
  assert.deepEqual(b.parts, []);
});

test('share: tiny amounts are 1 %, nothing is 0 %', () => {
  assert.equal(sharePercent(1, 100000), 1);
  assert.equal(sharePercent(0, 100000), 0);
  assert.equal(sharePercent(5, 0), 0);
});

test('operations word', () => {
  assert.deepEqual([1, 2, 5, 11, 12, 21, 24, 111].map(operationsWord), [
    'операция', 'операции', 'операций', 'операций', 'операций', 'операция', 'операции', 'операций',
  ]);
});

test('white text is readable on every category colour of the sheet', () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const color of [...CATEGORY_PALETTE.map(([l]) => l), '#FFEE00', '#6AB2F2']) {
    const solid = catSolid(color);
    assert.ok(1.05 / (lum(solid) + 0.05) >= 4.5, `${color} → ${solid}`);
  }
});
