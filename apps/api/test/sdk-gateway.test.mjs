// What only the in-process LINEJS SDK adapter does: login events, its own QR grid, and the shared session file.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  LinejsSdk,
  LinejsSdkGateway,
  openProfileFile,
  baseOptions,
  qrGridOf,
} from '../dist/modules/line/gateway/linejs-sdk.gateway.js';

const tick = () => new Promise((r) => setImmediate(r));
const mid = 'u' + '1'.repeat(32);
const client = (displayName = 'Owner') => ({
  profile: { mid, displayName, picturePath: '/p' },
  getProfile: async () => ({ mid, displayName }),
  chats: async () => [],
  sendText: async () => ({ id: 'm' }),
  closed: false,
  close() {
    this.closed = true;
  },
});

/** A LINEJS login the test steps through: `qr(url)`, `pin(code)`, then `done(client)` or `fail(error)`. */
function stepLogin(saved = null) {
  const s = { saved, forgotten: false };
  s.sdk = {
    restore: async () => s.saved,
    forget: async () => {
      s.forgotten = true;
      s.saved = null;
    },
    login: (on, signal) =>
      new Promise((resolve, reject) => {
        s.on = on;
        s.signal = signal;
        s.done = (c) => resolve(c);
        s.fail = (e) => reject(e);
        signal.addEventListener('abort', () =>
          reject(Object.assign(new Error('aborted'), { type: 'ClientClosed' })),
        );
      }),
  };
  return s;
}

test('login moves scan (with a QR grid made here) → pin → done, then uses the new session', async () => {
  const s = stepLogin();
  const g = new LinejsSdkGateway(s.sdk);
  assert.equal(g.startLogin().step, 'starting');
  await tick();
  s.on.qr('https://line.me/R/au/lgn/sq/abc?secret=x');
  const scan = g.loginState();
  assert.equal(scan.step, 'scan');
  assert.equal(scan.url, 'https://line.me/R/au/lgn/sq/abc?secret=x');
  assert.ok(
    scan.qr.length >= 21 && scan.qr.every((row) => row.length === scan.qr.length),
    'a square QR grid',
  );
  const expires = Date.parse(scan.expiresAt) - Date.now();
  assert.ok(expires > 170_000 && expires <= 180_000, 'QR deadline is about 3 minutes away');
  s.on.pin('654321');
  assert.deepEqual([g.loginState().step, g.loginState().pin], ['pin', '654321']);
  s.done(client('New'));
  await tick();
  assert.deepEqual(g.loginState(), { step: 'done', displayName: 'New' });
  assert.equal((await g.account()).displayName, 'New');
});

test('a second start while logging in keeps the first login', async () => {
  const s = stepLogin();
  const g = new LinejsSdkGateway(s.sdk);
  g.startLogin();
  await tick();
  const first = s.signal;
  g.startLogin();
  await tick();
  assert.equal(s.signal, first);
});

test('a cancelled login stops LINEJS, keeps the old session, then clears', async () => {
  const old = client('Old');
  const s = stepLogin(old);
  const g = new LinejsSdkGateway(s.sdk);
  g.startLogin();
  await tick();
  g.cancelLogin();
  await tick();
  assert.ok(s.signal.aborted);
  assert.deepEqual(g.loginState(), { step: 'failed', reason: 'ยกเลิกการเชื่อมต่อแล้ว' });
  assert.equal((await g.account()).displayName, 'Old');
  g.cancelLogin();
  assert.equal(g.loginState().step, 'idle');
});

test('a login past its deadline fails and stops LINEJS', async () => {
  const s = stepLogin();
  const g = new LinejsSdkGateway(s.sdk, { loginTimeoutMs: 20 });
  g.startLogin();
  await new Promise((r) => setTimeout(r, 40));
  assert.ok(s.signal.aborted);
  assert.deepEqual(g.loginState(), { step: 'failed', reason: 'คิวอาร์โค้ดหมดอายุ โปรดเริ่มเชื่อมต่อใหม่อีกครั้ง' });
});

test('a failed login shows LINE’s reason without URLs or tokens', async () => {
  const s = stepLogin();
  const g = new LinejsSdkGateway(s.sdk);
  g.startLogin();
  await tick();
  s.fail(
    Object.assign(new Error('rejected https://line.me/x?t=abc token ' + 'A'.repeat(40)), {
      type: 'TimeoutError',
    }),
  );
  await tick();
  assert.deepEqual(g.loginState(), {
    step: 'failed',
    reason: 'เชื่อมต่อบัญชี LINE ไม่สำเร็จ (TimeoutError: rejected [url] token […])',
  });
});

test('logout forgets the saved session and closes the client', async () => {
  const c = client();
  const s = stepLogin(c);
  const g = new LinejsSdkGateway(s.sdk);
  assert.equal((await g.account()).loggedIn, true);
  await g.logout();
  assert.ok(s.forgotten && c.closed);
  assert.equal((await g.account()).loggedIn, false);
});

test('the QR grid is the code itself: no quiet zone, finder patterns in three corners', () => {
  const qr = qrGridOf('https://line.me/R/au/lgn/sq/abc');
  const n = qr.length;
  for (const [y, x] of [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ])
    assert.ok(qr[y][x] && qr[y][x + 6] && qr[y + 6][x] && qr[y + 6][x + 6], `finder at ${y},${x}`);
  assert.ok(qr.every((row) => row.length === n));
});

test('LINEJS always uses the plain endpoint, not the encrypted gateway, with a timeout per call', () => {
  const o = baseOptions({}, 'ANDROIDSECONDARY');
  assert.deepEqual(o.legy, { encrypted: false });
  assert.equal(o.device, 'ANDROIDSECONDARY');
});

const dir = () => mkdtempSync(join(tmpdir(), 'line-sdk-'));
/** What the LINEJS CLI saves after a QR login (values are fakes). */
const cliProfile = {
  version: 1,
  name: 'line-session',
  createdAt: '2026-12-08T00:00:00.000Z',
  updatedAt: '2026-12-08T00:00:00.000Z',
  device: 'ANDROIDSECONDARY',
  authToken: 'fake-access-token',
  storage: { refreshToken: 'fake-refresh', expire: 1900000000, reqseq: { talk: 3 } },
  profile: { mid, displayName: 'Owner', picturePath: '/0hAbC' },
  account: { mid, displayName: 'Owner' },
  login: { method: 'qr', at: '2026-12-08T00:00:00.000Z' },
};

test('a session saved by the CLI is restored by the SDK without a network call', async () => {
  const path = join(dir(), 'line-session.json');
  writeFileSync(path, JSON.stringify(cliProfile), { mode: 0o600 });
  const restored = await new LinejsSdk(path).restore();
  assert.equal(restored.profile.displayName, 'Owner');
  assert.equal(restored.profile.picturePath, '/0hAbC');
  restored.close();
  assert.equal(await new LinejsSdk(join(dir(), 'none.json')).restore(), null);
});

test('the session file keeps the CLI format: storage and a new token written in place, owner-only, nothing lost', async () => {
  const path = join(dir(), 'line-session.json');
  writeFileSync(path, JSON.stringify(cliProfile), { mode: 0o644 });
  const file = await openProfileFile(path);
  await file.setStorage('refreshToken', 'next-refresh');
  await file.setAuthToken('next-token');
  const saved = JSON.parse(readFileSync(path, 'utf8'));
  assert.equal(saved.authToken, 'next-token');
  assert.equal(saved.storage.refreshToken, 'next-refresh');
  assert.deepEqual(saved.storage.reqseq, { talk: 3 });
  assert.deepEqual(saved.profile, cliProfile.profile);
  assert.equal(saved.login.method, 'qr');
  assert.equal(statSync(path).mode & 0o777, 0o600);
});

test('forget deletes the session file', async () => {
  const path = join(dir(), 'line-session.json');
  writeFileSync(path, JSON.stringify(cliProfile), { mode: 0o600 });
  await new LinejsSdk(path).forget();
  assert.ok(!existsSync(path));
  await new LinejsSdk(path).forget(); // already gone: fine
});
