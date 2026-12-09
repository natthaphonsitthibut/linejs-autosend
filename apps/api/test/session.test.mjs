// SessionMonitor: what the console says about the LINE session, and the log of connections and drops
// (story docs/stories/session-log.md, rules R1–R8). LINE faked at the edge, the log in memory, the clock manual.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { FakeLineGateway } from '../dist/modules/line/gateway/fake-line.gateway.js';
import { SessionError } from '../dist/modules/line/model/line.errors.js';
import { InMemorySessionLog } from '../dist/modules/line/repository/in-memory-session-log.repository.js';
import { SessionMonitor } from '../dist/modules/line/service/session-monitor.service.js';
import { ManualClock } from '../dist/shared/clock/manual-clock.js';
import { group, recorder, run, setup } from './support.mjs';

// Every change-feed subscription is closed after each test, even one that failed half-way.
const open = [];
afterEach(() => open.splice(0).forEach((stop) => stop()));
const watch = (events) => {
  const r = recorder(events);
  open.push(r.stop);
  return r;
};
const at = (hhmm, day = '08') => `2026-12-${day}T${hhmm}:00+07:00`;
function world({ connected = true } = {}) {
  const line = new FakeLineGateway({ sendDelayMs: 0 });
  if (connected) line.connect();
  const log = new InMemorySessionLog();
  const clock = new ManualClock(new Date(at('09:00')));
  const r = watch();
  const monitor = new SessionMonitor(line, log, clock, r.events);
  return { line, log, clock, monitor, seen: r.seen, stop: r.stop };
}
const kinds = async (log) => (await log.recent(1, 50)).map((e) => e.kind);

test('#1 first successful check records "connected" and reads ok since then', async () => {
  const w = world();
  assert.deepEqual(w.monitor.state(), { state: 'unchecked', checkedAt: null, since: null, reason: null });
  const s = await w.monitor.check();
  assert.deepEqual(s, {
    state: 'ok',
    checkedAt: new Date(at('09:00')).toISOString(),
    since: new Date(at('09:00')).toISOString(),
    reason: null,
  });
  assert.deepEqual(await kinds(w.log), ['connected']);
  assert.deepEqual(w.seen, ['account']);
  w.stop();
});

test('#2 logged out from the LINE app: one "lost" row with the reason; the duration counts from connecting', async () => {
  const w = world();
  await w.monitor.check();
  w.clock.set(new Date(at('12:10')));
  w.line.verifyError = new SessionError('logged-out', 'NOT_AUTHORIZED_DEVICE');
  const s = await w.monitor.check();
  assert.deepEqual(s, {
    state: 'expired',
    checkedAt: new Date(at('12:10')).toISOString(),
    since: new Date(at('12:10')).toISOString(),
    reason: 'ถูกออกจากระบบจากแอป LINE',
  });
  w.clock.set(new Date(at('12:20')));
  await w.monitor.check(); // still lost: not recorded again
  const [lost, connected] = await w.monitor.history(20);
  assert.deepEqual(
    [lost.kind, lost.reasonKind, lost.reason, lost.detail, lost.durationMs, lost.duration],
    ['lost', 'logged-out', 'ถูกออกจากระบบจากแอป LINE', 'NOT_AUTHORIZED_DEVICE', 190 * 60_000, '3 ชม. 10 นาที'],
  );
  assert.deepEqual([connected.kind, connected.duration], ['connected', null]);
  w.stop();
});

test('#3 LINE refusing the token is a drop with its own reason; an unclear failure too', async () => {
  for (const [kind, reason] of [
    ['revoked', 'LINE ไม่ยอมรับการเชื่อมต่อ (ถูกเพิกถอนหรือหมดอายุ)'],
    ['unknown', 'ตรวจสอบการเชื่อมต่อไม่สำเร็จ (ไม่ทราบสาเหตุ)'],
  ]) {
    const w = world();
    await w.monitor.check();
    w.line.verifyError = new SessionError(kind, null);
    assert.equal((await w.monitor.check()).reason, reason);
    assert.deepEqual(await kinds(w.log), ['lost', 'connected']);
    w.stop();
  }
});

test('#4 the network failing three times, then working, is never a drop', async () => {
  const w = world();
  await w.monitor.check();
  w.line.verifyError = new SessionError('network', 'ETIMEDOUT');
  for (const hhmm of ['09:10', '09:20', '09:30']) {
    w.clock.set(new Date(at(hhmm)));
    const s = await w.monitor.check();
    assert.deepEqual(
      [s.state, s.reason, s.since],
      ['unreachable', null, new Date(at('09:00')).toISOString()],
    );
  }
  w.line.verifyError = null;
  assert.equal((await w.monitor.check()).state, 'ok');
  assert.deepEqual(await kinds(w.log), ['connected']);
  w.stop();
});

test('#5 after a restart a session that is still good is not recorded again', async () => {
  const w = world();
  await w.monitor.check();
  const r = watch();
  const restarted = new SessionMonitor(w.line, w.log, w.clock, r.events);
  w.clock.set(new Date(at('10:00')));
  const s = await restarted.check();
  r.stop();
  assert.deepEqual([s.state, s.since], ['ok', new Date(at('09:00')).toISOString()]);
  assert.deepEqual(await kinds(w.log), ['connected']);
  w.stop();
});

test('#6 the owner disconnecting is "disconnected" (not a drop), with how long it was connected', async () => {
  const w = world();
  await w.monitor.check();
  w.clock.set(new Date(at('18:00')));
  await w.monitor.disconnected();
  await w.monitor.disconnected(); // a second click records nothing more
  const [ended] = await w.monitor.history(20);
  assert.deepEqual([ended.kind, ended.reason, ended.duration], ['disconnected', null, '9 ชม. 0 นาที']);
  assert.deepEqual(await kinds(w.log), ['disconnected', 'connected']);
  w.stop();
});

test('#7 reconnecting after a drop records "connected" again and clears the reason', async () => {
  const w = world();
  await w.monitor.check();
  w.line.verifyError = new SessionError('logged-out', null);
  w.clock.set(new Date(at('12:10')));
  await w.monitor.check();
  w.line.verifyError = null;
  w.clock.set(new Date(at('12:30')));
  const s = await w.monitor.check();
  assert.deepEqual([s.state, s.reason, s.since], ['ok', null, new Date(at('12:30')).toISOString()]);
  assert.deepEqual(await kinds(w.log), ['connected', 'lost', 'connected']);
  w.stop();
});

test('#8 a drop seen right before sending is recorded, and the send is told why', async () => {
  const w = world();
  await w.monitor.check();
  w.line.verifyError = new SessionError('logged-out', null);
  await assert.rejects(w.monitor.verify(), (e) => e instanceof SessionError && e.kind === 'logged-out');
  assert.deepEqual(await kinds(w.log), ['lost', 'connected']);
  assert.equal(w.monitor.state().state, 'expired');
  w.line.verifyError = null;
  await w.monitor.verify();
  assert.deepEqual(await kinds(w.log), ['connected', 'lost', 'connected']);
  w.stop();
});

test('R8: no history yet and the saved session already fails: a drop without a duration', async () => {
  const w = world();
  w.line.verifyError = new SessionError('revoked', null);
  await w.monitor.check();
  const [lost] = await w.monitor.history(20);
  assert.deepEqual([lost.kind, lost.duration, lost.durationMs], ['lost', null, null]);
  w.stop();
});

test('no saved session is "unchecked", costs no LINE call and records nothing', async () => {
  const w = world({ connected: false });
  assert.deepEqual(await w.monitor.check(), {
    state: 'unchecked',
    checkedAt: null,
    since: null,
    reason: null,
  });
  assert.equal(w.line.verifyCalls, 0);
  assert.deepEqual(await kinds(w.log), []);
  w.stop();
});

test('checks that overlap share one LINE call', async () => {
  const w = world();
  await Promise.all([w.monitor.check(), w.monitor.check(), w.monitor.check()]);
  assert.equal(w.line.verifyCalls, 1);
  assert.deepEqual(await kinds(w.log), ['connected']);
  w.stop();
});

test('history: newest first, at most the limit, durations even for the oldest row shown', async () => {
  const w = world();
  for (const [hhmm, error] of [
    ['09:00', null],
    ['10:00', new SessionError('logged-out', null)],
    ['10:30', null],
    ['11:45', new SessionError('revoked', null)],
  ]) {
    w.clock.set(new Date(at(hhmm)));
    w.line.verifyError = error;
    await w.monitor.check();
  }
  const rows = await w.monitor.history(3);
  assert.deepEqual(
    rows.map((e) => [e.kind, e.duration]),
    [
      ['lost', '1 ชม. 15 นาที'],
      ['connected', null],
      ['lost', '1 ชม. 0 นาที'],
    ],
  );
  w.stop();
});

test('sending tells the console when deliveries are claimed, the session it checked, and when they finish', async () => {
  const w = setup();
  const r = watch(w.events);
  await run(w.dispatch, [
    {
      workspaceId: 1,
      lineAccountId: null,
      runKey: 'k',
      scheduleId: 1,
      scheduleName: 'n',
      trigger: 'manual',
      groupId: group(1),
      groupName: 'g',
      body: 'b',
    },
  ]);
  assert.deepEqual(r.seen, ['deliveries', 'account', 'deliveries']);
  r.stop();
});
