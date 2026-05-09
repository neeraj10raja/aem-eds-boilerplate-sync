import assert from 'node:assert/strict';
import test from 'node:test';

import { getUpstreamFile } from '../boilerplate-sync/upstream.js';

function encode(text) {
  return Buffer.from(text).toString('base64');
}

test('getUpstreamFile returns null when GitHub API responds 404', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: false,
    status: 404,
    text: async () => 'Not Found',
  });

  try {
    const result = await getUpstreamFile('adobe', 'aem-boilerplate', 'main', 'missing.js', 'token');
    assert.equal(result, null);
  } finally {
    global.fetch = originalFetch;
  }
});

test('getUpstreamFile decodes base64 content from GitHub Contents API', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      content: encode('console.log("hello")\n'),
      encoding: 'base64',
      sha: 'abc123',
    }),
  });

  try {
    const content = await getUpstreamFile('adobe', 'aem-boilerplate', 'main', 'scripts/aem.js', 'token');
    assert.match(content, /hello/);
  } finally {
    global.fetch = originalFetch;
  }
});

test('getUpstreamFile returns null when path resolves to a directory', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ([
      { name: 'aem.js', type: 'file' },
      { name: 'scripts.js', type: 'file' },
    ]),
  });

  try {
    const content = await getUpstreamFile('adobe', 'aem-boilerplate', 'main', 'scripts', 'token');
    assert.equal(content, null);
  } finally {
    global.fetch = originalFetch;
  }
});

test('getUpstreamFile passes the GitHub auth token via the API client', async () => {
  const originalFetch = global.fetch;
  let capturedAuth;
  global.fetch = async (_url, options) => {
    capturedAuth = options?.headers?.Authorization;
    return {
      ok: true,
      status: 200,
      json: async () => ({ content: encode('x'), encoding: 'base64', sha: 'a' }),
    };
  };

  try {
    await getUpstreamFile('adobe', 'aem-boilerplate', 'main', 'scripts/aem.js', 'secret-token');
    assert.equal(capturedAuth, 'Bearer secret-token');
  } finally {
    global.fetch = originalFetch;
  }
});
