import assert from 'node:assert/strict';
import test from 'node:test';

import { isRepoRelativePath, validatePathList } from '../boilerplate-sync/paths.js';

test('isRepoRelativePath accepts safe repo-relative paths', () => {
  assert.equal(isRepoRelativePath('scripts/aem.js'), true);
  assert.equal(isRepoRelativePath('blocks/header/header.css'), true);
  assert.equal(isRepoRelativePath('.eslintrc.js'), true);
  assert.equal(isRepoRelativePath('404.html'), true);
});

test('isRepoRelativePath rejects path traversal', () => {
  assert.equal(isRepoRelativePath('../etc/passwd'), false);
  assert.equal(isRepoRelativePath('blocks/../../../foo'), false);
  assert.equal(isRepoRelativePath('./foo'), false);
});

test('isRepoRelativePath rejects absolute paths', () => {
  assert.equal(isRepoRelativePath('/etc/passwd'), false);
  assert.equal(isRepoRelativePath('C:/Windows/System32'), false);
});

test('isRepoRelativePath rejects backslashes and null bytes', () => {
  assert.equal(isRepoRelativePath('blocks\\header\\header.js'), false);
  assert.equal(isRepoRelativePath('blocks/header\0.js'), false);
});

test('isRepoRelativePath rejects non-strings and empty input', () => {
  assert.equal(isRepoRelativePath(null), false);
  assert.equal(isRepoRelativePath(undefined), false);
  assert.equal(isRepoRelativePath(''), false);
  assert.equal(isRepoRelativePath('   '), false);
  assert.equal(isRepoRelativePath(42), false);
});

test('validatePathList throws on the first invalid path with a clear message', () => {
  assert.throws(
    () => validatePathList(['scripts/aem.js', '../etc/passwd'], 'auto_overwrite_files'),
    /auto_overwrite_files contains invalid paths.*\.\.\/etc\/passwd/,
  );
});

test('validatePathList passes valid lists through unchanged', () => {
  const list = ['scripts/aem.js', 'blocks/header/header.js'];
  assert.deepEqual(validatePathList(list, 'tracked_files'), list);
});

test('validatePathList treats null/undefined as empty', () => {
  assert.deepEqual(validatePathList(null, 'tracked_files'), []);
  assert.deepEqual(validatePathList(undefined, 'tracked_files'), []);
});
