const { test } = require('node:test');
const assert = require('node:assert/strict');
const { SessionMonitor } = require('../dist/service/session.js');
const { Events } = require('../dist/service/events.js');
const { DispatchService } = require('../dist/service/dispatch.js');
const { InMemoryDeliveries } = require('../dist/repository/in-memory-store.js');
const { BeforeSendError } = require('../dist/port/line.js');
const { group } = require('./support.cjs');

function line({ loggedIn = true, valid = true } = {}) {
  const l = { loggedIn, valid, verifies: 0 };
  l.account = async () => ({ loggedIn: l.loggedIn, displayName: 'x', pictureUrl: null });
  l.verify = async () => {
    l.verifies++;
    if (!l.valid) throw new BeforeSendError('session');
  };
  l.send = async () => 'm1';
  return l;
}
function recorder() {
  const events = new Events();
  const seen = [];
  const sub = events.stream().subscribe((e) => {
    if (e.type !== 'ping') seen.push(e.type);
  });
  return { events, seen, stop: () => sub.unsubscribe() };
}

test('a valid session reads ok, an expired one reads expired, and each check tells the console', async () => {
  const l = line();
  const r = recorder();
  const m = new SessionMonitor(l, r.events);
  assert.equal(m.state().state, 'unchecked');
  assert.equal((await m.check()).state, 'ok');
  l.valid = false;
  const after = await m.check();
  assert.equal(after.state, 'expired');
  assert.ok(Date.parse(after.checkedAt) <= Date.now());
  assert.deepEqual(r.seen, ['account', 'account']);
  r.stop();
});

test('no saved session is "unchecked" and costs no LINE call', async () => {
  const l = line({ loggedIn: false });
  const r = recorder();
  assert.deepEqual(await new SessionMonitor(l, r.events).check(), { state: 'unchecked', checkedAt: null });
  assert.equal(l.verifies, 0);
  r.stop();
});

test('checks that overlap share one LINE call', async () => {
  const l = line();
  const r = recorder();
  const m = new SessionMonitor(l, r.events);
  await Promise.all([m.check(), m.check(), m.check()]);
  assert.equal(l.verifies, 1);
  r.stop();
});

test('sending tells the console when deliveries are claimed and when they finish', async () => {
  const r = recorder();
  const d = new DispatchService(line(), new InMemoryDeliveries(), r.events);
  d.pauseMs = 0;
  const run = await d.deliver([
    {
      runKey: 'k',
      scheduleId: 1,
      scheduleName: 'n',
      trigger: 'manual',
      groupId: group(1),
      groupName: 'g',
      body: 'b',
    },
  ]);
  await run.done;
  assert.deepEqual(r.seen, ['deliveries', 'deliveries']);
  r.stop();
});
