// Each team's LINE accounts and OA over real HTTP (docs/stories/line-accounts.md), LINE and the Messaging API faked.
// In-memory every run and again on PostgreSQL with TEST_DATABASE_URL.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { DataSource } from 'typeorm';
import { lineAccountsResponse, lineAccountResponse } from '../dist/modules/line/dto/line.response.js';
import { acknowledgementsResponse, oaChannelResponse } from '../dist/modules/oa/dto/oa.response.js';
import { deliveriesResponse } from '../dist/modules/schedule/dto/delivery.response.js';
import { SessionError } from '../dist/modules/line/model/line.errors.js';
import { group, input, startApi, until } from './support.mjs';

const url = process.env.TEST_DATABASE_URL;
const error = async (res) => ({ status: res.status, code: (await res.json()).error?.code });
let api;
describe('LINE accounts on in-memory repositories', () => {
  beforeEach(async () => {
    api = await startApi(undefined, { oaSecret: 'team-one-channel-secret' });
  });
  afterEach(() => api.close());
  contract();
});
describe(
  'LINE accounts on PostgreSQL',
  { skip: url ? false : 'set TEST_DATABASE_URL to run on PostgreSQL' },
  () => {
    before(async () => {
      api = await startApi(url, { oaSecret: 'team-one-channel-secret' });
    });
    after(() => api.close());
    beforeEach(() => api.reset());
    contract();

    test('a deleted user leaves the account connected by no one (ON DELETE SET NULL)', async () => {
      const nid = await member('nid@example.com', 'editor');
      await nid.post(api.a('/login'));
      await connected(nid);
      const db = api.app.get(DataSource);
      await db.query(`DELETE FROM users WHERE email = 'nid@example.com'`);
      const after = statusOf(await (await api.get(api.a('/status'))).json());
      assert.equal(after.loggedIn, true);
      assert.equal(after.connectedBy, null);
      const [row] = await db.query('SELECT connected_by, connected_at FROM line_accounts');
      assert.equal(row.connected_by, null);
      assert.ok(row.connected_at);
    });

    test('OA secrets are stored sealed: neither the secret nor the token is readable in the table', async () => {
      const [row] = await api.app
        .get(DataSource)
        .query('SELECT channel_secret_sealed, access_token_sealed FROM line_oa_channels');
      assert.match(row.channel_secret_sealed, /^v1:/);
      assert.match(row.access_token_sealed, /^v1:/);
      assert.doesNotMatch(
        row.channel_secret_sealed + row.access_token_sealed,
        /team-one-channel-secret|test-access-token/,
      );
    });
  },
);

/** Another person with a team of their own (and its first LINE account). */
const otherTeam = async () => {
  const dao = await api.user('dao@example.com');
  const team = (await (await dao.post('/api/workspaces', { name: 'ทีมดาว' })).json()).id;
  const account = (await (await dao.post(`/api/w/${team}/line/accounts`, {})).json()).id;
  return { dao, team, account, path: (p = '') => `/api/w/${team}/line/accounts/${account}${p}` };
};
/** A member of the first team with this role (invited by the owner, invitation accepted). */
const member = async (email, role) => {
  const { token } = await (await api.post(api.w('/invitations'), { email, role })).json();
  const who = await api.user(email);
  await who.post(`/api/invitations/${token}/accept`);
  return who;
};
const statusOf = (body) => lineAccountResponse.omit({ id: true, name: true }).parse(body);
/** Waits until the fake LINE finished the QR and PIN steps and the console saw it. */
const connected = (who) => until(async () => (await (await who.get(api.a('/login'))).json()).step === 'done');
const sign = (body, key) => createHmac('sha256', key).update(body).digest('base64');
const press = (ticket, userId = 'U1') =>
  JSON.stringify({
    destination: 'U0',
    events: [
      {
        type: 'postback',
        replyToken: 'r-' + userId,
        source: { type: 'group', groupId: group(1), userId },
        postback: { data: 'ack:' + ticket },
      },
    ],
  });
const webhook = (channel, body, key) =>
  fetch(`${api.base}/api/oa/${channel}/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-line-signature': sign(body, key) },
    body,
  });

function contract() {
  test('a team has up to 3 LINE accounts; unnamed ones are numbered; each lists its own status', async () => {
    const first = lineAccountsResponse.parse(await (await api.get(api.w('/line/accounts'))).json());
    assert.deepEqual(
      first.map((a) => [a.id, a.name, a.loggedIn]),
      [[api.account, 'บัญชี LINE 1', false]],
    );
    const second = await api.post(api.w('/line/accounts'), { name: '  บอทเย็น ' });
    assert.equal(second.status, 201);
    assert.equal(lineAccountResponse.parse(await second.json()).name, 'บอทเย็น');
    assert.equal((await (await api.post(api.w('/line/accounts'), {})).json()).name, 'บัญชี LINE 3');
    assert.deepEqual(await error(await api.post(api.w('/line/accounts'), {})), {
      status: 409,
      code: 'LINE_ACCOUNT_LIMIT',
    });
    for (const body of [{ name: '' }, { name: 'x'.repeat(51) }, { name: 'x', extra: 1 }])
      assert.equal((await api.post(api.w('/line/accounts'), body)).status, 400);
    const [, two] = await (await api.get(api.w('/line/accounts'))).json();
    assert.equal((await api.put(api.a('', two.id), { name: 'บอทเช้า' })).status, 200);
    assert.equal((await (await api.get(api.w('/line/accounts'))).json())[1].name, 'บอทเช้า');
  });

  test("another team's account is not found; nothing of it is reachable", async () => {
    const other = await otherTeam();
    for (const p of ['/status', '/groups', '/sessions', '/login'])
      assert.deepEqual(await error(await api.get(api.w(`/line/accounts/${other.account}${p}`))), {
        status: 404,
        code: 'LINE_ACCOUNT_NOT_FOUND',
      });
    assert.equal((await api.post(api.w(`/line/accounts/${other.account}/login`))).status, 404);
    assert.equal((await api.del(api.w(`/line/accounts/${other.account}`))).status, 404);
    assert.equal((await other.dao.get(api.a('/status'))).status, 404);
  });

  test('only the owner manages accounts; a viewer cannot connect; every member may look and check', async () => {
    const editor = await member('editor@example.com', 'editor');
    const viewer = await member('viewer@example.com', 'viewer');
    for (const res of [
      await editor.post(api.w('/line/accounts'), {}),
      await editor.put(api.a(), { name: 'บอท' }),
      await editor.del(api.a()),
      await viewer.post(api.a('/login')),
      await viewer.post(api.a('/login/cancel')),
      await viewer.post(api.a('/logout')),
    ])
      assert.deepEqual(await error(res), { status: 403, code: 'WORKSPACE_FORBIDDEN' });
    for (const who of [editor, viewer]) {
      assert.equal((await who.get(api.a('/status'))).status, 200);
      assert.equal((await who.post(api.a('/check'))).status, 200);
      assert.equal((await who.get(api.a('/sessions'))).status, 200);
    }
  });

  test('an editor connects an unconnected account and is recorded as who connected it', async () => {
    await api.post(api.a('/logout'));
    const nid = await member('nid@example.com', 'editor');
    assert.equal(statusOf(await (await api.get(api.a('/status'))).json()).connectedBy, null);
    assert.equal((await nid.post(api.a('/login'))).status, 200);
    await connected(nid);
    const [mine] = lineAccountsResponse.parse(await (await api.get(api.w('/line/accounts'))).json());
    assert.equal(mine.connectedBy, 'nid@example.com');
    assert.ok(mine.connectedAt);
  });

  test("another editor can neither take over nor end someone else's connection; they and the owner can", async () => {
    await api.post(api.a('/logout'));
    const nid = await member('nid@example.com', 'editor');
    const ton = await member('ton@example.com', 'editor');
    await nid.post(api.a('/login'));
    await connected(nid);
    for (const res of [await ton.post(api.a('/login')), await ton.post(api.a('/logout'))])
      assert.deepEqual(await error(res), { status: 403, code: 'LINE_ACCOUNT_NOT_YOURS' });
    assert.equal((await nid.post(api.a('/logout'))).status, 204);
    assert.equal(statusOf(await (await api.get(api.a('/status'))).json()).connectedBy, null);
    await nid.post(api.a('/login'));
    await connected(nid);
    assert.equal((await api.post(api.a('/logout'))).status, 204);
  });

  test('only the owner or whoever asked for the QR cancels it; a cancelled login records no one', async () => {
    await api.post(api.a('/logout'));
    const nid = await member('nid@example.com', 'editor');
    const ton = await member('ton@example.com', 'editor');
    await nid.post(api.a('/login'));
    assert.deepEqual(await error(await ton.post(api.a('/login/cancel'))), {
      status: 403,
      code: 'LINE_ACCOUNT_NOT_YOURS',
    });
    assert.equal((await api.post(api.a('/login/cancel'))).status, 204);
    await nid.post(api.a('/login'));
    assert.equal((await nid.post(api.a('/login/cancel'))).status, 204);
    await new Promise((r) => setTimeout(r, 60));
    const after = statusOf(await (await api.get(api.a('/status'))).json());
    assert.equal(after.loggedIn, false);
    assert.equal(after.connectedBy, null);
  });

  test('a connection nobody is recorded for (made before this rule) is ended by the owner only', async () => {
    const ton = await member('ton@example.com', 'editor');
    api.line.connect(); // as if connected before connections were recorded
    assert.deepEqual(await error(await ton.post(api.a('/logout'))), {
      status: 403,
      code: 'LINE_ACCOUNT_NOT_YOURS',
    });
    assert.equal((await api.post(api.a('/logout'))).status, 204);
  });

  test('a lost session keeps who connected it, so the console says whose phone to scan with', async () => {
    await api.post(api.a('/logout'));
    const nid = await member('nid@example.com', 'editor');
    await nid.post(api.a('/login'));
    await connected(nid);
    await api.post(api.a('/check')); // let the check that follows the login finish first
    api.line.verifyError = new SessionError('revoked');
    const checked = await (await api.post(api.a('/check'))).json();
    assert.equal(checked.state, 'expired');
    assert.equal(statusOf(await (await api.get(api.a('/status'))).json()).connectedBy, 'nid@example.com');
    assert.equal((await nid.post(api.a('/login'))).status, 200);
  });

  test('one QR at a time per team: a second account waits until the first is connected or cancelled', async () => {
    const two = (await (await api.post(api.w('/line/accounts'), {})).json()).id;
    await api.post(api.a('/login'));
    assert.deepEqual(await error(await api.post(api.a('/login', two))), {
      status: 409,
      code: 'LINE_LOGIN_BUSY',
    });
    const other = await otherTeam();
    assert.equal((await other.dao.post(other.path('/login'))).status, 200);
    await api.post(api.a('/login/cancel'));
    assert.equal((await api.post(api.a('/login', two))).status, 200);
  });

  test('a round sends from the account it names; the history says which; the log is per account', async () => {
    const two = (await (await api.post(api.w('/line/accounts'), { name: 'บอทเย็น' })).json()).id;
    await api.connect();
    await api.connect(two);
    const round = await (await api.post(api.w('/schedules'), input({ lineAccountId: two }))).json();
    assert.equal(round.lineAccountId, two);
    await api.post(api.w(`/schedules/${round.id}/send`));
    await until(async () =>
      (await (await api.get(api.w('/deliveries'))).json()).every((d) => d.status === 'sent'),
    );
    const rows = deliveriesResponse.parse(await (await api.get(api.w('/deliveries'))).json());
    assert.deepEqual(new Set(rows.map((d) => d.lineAccountId)), new Set([two]));
    assert.equal(api.gateways.for(two).sent.length, 3);
    assert.equal(api.line.sent.length, 0);

    const plain = await (await api.post(api.w('/schedules'), input({ name: 'ไม่เลือก' }))).json();
    assert.equal(plain.lineAccountId, null);
    await api.post(api.w(`/schedules/${plain.id}/send`));
    await until(async () => api.line.sent.length === 3);

    await api.post(api.w('/test-send'), { groupId: group(5), message: 'ทดสอบ', lineAccountId: two });
    await until(async () => api.gateways.for(two).sent.length === 4);

    const other = await otherTeam();
    assert.deepEqual(
      await error(await api.post(api.w('/schedules'), input({ lineAccountId: other.account }))),
      { status: 400, code: 'INVALID_SCHEDULE' },
    );
    assert.equal((await api.put(api.w(`/schedules/${plain.id}`), input({ lineAccountId: 999 }))).status, 400);
    assert.equal((await (await api.get(api.a('/sessions', two))).json())[0].kind, 'connected');
  });

  test('an account a round uses cannot be removed; an unused one is, and its session files go', async () => {
    const two = (await (await api.post(api.w('/line/accounts'), {})).json()).id;
    const round = await (await api.post(api.w('/schedules'), input({ lineAccountId: two }))).json();
    assert.deepEqual(await error(await api.del(api.a('', two))), {
      status: 409,
      code: 'LINE_ACCOUNT_IN_USE',
    });
    await api.put(api.w(`/schedules/${round.id}`), input({ lineAccountId: null }));
    assert.equal((await api.del(api.a('', two))).status, 204);
    assert.ok(api.gateways.forgotten.includes(two));
    assert.equal((await api.get(api.a('/status', two))).status, 404);
  });

  test('a team without accounts cannot send: every group fails before sending, safe to send again', async () => {
    assert.equal((await api.del(api.a())).status, 204);
    const round = await (await api.post(api.w('/schedules'), input())).json();
    await api.post(api.w(`/schedules/${round.id}/send`));
    await until(async () =>
      (await (await api.get(api.w('/deliveries'))).json()).every((d) => d.status === 'failed'),
    );
    const [row] = await (await api.get(api.w('/deliveries'))).json();
    assert.deepEqual([row.note, row.lineAccountId], ['ยังไม่ได้เชื่อมต่อบัญชี LINE หรือการเชื่อมต่อหลุด', null]);
  });

  test('deleting a team logs every one of its LINE accounts out at once', async () => {
    const two = (await (await api.post(api.w('/line/accounts'), {})).json()).id;
    await api.connect();
    assert.equal((await api.del(api.w())).status, 204);
    assert.ok(api.gateways.forgotten.includes(api.account));
    assert.ok(api.gateways.forgotten.includes(two));
  });

  test("the team's OA: settings never show the secret; its own webhook only; acknowledgements stay in the team", async () => {
    const settings = oaChannelResponse.parse(await (await api.get(api.w('/oa'))).json());
    assert.deepEqual(settings.channel, {
      id: api.channel,
      name: 'OA ทดสอบ',
      hasAccessToken: true,
      webhookPath: `/api/oa/${api.channel}/webhook`,
    });
    const renamed = await api.put(api.w('/oa'), { name: 'OA ฝ่ายบริการ' });
    assert.equal((await renamed.json()).channel.name, 'OA ฝ่ายบริการ');

    const other = await otherTeam();
    assert.deepEqual(await (await other.dao.get(`/api/w/${other.team}/oa`)).json(), { channel: null });
    assert.deepEqual(await error(await other.dao.put(`/api/w/${other.team}/oa`, { name: 'x' })), {
      status: 400,
      code: 'INVALID_OA',
    });
    const theirs = (
      await (
        await other.dao.put(`/api/w/${other.team}/oa`, {
          name: 'OA ดาว',
          channelSecret: 'dao-channel-secret',
        })
      ).json()
    ).channel;
    assert.equal(theirs.hasAccessToken, false);

    const body = press('A1');
    assert.equal((await webhook(api.channel, body, 'dao-channel-secret')).status, 401);
    assert.equal((await webhook(theirs.id, body, 'team-one-channel-secret')).status, 401);
    assert.equal((await webhook(api.channel, body, 'team-one-channel-secret')).status, 200);
    assert.equal((await webhook(theirs.id, body, 'dao-channel-secret')).status, 200);
    assert.equal((await webhook(999, body, 'x')).status, 404);

    const mine = acknowledgementsResponse.parse(await (await api.get(api.w('/oa/acknowledgements'))).json());
    const others = await (await other.dao.get(`/api/w/${other.team}/oa/acknowledgements`)).json();
    assert.deepEqual([mine.length, others.length], [1, 1]);
    assert.ok(api.oa.tokens.every((t) => t === 'test-access-token'));

    assert.equal((await api.del(api.w('/oa'))).status, 204);
    assert.equal((await webhook(api.channel, body, 'team-one-channel-secret')).status, 404);
    assert.equal((await api.del(api.w('/oa'))).status, 404);
  });
}

test('without APP_SECRET_KEY the OA cannot be set up', async () => {
  const off = await startApi(undefined, { secretKey: false });
  try {
    const res = await off.put(off.w('/oa'), { name: 'OA', channelSecret: 'channel-secret' });
    assert.deepEqual(await error(res), { status: 503, code: 'OA_KEY_MISSING' });
  } finally {
    await off.close();
  }
});
