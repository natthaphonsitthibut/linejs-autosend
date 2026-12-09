import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import {
  cliArgs,
  cliPath,
  LinejsGateway,
  loginFailure,
  readLoginOutput,
} from '../dist/modules/line/gateway/linejs-cli.gateway.js';
import { isLocal } from '../dist/shared/http/local-only.guard.js';
import { SendUnconfirmed } from '../dist/modules/line/model/line.errors.js';
import { BeforeSendError, group } from './support.mjs';

// Behaviour shared with the SDK adapter is in line-contract.test.mjs; this file keeps what only the CLI does.

function cli(answers) {
  const calls = [];
  const invoke = async (args) => {
    calls.push(args);
    const key = args.slice(0, 2).join(' ');
    const answer = typeof answers[key] === 'function' ? answers[key](args) : answers[key];
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { calls, invoke };
}
function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.kill = () => {
    child.emit('close', null);
    return true;
  };
  return child;
}
const tick = () => new Promise((r) => setImmediate(r));
const qrText = [
  '',
  '████  ██',
  '██  ████',
  '',
  'Scan this URL with LINE:',
  'https://line.me/R/au/lgn/sq/abc',
  '',
].join('\n');

test('the pinned CLI resolves to a file under ESM', () => {
  assert.ok(existsSync(cliPath()));
});

test('every CLI call uses the plain LINE endpoint, not the encrypted gateway', () => {
  assert.ok(cliArgs('/x/line-session.json').includes('--no-legy-encrypted'));
  assert.ok(!cliArgs('/x/line-session.json').includes('--legy-encrypted'));
});

test('reads the QR grid, URL and then the PIN from login output', () => {
  const scan = readLoginOutput(qrText);
  assert.equal(scan.url, 'https://line.me/R/au/lgn/sq/abc');
  assert.deepEqual(scan.qr, [
    [true, true, false, true],
    [true, false, true, true],
  ]);
  assert.equal(scan.pin, undefined);
  assert.equal(readLoginOutput(qrText + '\nEnter this PIN in the LINE app:\n  123456\n').pin, '123456');
});

test('reads a real CLI QR (border rows included) as the exact code grid', () => {
  const text = readFileSync(new URL('fixtures/login-qr.txt', import.meta.url), 'utf8');
  const expected = JSON.parse(readFileSync(new URL('fixtures/login-qr.json', import.meta.url), 'utf8'));
  const seen = readLoginOutput(text);
  assert.equal(seen.url, 'https://line.me/R/au/lgn/sq/fixture-not-a-real-session');
  assert.deepEqual(seen.qr, expected);
});

test('login moves scan → pin → done and keeps no session output', async () => {
  const child = fakeChild();
  const g = new LinejsGateway(cli({}).invoke, () => child);
  g.startLogin();
  await tick();
  child.stderr.write(qrText);
  await tick();
  assert.equal(g.loginState().step, 'scan');
  const expires = Date.parse(g.loginState().expiresAt) - Date.now();
  assert.ok(expires > 170_000 && expires <= 180_000, 'QR deadline is about 3 minutes away');
  child.stderr.write('Enter this PIN in the LINE app:\n  654321\n');
  await tick();
  assert.equal(g.loginState().step, 'pin');
  assert.equal(g.loginState().pin, '654321');
  child.stdout.write(JSON.stringify({ ok: true, saved: true, account: { displayName: 'Owner' } }));
  await tick();
  child.emit('close', 0);
  await tick();
  assert.deepEqual(g.loginState(), { step: 'done', displayName: 'Owner' });
});

test('a failed login shows the CLI reason without URLs or tokens', async () => {
  const err =
    '{"error":{"code":"AUTH_FAILED","message":"LINE authentication failed: rejected https://line.me/x?t=abc token ' +
    'A'.repeat(40) +
    '"}}\n';
  assert.equal(
    loginFailure(qrText + err),
    'เชื่อมต่อบัญชี LINE ไม่สำเร็จ (AUTH_FAILED: LINE authentication failed: rejected [url] token […])',
  );
  assert.equal(loginFailure('garbage'), 'เชื่อมต่อบัญชี LINE ไม่สำเร็จ โปรดลองอีกครั้ง');
  const child = fakeChild();
  const g = new LinejsGateway(cli({}).invoke, () => child);
  g.startLogin();
  await tick();
  child.stderr.write('{"error":{"code":"TIMEOUT","message":"Request timed out"}}\n');
  await tick();
  child.emit('close', 1);
  await tick();
  assert.deepEqual(g.loginState(), {
    step: 'failed',
    reason: 'เชื่อมต่อบัญชี LINE ไม่สำเร็จ (TIMEOUT: Request timed out)',
  });
});

test('a cancelled or failed login reports failure', async () => {
  const child = fakeChild();
  const g = new LinejsGateway(cli({}).invoke, () => child);
  g.startLogin();
  await tick();
  g.cancelLogin();
  await tick();
  assert.equal(g.loginState().step, 'failed');
  g.cancelLogin(); // closing the message clears it for good
  assert.equal(g.loginState().step, 'idle');
});

/** What execFile rejects with when the CLI exits non-zero: its stderr travels on the error. */
const exited = (stderr) => Object.assign(new Error('Command failed: line chats send'), { stderr });
const errorLine = (code, message) => JSON.stringify({ error: { code, message } }) + '\n';

test('send passes the text as one --text= argument and checks the receipt', async () => {
  const c = cli({ 'chats send': (args) => ({ ok: true, message: { id: 'm1', to: args[2] } }) });
  const g = new LinejsGateway(c.invoke, fakeChild);
  assert.equal(await g.send(group(1), '- เริ่มด้วยขีด'), 'm1');
  assert.deepEqual(c.calls[0], ['chats', 'send', group(1), '--text=- เริ่มด้วยขีด']);
  // LINE's reply to an E2EE group message carries the ID but no `to`: the command named the group, so the ID is enough.
  const noTo = new LinejsGateway(
    cli({ 'chats send': { ok: true, message: { id: 'm2', from: 'u1' } } }).invoke,
    fakeChild,
  );
  assert.equal(await noTo.send(group(1), 'hi'), 'm2');
  for (const reply of [
    { ok: true, message: { id: 'm1', to: group(2) } },
    { ok: true, message: {} },
    { ok: false },
    new Error('timeout'),
  ]) {
    const g2 = new LinejsGateway(cli({ 'chats send': reply }).invoke, fakeChild);
    await assert.rejects(g2.send(group(1), 'hi'), (e) => !(e instanceof BeforeSendError));
  }
  await assert.rejects(g.send('not-a-group', 'hi'), BeforeSendError);
});

test('a send that may have gone out says why it is unconfirmed, with nothing secret in it', async () => {
  const cases = [
    [
      Object.assign(new Error('Command failed'), { killed: true, signal: 'SIGKILL', stderr: '' }),
      'timeout',
      null,
    ],
    [
      exited(errorLine('E2EE_FAILED', 'no key at https://gf.line.naver.jp/x for ' + 'B'.repeat(40))),
      'exit',
      'E2EE_FAILED: no key at [url] for […]',
    ],
    [new SyntaxError('Unexpected token S in JSON at position 0'), 'output', null],
    ['Sent message 1', 'receipt', 'not an object'],
    [{ ok: true, message: { id: 'm1', to: group(2) } }, 'receipt', 'to: another chat'],
    [{ ok: true, message: { id: 5, to: group(1) } }, 'receipt', 'id: number'],
    [{ ok: true, message: { from: 'u1', text: 'hi' } }, 'receipt', 'id: missing'],
    [{ done: true }, 'receipt', 'ok: missing · message: missing (keys: done)'],
  ];
  for (const [answer, reason, detail] of cases) {
    const g = new LinejsGateway(cli({ 'chats send': answer }).invoke, fakeChild);
    await assert.rejects(
      g.send(group(1), 'hi'),
      (e) =>
        e instanceof SendUnconfirmed &&
        !(e instanceof BeforeSendError) &&
        e.reason === reason &&
        e.detail === detail,
      `${reason}: ${JSON.stringify(answer)}`,
    );
  }
});

test('the API answers only this machine', () => {
  const req = (addr, host, origin) => ({
    socket: { remoteAddress: addr },
    headers: { host, ...(origin ? { origin } : {}) },
  });
  assert.ok(isLocal(req('127.0.0.1', '127.0.0.1:4314')));
  assert.ok(isLocal(req('::1', 'localhost:4200', 'http://localhost:4200')));
  assert.ok(!isLocal(req('192.168.1.5', '127.0.0.1:4314')));
  assert.ok(!isLocal(req('127.0.0.1', 'evil.example:4314')));
  assert.ok(!isLocal(req('127.0.0.1', '127.0.0.1:4314', 'https://evil.example')));
});

test('account carries the LINE profile picture only — never phone or e-mail — and reads it once per login', async () => {
  const c = cli({
    'auth status': { authenticated: true, displayName: 'Owner', mid: 'u' + '1'.repeat(32) },
    'profile get': {
      displayName: 'Owner',
      picturePath: '/0hAbC-12_x',
      phone: '+66 81 000 0000',
      email: 'x@example.com',
    },
  });
  const g = new LinejsGateway(c.invoke, fakeChild);
  const a = await g.account();
  assert.deepEqual(a, {
    loggedIn: true,
    displayName: 'Owner',
    pictureUrl: 'https://profile.line-scdn.net/0hAbC-12_x/preview',
  });
  await g.account();
  assert.equal(c.calls.filter((x) => x[0] === 'profile').length, 1);
});
