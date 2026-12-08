import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SessionMonitor } from '../dist/modules/line/service/session-monitor.service.js';
import { BeforeSendError, group, recorder, run, setup } from './support.mjs';

// A stub LINE account at the edge: counts session checks; `valid` / `loggedIn` decide the answers.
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
  const w = setup();
  const r = recorder(w.events);
  await run(w.dispatch, [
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
  assert.deepEqual(r.seen, ['deliveries', 'deliveries']);
  r.stop();
});
