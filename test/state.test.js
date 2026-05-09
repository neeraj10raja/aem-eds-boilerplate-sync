import assert from 'node:assert/strict';
import test from 'node:test';

import {
  issueTitleFor,
  prTitleFor,
} from '../boilerplate-sync/index.js';

test('prTitleFor includes the upstream SHA so dedupe is per-SHA', () => {
  const a = prTitleFor('adobe/aem-boilerplate', 'abcdef1234567890');
  const b = prTitleFor('adobe/aem-boilerplate', 'fedcba0987654321');
  assert.notEqual(a, b);
  assert.match(a, /abcdef1/);
  assert.match(b, /fedcba0/);
});

test('issueTitleFor includes the upstream SHA so dedupe is per-SHA', () => {
  const a = issueTitleFor('abcdef1234567890');
  const b = issueTitleFor('fedcba0987654321');
  assert.notEqual(a, b);
  assert.match(a, /abcdef1/);
  assert.match(b, /fedcba0/);
});

test('prTitleFor format is stable and easy to grep in a sea of PRs', () => {
  assert.equal(
    prTitleFor('adobe/aem-boilerplate', 'abcdef1234567890'),
    'chore: sync boilerplate from adobe/aem-boilerplate @ abcdef1',
  );
});
