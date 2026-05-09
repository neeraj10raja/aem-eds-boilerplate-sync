import assert from 'node:assert/strict';
import test from 'node:test';

import {
  classifyFile,
  isIdentical,
  lineStats,
  normalize,
  previewSnippet,
} from '../boilerplate-sync/diff.js';

test('isIdentical normalises Windows line endings before comparing', () => {
  assert.equal(isIdentical('a\r\nb\r\n', 'a\nb\n'), true);
  assert.equal(isIdentical('a\nb\n', 'a\nb\nc\n'), false);
});

test('isIdentical returns false when either side is missing', () => {
  assert.equal(isIdentical(null, 'a'), false);
  assert.equal(isIdentical('a', null), false);
});

test('lineStats reports delta', () => {
  const stats = lineStats('a\nb', 'a\nb\nc\nd');
  assert.equal(stats.local_lines, 2);
  assert.equal(stats.upstream_lines, 4);
  assert.equal(stats.delta, 2);
});

test('classifyFile distinguishes overwrite from review drift', () => {
  const local = 'old';
  const upstream = 'new';
  assert.equal(classifyFile({ localContent: local, upstreamContent: upstream }, 'overwrite'), 'drift-overwrite');
  assert.equal(classifyFile({ localContent: local, upstreamContent: upstream }, 'review'), 'drift-review');
  assert.equal(classifyFile({ localContent: 'same', upstreamContent: 'same' }, 'overwrite'), 'in-sync');
  assert.equal(classifyFile({ localContent: null, upstreamContent: 'x' }, 'overwrite'), 'local-missing');
  assert.equal(classifyFile({ localContent: 'x', upstreamContent: null }, 'overwrite'), 'upstream-missing');
});

test('previewSnippet caps long input with ellipsis', () => {
  const long = Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n');
  const snippet = previewSnippet(long, 5);
  const lines = snippet.split('\n');
  assert.equal(lines.length, 6);
  assert.equal(lines[5], '…');
});

test('normalize is a no-op on already-normalised text', () => {
  assert.equal(normalize('abc'), 'abc');
});
