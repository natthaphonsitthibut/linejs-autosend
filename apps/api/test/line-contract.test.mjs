// One contract for every way of reaching LINE: the same behaviour through the LINEJS CLI and the in-process SDK.
// Each adapter is driven by a double at its own edge only (CLI: the process call · SDK: the LINEJS client).
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { EventEmitter } from 'node:events';
import { LinejsGateway } from '../dist/modules/line/gateway/linejs-cli.gateway.js';
import { LinejsSdkGateway } from '../dist/modules/line/gateway/linejs-sdk.gateway.js';
import { SendUnconfirmed, SessionError } from '../dist/modules/line/model/line.errors.js';
import { BeforeSendError, group } from './support.mjs';

const tick = () => new Promise((r) => setImmediate(r));
const mid = 'u' + '1'.repeat(32);

/**
 * A scenario, in LINE's terms. `verify` / `send`: an answer, `{ fail: [code, message] }` or `{ hang: true }`.
 * `send` may also be a function of the group it was sent to.
 */
const scenario = (over = {}) => ({
  loggedIn: true,
  displayName: 'Owner',
  picturePath: '/0hAbC-12_x',
  chats: [],
  verify: 'ok',
  send: (to) => ({ id: 'm1', to }),
  ...over,
});

/** CLI: answers what `line …` would print (or how the process would fail). */
function cliGateway(s) {
  const exited = ([code, message]) =>
    Object.assign(new Error('Command failed'), {
      stderr: JSON.stringify({ error: { code, message } }) + '\n',
    });
  const killed = () =>
    Object.assign(new Error('Command failed'), { killed: true, signal: 'SIGKILL', stderr: '' });
  const answer = (a, ok) => {
    if (a?.fail) throw exited(a.fail);
    if (a?.hang) throw killed();
    return ok(a);
  };
  const invoke = async (args) => {
    await tick();
    const key = args.slice(0, 2).join(' ');
    if (key === 'auth status') {
      if (!args.includes('--verify')) return { authenticated: s.loggedIn, displayName: s.displayName, mid };
      if (!s.loggedIn) return { authenticated: false };
      return answer(s.verify, () => ({ authenticated: true, verified: true }));
    }
    if (key === 'profile get')
      return { picturePath: s.picturePath, phone: '+66 81 000 0000', email: 'x@example.com' };
    if (key === 'chats list') return { chats: s.chats };
    if (key === 'chats send') {
      const reply = typeof s.send === 'function' ? s.send(args[2]) : s.send;
      return answer(reply, (r) => ({ ok: true, message: r }));
    }
    throw new Error('unexpected ' + key);
  };
  return new LinejsGateway(invoke, () => new EventEmitter());
}

/** SDK: a LINEJS client that answers (or fails the way LINEJS does: an error with a `type`). */
function sdkGateway(s) {
  const failed = ([type, message]) => Object.assign(new Error(message), { type });
  const answer = async (a, ok) => {
    await tick();
    if (a?.fail) throw failed(a.fail);
    if (a?.hang) return new Promise(() => {});
    return ok(a);
  };
  const profile = { mid, displayName: s.displayName, picturePath: s.picturePath, phone: '+66', email: 'x@y' };
  const client = {
    profile,
    getProfile: () => answer(s.verify, () => profile),
    chats: async () => s.chats,
    sendText: (to) => answer(typeof s.send === 'function' ? s.send(to) : s.send, (r) => r),
    close() {},
  };
  const sdk = {
    restore: async () => (s.loggedIn ? client : null),
    login: () => new Promise(() => {}),
    forget: async () => {},
  };
  return new LinejsSdkGateway(sdk, { callTimeoutMs: 50 });
}

for (const [name, make] of [
  ['cli', cliGateway],
  ['sdk', sdkGateway],
]) {
  describe(`LINE gateway contract (${name})`, () => {
    test('account: the name and the profile picture only — never phone or e-mail', async () => {
      assert.deepEqual(await make(scenario()).account(), {
        loggedIn: true,
        displayName: 'Owner',
        pictureUrl: 'https://profile.line-scdn.net/0hAbC-12_x/preview',
      });
      assert.equal((await make(scenario({ picturePath: '//evil.example/x' })).account()).pictureUrl, null);
    });

    test('account without a saved session is not connected', async () => {
      assert.equal((await make(scenario({ loggedIn: false })).account()).loggedIn, false);
    });

    test('groups lists only group chats, sorted by name', async () => {
      const g = make(
        scenario({
          chats: [
            { mid: group(2), name: 'ข' },
            { mid: 'u' + '1'.repeat(32), name: 'friend' },
            { mid: group(1), name: 'ก' },
            { mid: group(3), name: '' },
            { mid: 'r123', name: 'room' },
          ],
        }),
      );
      assert.deepEqual(await g.groups(), [
        { id: group(1), name: 'ก' },
        { id: group(2), name: 'ข' },
        { id: group(3), name: group(3) },
      ]);
    });

    test('verify tells why the session does not work (logged out, revoked, network, unknown)', async () => {
      const cases = [
        ['ok', null],
        [{ fail: ['AUTH_FAILED', 'Request failed: NOT_AUTHORIZED_DEVICE (code 10051)'] }, 'logged-out'],
        [{ fail: ['AUTH_FAILED', 'Request internal failed: status=403 method=getProfile'] }, 'revoked'],
        [{ fail: ['REQUEST_FAILED', 'status=401 method=getProfile'] }, 'revoked'],
        [{ fail: ['NETWORK', 'connect ETIMEDOUT 147.92.1.1:443'] }, 'network'],
        [{ fail: ['REQUEST_FAILED', 'fetch failed'] }, 'network'],
        [{ hang: true }, 'network'],
        [{ fail: ['ODD', 'something odd'] }, 'unknown'],
      ];
      for (const [verify, kind] of cases) {
        const g = make(scenario({ verify }));
        if (kind === null) await g.verify();
        else
          await assert.rejects(
            g.verify(),
            (e) => e instanceof SessionError && e instanceof BeforeSendError && e.kind === kind,
            `${kind}: ${JSON.stringify(verify)}`,
          );
      }
      await assert.rejects(make(scenario({ loggedIn: false })).verify(), (e) => e.kind === 'logged-out');
    });

    test('the reason kept from a failed check has no URL or token in it', async () => {
      const g = make(
        scenario({
          verify: {
            fail: [
              'AUTH_FAILED',
              'NOT_AUTHORIZED_DEVICE at https://gf.line.naver.jp/S4?t=x token ' + 'B'.repeat(40),
            ],
          },
        }),
      );
      await assert.rejects(
        g.verify(),
        (e) => e.detail === 'AUTH_FAILED: NOT_AUTHORIZED_DEVICE at [url] token […]',
      );
    });

    test('send returns the message ID; a reply without `to` is enough (E2EE groups)', async () => {
      assert.equal(await make(scenario()).send(group(1), '- เริ่มด้วยขีด'), 'm1');
      assert.equal(await make(scenario({ send: { id: 'm2', from: 'u1' } })).send(group(1), 'hi'), 'm2');
    });

    test('a send that never started cannot duplicate anything', async () => {
      await assert.rejects(make(scenario()).send('not-a-group', 'hi'), BeforeSendError);
      await assert.rejects(make(scenario()).send(group(1), ''), BeforeSendError);
    });

    test('a send that may have gone out says why it is unconfirmed, with nothing secret in it', async () => {
      const cases = [
        [{ hang: true }, 'timeout', null],
        [
          { fail: ['E2EE_FAILED', 'no key at https://gf.line.naver.jp/x for ' + 'B'.repeat(40)] },
          'exit',
          'E2EE_FAILED: no key at [url] for […]',
        ],
        [{ id: 'm1', to: group(2) }, 'receipt', 'to: another chat'],
        [{ id: 5, to: group(1) }, 'receipt', 'id: number'],
        [{ from: 'u1', text: 'hi' }, 'receipt', 'id: missing'],
      ];
      for (const [send, reason, detail] of cases) {
        await assert.rejects(
          make(scenario({ send })).send(group(1), 'hi'),
          (e) =>
            e instanceof SendUnconfirmed &&
            !(e instanceof BeforeSendError) &&
            e.reason === reason &&
            e.detail === detail,
          `${reason}: ${JSON.stringify(send)}`,
        );
      }
    });

    test('calls to LINE run one at a time', async () => {
      let running = 0,
        peak = 0;
      const g = make(
        scenario({
          send: (to) => {
            running++;
            peak = Math.max(peak, running);
            setImmediate(() => running--);
            return { id: 'x', to };
          },
        }),
      );
      await Promise.all([g.send(group(1), 'a'), g.send(group(1), 'b'), g.send(group(1), 'c')]);
      assert.equal(peak, 1);
    });
  });
}
