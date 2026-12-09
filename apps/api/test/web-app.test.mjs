// The web app's pages (/rounds, /history, /rounds/1/edit …) are routes in the browser: the server answers them
// with index.html, and leaves the API and real files alone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { webAppFallback } from '../dist/shared/http/web-app.fallback.js';

function call(method, path, accept = 'text/html,application/xhtml+xml') {
  const sent = [];
  let nextCalled = false;
  const req = { method, path, headers: { accept } };
  const res = {
    sendFile: (file, options) => sent.push({ file, root: options?.root }),
  };
  webAppFallback('/srv/web')(req, res, () => {
    nextCalled = true;
  });
  return { sent, nextCalled };
}

test('a page path gets index.html', () => {
  for (const path of ['/rounds', '/history', '/rounds/new', '/rounds/12/edit', '/no-such-page']) {
    const r = call('GET', path);
    assert.deepEqual(r.sent, [{ file: 'index.html', root: '/srv/web' }], path);
    assert.equal(r.nextCalled, false, path);
  }
});

test('the API, files, other methods and non-page requests pass through', () => {
  for (const [method, path, accept] of [
    ['GET', '/api/deliveries', undefined],
    ['GET', '/api', undefined],
    ['GET', '/main-ABCD1234.js', undefined],
    ['GET', '/favicon.ico', undefined],
    ['POST', '/rounds', undefined],
    ['GET', '/rounds', 'application/json'],
  ]) {
    const r = call(method, path, accept);
    assert.deepEqual(r.sent, [], `${method} ${path}`);
    assert.equal(r.nextCalled, true, `${method} ${path}`);
  }
});
