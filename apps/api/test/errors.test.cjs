// Services throw typed errors from model/ (never Nest HTTP exceptions); one filter maps them to HTTP.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { HttpException } = require('@nestjs/common');
const { ScheduleService } = require('../dist/service/schedules.js');
const { AccountService } = require('../dist/service/account.js');
const { SessionMonitor } = require('../dist/service/session.js');
const { Events } = require('../dist/service/events.js');
const { FakeLineGateway } = require('../dist/gateway/fake-line.js');
const errors = require('../dist/model/schedule.errors.js');
const { GroupsUnavailable } = require('../dist/model/line.errors.js');
const { setup, input, group, run } = require('./support.cjs');

const typed = (type) => (e) => e instanceof type && !(e instanceof HttpException);

function schedules() {
  const w = setup();
  return { ...w, service: new ScheduleService(w.schedules, w.journal, w.dispatch, new Events()) };
}

test('a missing round is ScheduleNotFound for edit, delete and send now', async () => {
  const { service } = schedules();
  await assert.rejects(service.update(9, input()), typed(errors.ScheduleNotFound));
  await assert.rejects(service.remove(9), typed(errors.ScheduleNotFound));
  await assert.rejects(service.sendNow(9), typed(errors.ScheduleNotFound));
});

test('an invalid round is InvalidSchedule', async () => {
  await assert.rejects(schedules().service.create(input({ name: '' })), typed(errors.InvalidSchedule));
});

test('an invalid test send or preview is InvalidMessage', async () => {
  const { service } = schedules();
  await assert.rejects(service.test({ groupId: 'x', message: 'hi' }), typed(errors.InvalidMessage));
  assert.throws(() => service.preview({ groupId: group(1), message: ' ' }), typed(errors.InvalidMessage));
});

test('resend: missing is DeliveryNotFound, sent is DeliveryNotResendable', async () => {
  const { service, dispatch, journal } = schedules();
  await assert.rejects(service.resend(9), typed(errors.DeliveryNotFound));
  await run(dispatch, [{ ...dispatch.claims(null, input().targets, at)[0] }]);
  const [sent] = await journal.recent(1);
  await assert.rejects(service.resend(sent.id), typed(errors.DeliveryNotResendable));
});
const at = { runKey: 'k', date: '2026-12-08', time: '08:00', trigger: 'manual' };

test('groups while LINE is not connected is GroupsUnavailable', async () => {
  const line = new FakeLineGateway({ stepMs: 1 });
  const events = new Events();
  const account = new AccountService(line, new SessionMonitor(line, events), events);
  await assert.rejects(account.groups(), typed(GroupsUnavailable));
});
