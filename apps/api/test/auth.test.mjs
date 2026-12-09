// Signing up, logging in and out over real HTTP; every other route needs a session. In-memory every run and again
// on PostgreSQL with TEST_DATABASE_URL.
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { startApi } from './support.mjs';

const url = process.env.TEST_DATABASE_URL;
let api;
describe('auth on in-memory repositories', () => {
  beforeEach(async () => {
    api = await startApi();
  });
  afterEach(() => api.close());
  contract();
});
describe('auth on PostgreSQL', { skip: url ? false : 'set TEST_DATABASE_URL to run on PostgreSQL' }, () => {
  before(async () => {
    api = await startApi(url);
  });
  after(() => api.close());
  beforeEach(() => api.reset());
  contract();
});

function contract() {
  /** A browser without a session: keeps the cookie it is given, like a real one. */
  const browser = () => {
    let cookie = '';
    const call = async (method, path, body) => {
      const res = await fetch(api.base + path, {
        method,
        headers: {
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(cookie ? { cookie } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
      return res;
    };
    return {
      call,
      get cookie() {
        return cookie;
      },
      set cookie(v) {
        cookie = v;
      },
    };
  };
  const error = async (res) => ({ status: res.status, code: (await res.json()).error.code });

  test('sign up: the e-mail is kept trimmed and lower-case, the session cookie is HttpOnly and SameSite', async () => {
    const b = browser();
    const res = await b.call('POST', '/api/auth/signup', {
      email: ' Somchai@Example.com ',
      password: 'x'.repeat(10),
    });
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { email: 'somchai@example.com' });
    const set = res.headers.get('set-cookie');
    assert.match(set, /^sid=[\w-]{40,};/);
    assert.match(set, /HttpOnly/i);
    assert.match(set, /SameSite=Lax/i);
    assert.match(set, /Path=\//);
    assert.match(set, /Max-Age=2592000/);
    assert.doesNotMatch(set, /Secure/);
    assert.deepEqual(await (await b.call('GET', '/api/auth/me')).json(), { email: 'somchai@example.com' });
    assert.deepEqual(await (await b.call('GET', '/api/workspaces')).json(), []);
  });

  test('an e-mail is taken whatever its case; passwords are 8–128 characters; e-mails must look like e-mails', async () => {
    await browser().call('POST', '/api/auth/signup', {
      email: 'somchai@example.com',
      password: 'x'.repeat(8),
    });
    assert.deepEqual(
      await error(
        await browser().call('POST', '/api/auth/signup', {
          email: 'SOMCHAI@example.com',
          password: 'x'.repeat(8),
        }),
      ),
      { status: 409, code: 'EMAIL_TAKEN' },
    );
    for (const [email, password, status] of [
      ['a@example.com', 'x'.repeat(7), 400],
      ['b@example.com', 'x'.repeat(128), 201],
      ['c@example.com', 'x'.repeat(129), 400],
      ['somchai', 'x'.repeat(8), 400],
      ['', 'x'.repeat(8), 400],
    ])
      assert.equal(
        (await browser().call('POST', '/api/auth/signup', { email, password })).status,
        status,
        email,
      );
  });

  test('log in: right password opens a new session; a wrong password and an unknown e-mail look the same', async () => {
    await browser().call('POST', '/api/auth/signup', {
      email: 'somchai@example.com',
      password: 'right-password',
    });
    const b = browser();
    const ok = await b.call('POST', '/api/auth/login', {
      email: 'Somchai@example.com',
      password: 'right-password',
    });
    assert.equal(ok.status, 200);
    assert.ok(b.cookie.startsWith('sid='));
    const wrong = await browser().call('POST', '/api/auth/login', {
      email: 'somchai@example.com',
      password: 'wrong-password',
    });
    const unknown = await browser().call('POST', '/api/auth/login', {
      email: 'nobody@example.com',
      password: 'wrong-password',
    });
    const [w, u] = [await wrong.json(), await unknown.json()];
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(w, u);
    assert.equal(w.error.code, 'LOGIN_FAILED');
  });

  test('without a valid session every route is refused, except signing up, logging in and the OA webhook', async () => {
    const b = browser();
    for (const path of [
      api.w('/schedules'),
      api.w('/deliveries'),
      api.a('/status'),
      '/api/auth/me',
      api.w('/oa/acknowledgements'),
      '/api/workspaces',
    ])
      assert.deepEqual(await error(await b.call('GET', path)), { status: 401, code: 'AUTH_REQUIRED' }, path);
    b.cookie = 'sid=' + 'A'.repeat(43);
    assert.equal((await b.call('GET', api.w('/schedules'))).status, 401);
    // Not a 401: the webhook is open to LINE (here it is simply switched off).
    assert.equal((await b.call('POST', '/api/oa/webhook', {})).status, 404);
  });

  test('five wrong passwords in 15 minutes lock that e-mail for 15 minutes, known or not; success resets', async () => {
    const minute = 60_000;
    const login = (email, password) => browser().call('POST', '/api/auth/login', { email, password });
    await browser().call('POST', '/api/auth/signup', {
      email: 'somchai@example.com',
      password: 'right-password',
    });
    for (let i = 0; i < 4; i++)
      assert.equal((await login('somchai@example.com', 'wrong-password')).status, 401);
    assert.equal((await login('somchai@example.com', 'right-password')).status, 200);
    for (let i = 0; i < 4; i++)
      assert.equal((await login('somchai@example.com', 'wrong-password')).status, 401);
    api.clock.advance(16 * minute);
    assert.equal((await login('somchai@example.com', 'wrong-password')).status, 401); // a new window: 1 of 5
    for (let i = 0; i < 4; i++)
      assert.equal((await login(' Somchai@Example.com', 'wrong-password')).status, 401);
    const locked = await login('somchai@example.com', 'right-password');
    assert.deepEqual(await error(locked), { status: 429, code: 'LOGIN_THROTTLED' });
    api.clock.advance(14 * minute);
    assert.equal((await login('somchai@example.com', 'right-password')).status, 429);
    api.clock.advance(1 * minute + 1000);
    assert.equal((await login('somchai@example.com', 'right-password')).status, 200);

    for (let i = 0; i < 5; i++)
      assert.equal((await login('nobody@example.com', 'whatever-pass')).status, 401);
    assert.deepEqual(await error(await login('nobody@example.com', 'whatever-pass')), {
      status: 429,
      code: 'LOGIN_THROTTLED',
    });
  });

  test('logging out ends that session only', async () => {
    const one = browser();
    await one.call('POST', '/api/auth/signup', { email: 'somchai@example.com', password: 'x'.repeat(10) });
    const two = browser();
    await two.call('POST', '/api/auth/login', { email: 'somchai@example.com', password: 'x'.repeat(10) });
    const ended = one.cookie;
    const res = await one.call('POST', '/api/auth/logout');
    assert.equal(res.status, 204);
    assert.match(res.headers.get('set-cookie'), /^sid=;.*Max-Age=0/);
    one.cookie = ended;
    assert.equal((await one.call('GET', '/api/workspaces')).status, 401);
    assert.equal((await two.call('GET', '/api/workspaces')).status, 200);
  });
}

test('passwords are stored as scrypt with a random salt, never as typed', async () => {
  const { hashPassword, passwordMatches } = await import('../dist/modules/auth/model/password.js');
  const a = await hashPassword('correct horse');
  const b = await hashPassword('correct horse');
  assert.match(a, /^scrypt\$16384\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  assert.notEqual(a, b);
  assert.ok(!a.includes('correct horse'));
  assert.equal(await passwordMatches('correct horse', a), true);
  assert.equal(await passwordMatches('wrong horse', a), false);
  assert.equal(await passwordMatches('x', 'not-a-hash'), false);
});

test('an expired session is refused', async () => {
  const { sessionLifetimeMs } = await import('../dist/modules/auth/model/session.js');
  assert.equal(sessionLifetimeMs, 30 * 24 * 60 * 60 * 1000);
  const api2 = await startApi(undefined, { anonymous: true });
  try {
    const res = await fetch(api2.base + '/api/auth/signup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'old@example.com', password: 'x'.repeat(10) }),
    });
    const cookie = res.headers.get('set-cookie').split(';')[0];
    api2.clock.advance(sessionLifetimeMs + 1000);
    assert.equal((await fetch(api2.base + '/api/workspaces', { headers: { cookie } })).status, 401);
  } finally {
    await api2.close();
  }
});
