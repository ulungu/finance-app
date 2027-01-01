/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decideLink, type LinkSituation } from '../accountSwitch';

const phone: LinkSituation = { web: false, owner: 'unknown', unsent: false, cloudHasData: false, cloudHasCategories: false, deviceHasData: false };

test('another account\'s data is never uploaded without asking, even when the new cloud is empty', () => {
  for (const owner of ['other', 'unknown'] as const)
    for (const cloudHasData of [false, true])
      for (const unsent of [false, true])
        assert.equal(decideLink({ ...phone, owner, cloudHasData, unsent, deviceHasData: true }), null);
});

test('the same account signing in again merges without a question', () => {
  assert.equal(decideLink({ ...phone, owner: 'same', cloudHasData: true, deviceHasData: true }), 'merge');
  assert.equal(decideLink({ ...phone, owner: 'same', deviceHasData: true, unsent: true }), 'merge');
});

test('a phone with nothing entered takes the cloud copy or starts the new cloud', () => {
  assert.equal(decideLink({ ...phone, cloudHasData: true }), 'cloud');
  assert.equal(decideLink({ ...phone, cloudHasCategories: true }), 'cloud');
  assert.equal(decideLink(phone), 'merge');
  assert.equal(decideLink({ ...phone, owner: 'other' }), 'cloud');
});

test('web shows the cloud; only another account\'s unsent changes make it ask', () => {
  const web = { ...phone, web: true };
  assert.equal(decideLink({ ...web, cloudHasData: true, deviceHasData: true }), 'cloud');
  assert.equal(decideLink(web), 'merge');
  assert.equal(decideLink({ ...web, owner: 'other', deviceHasData: true }), 'cloud');
  assert.equal(decideLink({ ...web, owner: 'other', deviceHasData: true, unsent: true }), null);
});
