/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { evaluate, parseAmountExpr, parseAmountText, pressKey, type CalcKey } from '../calculator';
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

const round2 = (v: number | null) => (v == null ? null : Math.round(v * 100) / 100);

test('percent: 384−3% = 372,48 and the other operations', () => {
  assert.equal(round2(evaluate('384−3%')), 372.48);
  assert.equal(round2(evaluate('384+3%')), 395.52);
  assert.equal(round2(evaluate('384×3%')), 11.52);
  assert.equal(round2(evaluate('384÷3%')), 12800);
});

test('percent of everything to the left, × and ÷ first', () => {
  assert.equal(round2(evaluate('100+50−10%')), 135);
  assert.equal(round2(evaluate('100+20×10%')), 102);
  assert.equal(round2(evaluate('1234,56−7,5%')), 1141.97);
  assert.equal(round2(evaluate('384−3%+10')), 382.48);
  assert.equal(round2(evaluate('384−3%−')), 372.48);
  assert.equal(evaluate('15%'), null);
  assert.equal(evaluate('100÷0%'), null);
});

test('percent key input rules', () => {
  assert.equal(typeKeys('%'), '');
  assert.equal(typeKeys('15%'), '15');
  assert.equal(typeKeys('384−%'), '384−');
  assert.equal(typeKeys('384−3%%'), '384−3%');
  assert.equal(typeKeys('384−3%5,'), '384−3%');
  assert.equal(typeKeys('384−3%+1'), '384−3%+1');
  assert.equal(typeKeys('384−3,5%'), '384−3,5%');
  assert.equal(typeKeys('384−3%⌫'), '384−3');
  assert.equal(typeKeys('384−3%×'), '384−3%×');
});

test('typed percent on the web keyboard', () => {
  assert.equal(parseAmountExpr('384-3%'), 372.48);
  assert.equal(parseAmountExpr('15%'), null);
  assert.equal(parseAmountExpr('384-3%5'), null);
  assert.equal(parseAmountExpr('384-3%%'), null);
});

test('amount field text: subtraction on the go, plain amounts, wrong input', () => {
  assert.equal(parseAmountText('500-120'), 38000);
  assert.equal(parseAmountText('1 234,5'), 123450);
  assert.equal(parseAmountText('1234.50'), 123450);
  assert.equal(parseAmountText('500−'), 50000);
  for (const bad of ['', '0', 'abc', '100-100', '100-200', '1,234']) assert.equal(parseAmountText(bad), null, bad);
});
