import assert from 'node:assert/strict';
import test from 'node:test';

import { buildPRBody, buildIssueBody, summaryLine } from '../boilerplate-sync/pr-body.js';

const sampleFile = {
  path: 'scripts/aem.js',
  localContent: 'const a = 1;\n',
  upstreamContent: 'const a = 1;\nconst b = 2;\n',
  summary: {
    category: 'performance',
    summary: 'Adds early hint preload for the LCP image.',
    risk: 'low',
  },
};

test('summaryLine renders risk icon and category', () => {
  const line = summaryLine(sampleFile.summary);
  assert.match(line, /performance/);
  assert.match(line, /🟢/);
});

test('summaryLine handles missing summary gracefully', () => {
  assert.match(summaryLine(null), /No AI summary/);
});

test('buildPRBody includes file path, upstream sha, and commit list', () => {
  const body = buildPRBody({
    files: [sampleFile],
    upstreamRepo: 'adobe/aem-boilerplate',
    upstreamSha: 'abcdef1234567890',
    lastSyncedSha: '0123456789abcdef',
    commitsBetween: [{
      sha: 'abcdef1234567890',
      message: 'fix LCP regression in aem.js',
      author: 'adobe-bot',
      date: '2026-05-08T00:00:00Z',
    }],
  });

  assert.match(body, /scripts\/aem\.js/);
  assert.match(body, /abcdef1/);
  assert.match(body, /fix LCP regression/);
  assert.match(body, /Boilerplate Sync/);
});

test('buildIssueBody is read-only and does not promise code change', () => {
  const body = buildIssueBody({
    files: [sampleFile],
    upstreamRepo: 'adobe/aem-boilerplate',
    upstreamSha: 'abcdef1234567890',
    lastSyncedSha: null,
    commitsBetween: [],
  });

  assert.match(body, /needs human review/);
  assert.match(body, /No code is changed by this issue/);
});
