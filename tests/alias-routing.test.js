import { test } from 'vitest';
import assert from 'node:assert/strict';
import middleware, { config } from '../middleware.js';

const origin = 'https://stars.kvmadden.com';
const paths = [
  ['/', 'https://kvmadden.com/adherence/desk/'],
  ['/index.html', 'https://kvmadden.com/adherence/desk/'],
  ['/share.png', 'https://kvmadden.com/adherence/desk/share.png'],
];
const handle = (path, init, base = origin) => middleware(new Request(base + path, init));

test('only the enumerated alias paths move and only with safe queries', () => {
  assert.deepEqual(config.matcher, paths.map(([path]) => path));
  for (const [path, dest] of paths) {
    for (const method of ['GET', 'HEAD']) {
      for (const search of ['', '?view=state', '?showcase=1', '?utm_source=first&utm_source=next&utm_campaign=town%20hall', '?%75tm_source=one+two']) {
        const response = handle(path + search, { method });
        assert.equal(response.status, 308);
        assert.equal(response.headers.get('location'), dest + search);
        assert.equal(response.headers.get('cache-control'), 'private, no-store');
        assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
      }
    }
  }
});

test('credentials, unknown parameters, saved views and unrelated routes stay put', () => {
  const stay = response => {
    assert.equal(response.headers.get('x-middleware-next'), '1');
    assert.equal(response.headers.has('location'), false);
  };
  for (const [path] of paths) {
    for (const query of ['saved=1', 'pickupRun=fiction', 'showcase=1&pickupRun=fiction', 'unknown=1', 'email=fiction', 'CoDe=x', 'token=', 'token', 'TOKEN=1', 'access_token=1', 'login=1', 'SESSION=1', 'returnTo=1', 'redirect=1', 'signature=1', 'key=1', 'utm_source=ok&Token=1', 'utm_source=x&token=x&token=y', '%63ode=1', '%2563ode=1', 'view=%26token%3D1', 'view=ok&&', 'view=a%40example.test', 'utm_source=a&view=ok%0A', 'view=' + 'v'.repeat(129), 'view=ok&'.repeat(260) + 'view=ok']) stay(handle(path + '?' + query));
    for (const other of [origin.replace('https:', 'http:'), origin + ':8443', 'https://kvmadden.com', 'https://flrphanalysis.vercel.app', 'https://flrph.kvmadden.com', 'https://stars-desk.vercel.app', origin + '.example.test']) stay(handle(path, {}, other));
    for (const method of ['POST', 'PUT', 'PATCH', 'OPTIONS', 'DELETE']) stay(handle(path, { method }));
    stay(handle(path, { headers: { authorization: 'Bearer fixture' } }));
    stay(handle(path, { headers: { host: 'example.test' } }));
  }
  for (const path of ['/index', '/index.html/', '/share.png/', '/Index.html', '/%69ndex.html', '/index%2ehtml', '/auth/callback', '/api/scout-talk', '/assets/app.js', '/demos/stars-desk', '/demos/stars-desk/nested', '/peninsula/brief%2F']) stay(handle(path));
});
