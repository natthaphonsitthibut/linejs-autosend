import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SendUnconfirmed, SessionError } from '../dist/modules/line/model/line.errors.js';
import { BeforeSendError, group, input, run, setup } from './support.mjs';

const at = { runKey: 's1@2026-12-08T08:00', date: '2026-12-08', time: '08:00', trigger: 'schedule' };
const statuses = async (j) => Object.fromEntries((await j.recent(1, 100)).map((d) => [d.groupId, d.status]));

test('a round sends each group its own message once, with its own ticket', async () => {
  const { line, schedules, journal, dispatch } = setup();
  const s = await schedules.create(1, input());
  await run(dispatch, dispatch.claims(s, s.targets, at));
  assert.deepEqual(
    line.sent.map((x) => x.groupId),
    [group(1), group(2), group(3)],
  );
  assert.equal(line.sent[1].text, `เคส TK-20261208-0800-${s.id}-02 ถึง เขต 2 รอบ รอบเช้า 08:00`);
  assert.deepEqual(Object.values(await statuses(journal)), ['sent', 'sent', 'sent']);
  assert.equal((await journal.recent(1, 1))[0].receipt, 'fake-3');
});

test('the same occurrence started twice at once sends once', async () => {
  const { line, schedules, dispatch } = setup();
  const s = await schedules.create(1, input());
  const [a, b] = await Promise.all([
    dispatch.deliver(dispatch.claims(s, s.targets, at)),
    dispatch.deliver(dispatch.claims(s, s.targets, at)),
  ]);
  await Promise.all([a.done, b.done]);
  assert.equal(a.claimed + b.claimed, 3);
  assert.equal(line.sent.length, 3);
});

test('expired session: nothing is sent, all failed, and a later attempt sends', async () => {
  const { line, schedules, journal, dispatch } = setup();
  const s = await schedules.create(1, input());
  line.verifyError = new BeforeSendError();
  await run(dispatch, dispatch.claims(s, s.targets, at));
  assert.equal(line.sent.length, 0);
  assert.deepEqual(Object.values(await statuses(journal)), ['failed', 'failed', 'failed']);
  line.verifyError = null;
  await run(dispatch, dispatch.claims(s, s.targets, at));
  assert.equal(line.sent.length, 3);
  assert.deepEqual(Object.values(await statuses(journal)), ['sent', 'sent', 'sent']);
});

test('a send that may have reached LINE is unknown and never resent automatically', async () => {
  const { line, schedules, journal, dispatch } = setup();
  const s = await schedules.create(1, input());
  line.sendError = (id) => (id === group(2) ? new Error('timeout') : null);
  await run(dispatch, dispatch.claims(s, s.targets, at));
  assert.equal((await statuses(journal))[group(2)], 'unknown');
  line.sendError = () => null;
  await run(dispatch, dispatch.claims(s, s.targets, at));
  assert.equal(line.sent.filter((x) => x.groupId === group(2)).length, 1);
});

test('an unconfirmed send keeps why in its note, so the owner can tell a bad receipt from a failed command', async () => {
  const { line, schedules, journal, dispatch } = setup();
  const s = await schedules.create(1, input());
  const why = {
    [group(1)]: new SendUnconfirmed('receipt', 'to: another chat'),
    [group(2)]: new SendUnconfirmed('timeout', null),
    [group(3)]: new Error('anything else'),
  };
  line.sendError = (id) => why[id];
  await run(dispatch, dispatch.claims(s, s.targets, at));
  const notes = Object.fromEntries(
    (await journal.recent(1, 100)).map((d) => [d.groupId, [d.status, d.note]]),
  );
  assert.deepEqual(notes, {
    [group(1)]: [
      'unknown',
      'ไม่ได้รับการยืนยันจาก LINE (ผลที่ได้ไม่ตรงรูปแบบ: to: another chat) โปรดตรวจสอบในกลุ่มก่อนส่งอีกครั้ง',
    ],
    [group(2)]: ['unknown', 'ไม่ได้รับการยืนยันจาก LINE (หมดเวลารอ) โปรดตรวจสอบในกลุ่มก่อนส่งอีกครั้ง'],
    [group(3)]: ['unknown', 'ไม่ได้รับการยืนยันจาก LINE โปรดตรวจสอบในกลุ่มก่อนส่งอีกครั้ง'],
  });
});

test('only the group that failed before sending is retried', async () => {
  const { line, schedules, journal, dispatch } = setup();
  const s = await schedules.create(1, input());
  line.sendError = (id) => (id === group(3) ? new BeforeSendError() : null);
  await run(dispatch, dispatch.claims(s, s.targets, at));
  line.sendError = () => null;
  const again = await run(dispatch, dispatch.claims(s, s.targets, at));
  assert.equal(again.claimed, 1);
  assert.deepEqual(
    line.sent.map((x) => x.groupId),
    [group(1), group(2), group(3)],
  );
  assert.equal((await statuses(journal))[group(3)], 'sent');
});

test('an interrupted send becomes unknown on restart and blocks the occurrence', async () => {
  const { schedules, journal, dispatch } = setup();
  const s = await schedules.create(1, input());
  await journal.claim(dispatch.claims(s, s.targets, at)[0]); // crash right after the claim
  assert.equal(await journal.settleInterrupted(), 1);
  assert.equal((await journal.recent(1, 1))[0].status, 'unknown');
  assert.equal(await journal.started(at.runKey), true);
});

test('a round that cannot go out says why: dropped session, or LINE unreachable for now (nothing sent either way)', async () => {
  const notes = [];
  for (const kind of ['logged-out', 'revoked', 'network']) {
    const { line, schedules, journal, dispatch } = setup();
    const s = await schedules.create(1, input({ targets: input().targets.slice(0, 1) }));
    line.verifyError = new SessionError(kind, null);
    await run(dispatch, dispatch.claims(s, s.targets, at));
    const [d] = await journal.recent(1, 1);
    assert.equal(d.status, 'failed');
    assert.equal(line.sent.length, 0);
    notes.push(d.note);
  }
  assert.deepEqual(notes, [
    'ยังไม่ได้เชื่อมต่อบัญชี LINE หรือการเชื่อมต่อหลุด',
    'ยังไม่ได้เชื่อมต่อบัญชี LINE หรือการเชื่อมต่อหลุด',
    'ติดต่อ LINE ไม่ได้ชั่วคราว ระบบยังไม่ได้ส่งข้อความ',
  ]);
});
