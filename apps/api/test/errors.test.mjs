// Services throw typed errors from model/ (never Nest HTTP exceptions); one filter maps them to HTTP.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { FakeLineGateway } from '../dist/modules/line/gateway/fake-line.gateway.js';
import { GroupsUnavailable } from '../dist/modules/line/model/line.errors.js';
import { ListLineGroupsService } from '../dist/modules/line/service/list-line-groups.service.js';
import * as errors from '../dist/modules/schedule/model/schedule.errors.js';
import { CreateScheduleService } from '../dist/modules/schedule/service/create-schedule.service.js';
import { DeleteScheduleService } from '../dist/modules/schedule/service/delete-schedule.service.js';
import { PreviewMessageService } from '../dist/modules/schedule/service/preview-message.service.js';
import { ResendDeliveryService } from '../dist/modules/schedule/service/resend-delivery.service.js';
import { SendScheduleNowService } from '../dist/modules/schedule/service/send-schedule-now.service.js';
import { TestSendService } from '../dist/modules/schedule/service/test-send.service.js';
import { UpdateScheduleService } from '../dist/modules/schedule/service/update-schedule.service.js';
import { group, input, run, setup } from './support.mjs';

const typed = (type) => (e) => e instanceof type && !(e instanceof HttpException);

function schedules() {
  const w = setup();
  return {
    ...w,
    create: new CreateScheduleService(w.schedules, w.events),
    update: new UpdateScheduleService(w.schedules, w.events),
    remove: new DeleteScheduleService(w.schedules, w.events),
    sendNow: new SendScheduleNowService(w.schedules, w.dispatch),
    test: new TestSendService(w.dispatch),
    preview: new PreviewMessageService(),
    resend: new ResendDeliveryService(w.journal, w.dispatch),
  };
}

test('a missing round is ScheduleNotFound for edit, delete and send now', async () => {
  const s = schedules();
  await assert.rejects(s.update.execute(9, input()), typed(errors.ScheduleNotFound));
  await assert.rejects(s.remove.execute(9), typed(errors.ScheduleNotFound));
  await assert.rejects(s.sendNow.execute(9), typed(errors.ScheduleNotFound));
});

test('an invalid round is InvalidSchedule', async () => {
  await assert.rejects(schedules().create.execute(input({ name: '' })), typed(errors.InvalidSchedule));
});

test('an invalid test send or preview is InvalidMessage', async () => {
  const s = schedules();
  await assert.rejects(s.test.execute({ groupId: 'x', message: 'hi' }), typed(errors.InvalidMessage));
  assert.throws(() => s.preview.execute({ groupId: group(1), message: ' ' }), typed(errors.InvalidMessage));
});

test('resend: missing is DeliveryNotFound, sent is DeliveryNotResendable', async () => {
  const s = schedules();
  await assert.rejects(s.resend.execute(9), typed(errors.DeliveryNotFound));
  await run(s.dispatch, [{ ...s.dispatch.claims(null, input().targets, at)[0] }]);
  const [sent] = await s.journal.recent(1);
  await assert.rejects(s.resend.execute(sent.id), typed(errors.DeliveryNotResendable));
});
const at = { runKey: 'k', date: '2026-12-08', time: '08:00', trigger: 'manual' };

test('groups while LINE is not connected is GroupsUnavailable', async () => {
  const groups = new ListLineGroupsService(new FakeLineGateway());
  await assert.rejects(groups.execute(), typed(GroupsUnavailable));
});
