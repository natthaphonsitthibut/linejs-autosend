// LINE OA over real HTTP with only the Messaging API faked: signed webhooks in, Flex card and confirmations out,
// acknowledgements kept once per person per case. In-memory every run; again on PostgreSQL with TEST_DATABASE_URL.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { acknowledgementsResponse } from '../dist/modules/oa/dto/oa.response.js';
import { group, startApi } from './support.mjs';

const secret = 'test-channel-secret';
const sign = (body, key = secret) => createHmac('sha256', key).update(body).digest('base64');
const hook = (events) => JSON.stringify({ destination: 'U0', events });
const inGroup = (n, userId = 'U1') => ({ type: 'group', groupId: group(n), userId });
const text = (t, source = inGroup(1), replyToken = 'r-text') => ({
  type: 'message',
  replyToken,
  source,
  timestamp: 1,
  mode: 'active',
  webhookEventId: 'e1',
  deliveryContext: { isRedelivery: false },
  message: { type: 'text', id: 'm1', text: t },
});
const postback = (data, source = inGroup(1), replyToken = 'r-ack') => ({
  type: 'postback',
  replyToken,
  source,
  timestamp: 1,
  mode: 'active',
  webhookEventId: 'e2',
  deliveryContext: { isRedelivery: false },
  postback: { data },
});

const url = process.env.TEST_DATABASE_URL;
let api;
describe('LINE OA on in-memory repositories', () => {
  beforeEach(async () => {
    api = await startApi(undefined, { oaSecret: secret });
  });
  afterEach(() => api.close());
  contract();
});
describe(
  'LINE OA on PostgreSQL',
  { skip: url ? false : 'set TEST_DATABASE_URL to run on PostgreSQL' },
  () => {
    before(async () => {
      api = await startApi(url, { oaSecret: secret });
    });
    after(() => api.close());
    beforeEach(() => api.reset());
    contract();
  },
);

function contract() {
  /** Posts a webhook the way LINE does: the raw body, signed. */
  const deliver = (body, signature = sign(body)) =>
    fetch(api.base + `/api/oa/${api.channel}/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-line-signature': signature },
      body,
    });
  const acks = async () =>
    acknowledgementsResponse.parse(await (await api.get(api.w('/oa/acknowledgements'))).json());

  test('a case notice in a group gets a Flex card with an acknowledge button', async () => {
    const res = await deliver(hook([text('แจ้งเคส 6901-0042')]));
    assert.equal(res.status, 200);
    assert.equal(api.oa.replies.length, 1);
    const [reply] = api.oa.replies;
    assert.equal(reply.replyToken, 'r-text');
    assert.equal(reply.messages.length, 1);
    const card = reply.messages[0];
    assert.equal(card.type, 'flex');
    assert.match(card.altText, /6901-0042/);
    assert.match(JSON.stringify(card.contents), /6901-0042/);
    const buttons = JSON.stringify(card.contents).match(/"data":"([^"]+)"/g);
    assert.deepEqual(buttons, ['"data":"ack:6901-0042"']);
  });

  test('a wrong or missing signature is refused and nothing happens', async () => {
    const body = hook([text('แจ้งเคส 1'), postback('ack:1')]);
    for (const signature of [sign(body, 'another-secret'), '', 'abc']) {
      const res = await deliver(body, signature);
      assert.equal(res.status, 401);
      assert.equal((await res.json()).error.code, 'OA_SIGNATURE_INVALID');
    }
    const unsigned = await fetch(api.base + `/api/oa/${api.channel}/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    });
    assert.equal(unsigned.status, 401);
    assert.equal(api.oa.replies.length, 0);
    assert.deepEqual(await acks(), []);
  });

  test('pressing acknowledge records it once and confirms; pressing again says it was already done', async () => {
    api.oa.names.set('U1', 'สมชาย');
    assert.equal((await deliver(hook([postback('ack:6901-0042')]))).status, 200);
    const [first] = await acks();
    assert.equal(first.ticket, '6901-0042');
    assert.equal(first.groupId, group(1));
    assert.equal(first.displayName, 'สมชาย');
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Bangkok',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(first.at));
    assert.deepEqual(api.oa.replies.at(-1), {
      replyToken: 'r-ack',
      messages: [{ type: 'text', text: `รับทราบเคส 6901-0042 โดย สมชาย เวลา ${time} น.` }],
    });
    await deliver(hook([postback('ack:6901-0042', inGroup(1), 'r-again')]));
    assert.equal((await acks()).length, 1);
    assert.deepEqual(api.oa.replies.at(-1), {
      replyToken: 'r-again',
      messages: [{ type: 'text', text: `สมชาย รับทราบเคส 6901-0042 ไปแล้วเมื่อ ${time} น.` }],
    });
  });

  test('each person acknowledges for themselves; the list is newest first', async () => {
    api.oa.names.set('U1', 'สมชาย');
    api.oa.names.set('U2', 'สมหญิง');
    await deliver(hook([postback('ack:A1', inGroup(1, 'U1'))]));
    await deliver(hook([postback('ack:A1', inGroup(1, 'U2'))]));
    assert.deepEqual(
      (await acks()).map((a) => a.displayName),
      ['สมหญิง', 'สมชาย'],
    );
  });

  test('a lost reply or an unknown name never loses the acknowledgement', async () => {
    api.oa.replyError = new Error('Invalid reply token');
    api.oa.nameError = new Error('profile not found');
    assert.equal((await deliver(hook([postback('ack:B2')]))).status, 200);
    assert.deepEqual(
      (await acks()).map((a) => [a.ticket, a.displayName]),
      [['B2', 'ผู้ใช้ LINE']],
    );
  });

  test('anything else is ignored: other text, one-to-one chats, follows, too long or empty case numbers', async () => {
    const one = { type: 'user', userId: 'U1' };
    const body = hook([
      text('สวัสดี'),
      text('แจ้งเคส 1', one),
      text('แจ้งเคส ' + 'x'.repeat(41)),
      text('แจ้งเคส '),
      postback('ack:', inGroup(1)),
      postback('ack:C3', one),
      postback('other:1'),
      { type: 'follow', replyToken: 'r', source: one, timestamp: 1 },
      { type: 'unknown-kind' },
    ]);
    assert.equal((await deliver(body)).status, 200);
    assert.equal(api.oa.replies.length, 0);
    assert.deepEqual(await acks(), []);
    // The longest case number is 40 characters.
    await deliver(hook([text('แจ้งเคส ' + 'x'.repeat(40))]));
    assert.equal(api.oa.replies.length, 1);
  });

  test('LINE’s verify call (no events) is answered; a signed body that is not a webhook is a bad request', async () => {
    assert.equal((await deliver(hook([]))).status, 200);
    const bad = await deliver('nope');
    assert.equal(bad.status, 400);
    assert.equal((await deliver('{"events":"x"}')).status, 400);
  });

  test('the webhook answers callers outside this machine; the list does not', async () => {
    const body = hook([]);
    const res = await fetch(api.base + `/api/oa/${api.channel}/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-line-signature': sign(body),
        origin: 'https://api.line.me',
      },
      body,
    });
    assert.equal(res.status, 200);
    assert.equal(
      (await api.get(api.w('/oa/acknowledgements'), { origin: 'https://evil.example' })).status,
      403,
    );
  });
}

test('a team without an OA has no webhook: an unknown channel is not found', async () => {
  const off = await startApi();
  try {
    const body = hook([]);
    const res = await fetch(off.base + '/api/oa/1/webhook', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-line-signature': sign(body) },
      body,
    });
    assert.equal(res.status, 404);
  } finally {
    await off.close();
  }
});

test('the Messaging API gateway: reply and member name over HTTPS, refusals by status only', async () => {
  const { OaMessagingGateway } = await import('../dist/modules/oa/gateway/oa-messaging.gateway.js');
  const calls = [];
  const answers = [];
  const fetchLine = async (u, init) => {
    calls.push({ url: u, ...init });
    return answers.shift();
  };
  const json = (status, body) => new Response(JSON.stringify(body), { status });
  const g = new OaMessagingGateway(fetchLine);
  answers.push(json(200, {}));
  await g.reply('tok', 'r1', [{ type: 'text', text: 'hi' }]);
  assert.equal(calls[0].url, 'https://api.line.me/v2/bot/message/reply');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].headers.authorization, 'Bearer tok');
  assert.deepEqual(JSON.parse(calls[0].body), { replyToken: 'r1', messages: [{ type: 'text', text: 'hi' }] });
  assert.ok(calls[0].signal instanceof AbortSignal);
  answers.push(json(400, { message: 'Invalid reply token r1' }));
  await assert.rejects(g.reply('tok', 'r1', []), (e) => e.status === 400 && !e.message.includes('r1'));
  answers.push(json(200, { displayName: 'สมชาย', pictureUrl: 'https://x', userId: 'U1' }));
  assert.equal(await g.memberName('tok', 'C1', 'U1'), 'สมชาย');
  assert.equal(calls.at(-1).url, 'https://api.line.me/v2/bot/group/C1/member/U1');
  answers.push(json(404, {}));
  await assert.rejects(g.memberName('tok', 'C1', 'U2'), (e) => e.status === 404);
});
