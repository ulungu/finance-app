/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildCsv, safeText } from '../csvExport';

test('text that Excel would run as a formula gets an apostrophe', () => {
  assert.equal(safeText('=HYPERLINK("http://x")'), `'=HYPERLINK("http://x")`);
  assert.equal(safeText('+1'), "'+1");
  assert.equal(safeText('-кофе'), "'-кофе");
  assert.equal(safeText('@a'), "'@a");
  assert.equal(safeText('кофе = 5'), 'кофе = 5');
});

test('amounts stay numbers, notes are made safe', () => {
  const csv = buildCsv(['h'], [
    { date: '2026-12-01', type: 'Расход', category: 'Еда', subcategory: '', account: 'Карта', amount: -5000, currency: 'MDL', note: '=1+1' },
  ]);
  assert.ok(csv.includes(";-50;MDL;'=1+1\r\n"));
});
