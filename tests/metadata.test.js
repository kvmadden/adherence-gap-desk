import assert from 'node:assert/strict';
import { build } from 'vite';
import { test, vi } from 'vitest';
import middleware from '../middleware.js';
import { pickupEntryKey, readEntry } from '../src/ui/pickup-entry.js';

const desk = 'https://kvmadden.com/adherence/desk/';
const legacy = 'https://stars.kvmadden.com/';

async function shell(base) {
  const result = await build({
    base, publicDir: false, logLevel: 'silent', build: { write: false },
    plugins: [{
      name: 'fixture-entry', enforce: 'pre',
      transformIndexHtml: {
        order: 'pre',
        handler: html => html.replace('</body>', '<a href="' + legacy + '?saved=1">Fixture</a></body>'),
      },
      load(id) { if (id.endsWith('/src/main.jsx')) return 'export {};'; },
    }],
  });
  return result.output.find(file => file.fileName === 'index.html').source;
}

function checkLinks(html, root) {
  const values = pattern => [...html.matchAll(pattern)].map(match => match[1]);
  assert.deepEqual(values(/<link rel="canonical" href="([^"]+)"/g), [root]);
  assert.deepEqual(values(/<meta property="og:url" content="([^"]+)"/g), [root]);
  assert.deepEqual(values(/<meta property="og:image" content="([^"]+)"/g), [root + 'share.png']);
}

test('the standalone saved-view shell identifies the published desk', async () => {
  const direct = await shell('/');
  checkLinks(direct, desk);
  assert.ok(direct.includes('href="' + legacy + '?saved=1"'), 'metadata must leave saved links alone');
});

test('the fallback stays out of the index without blocking the relative portfolio build', async () => {
  const direct = await shell('/');
  assert.equal(direct.match(/<meta name="robots"/gi)?.length, 1);
  assert.match(direct, /<meta name="robots" content="noindex, follow"/i);
  // sync-brand-sites validates this input, then moves its URLs under the desk.
  const portable = await shell('./');
  checkLinks(portable, legacy);
  assert.doesNotMatch(portable, /noindex/i);
  assert.match(portable, /data-build-sha="[^"]+"/);
});

test('saved and pickup links still read their original local keys without writes', () => {
  const plan = { year: 2099 };
  const row = { next: 'later', id: 'fixture', drug: 'sample' };
  const key = 'stars:pickup:v1:2099:later:fixture:sample';
  const record = { conversation: { at: '2099-01-01T12:00:00Z', days: 30 } };
  for (const [query, suffix] of [['?saved=1', ''], ['?pickupRun=demo', ':run:demo']]) {
    const href = legacy + query;
    const response = middleware(new Request(href));
    assert.equal(response.headers.get('x-middleware-next'), '1');
    assert.equal(response.headers.has('location'), false);
    const write = vi.fn();
    const store = { getItem: k => k === key + suffix ? JSON.stringify(record) : null, setItem: write };
    vi.stubGlobal('window', { location: { href }, localStorage: store, sessionStorage: { getItem: () => null, setItem: write } });
    try {
      assert.equal(pickupEntryKey(plan, row), key + suffix);
      assert.deepEqual(readEntry(key + suffix), record);
      assert.equal(write.mock.calls.length, 0);
    } finally {
      vi.unstubAllGlobals();
    }
  }
});
