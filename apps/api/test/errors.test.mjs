// Services throw typed errors from model/ (never Nest HTTP exceptions); one filter maps them to HTTP.
// Input errors are rejected earlier by the request DTOs (dto.test.mjs).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { FakeLineGateway } from '../dist/modules/line/gateway/fake-line.gateway.js';
import { GroupsUnavailable } from '../dist/modules/line/model/line.errors.js';
import { ListLineGroupsService } from '../dist/modules/line/service/list-line-groups.service.js';
import * as errors from '../dist/modules/schedule/model/schedule.errors.js';
import { DeleteScheduleService } from '../dist/modules/schedule/service/delete-schedule.service.js';
import { ResendDeliveryService } from '../dist/modules/schedule/service/resend-delivery.service.js';
import { SendScheduleNowService } from '../dist/modules/schedule/service/send-schedule-now.service.js';
import { UpdateScheduleService } from '../dist/modules/schedule/service/update-schedule.service.js';
import { input, run, setup } from './support.mjs';

const typed = (type) => (e) => e instanceof type && !(e instanceof HttpException);

function schedules() {
  const w = setup();
  return {
    ...w,
    update: new UpdateScheduleService(w.schedules, w.events),
    remove: new DeleteScheduleService(w.schedules, w.events),
    sendNow: new SendScheduleNowService(w.schedules, w.dispatch),
    resend: new ResendDeliveryService(w.journal, w.dispatch),
  };
}

test('a missing round is ScheduleNotFound for edit, delete and send now', async () => {
  const s = schedules();
  await assert.rejects(s.update.execute(1, 9, input()), typed(errors.ScheduleNotFound));
  await assert.rejects(s.remove.execute(1, 9), typed(errors.ScheduleNotFound));
  await assert.rejects(s.sendNow.execute(1, 9), typed(errors.ScheduleNotFound));
});

test('resend: missing is DeliveryNotFound, sent is DeliveryNotResendable', async () => {
  const s = schedules();
  await assert.rejects(s.resend.execute(1, 9), typed(errors.DeliveryNotFound));
  await run(s.dispatch, [
    { ...s.dispatch.claims({ id: null, workspaceId: 1, name: 'การส่งทดสอบ' }, input().targets, at)[0] },
  ]);
  const [sent] = await s.journal.recent(1, 1);
  await assert.rejects(s.resend.execute(1, sent.id), typed(errors.DeliveryNotResendable));
});
const at = { runKey: 'k', date: '2026-12-08', time: '08:00', trigger: 'manual' };

test('groups while LINE is not connected is GroupsUnavailable', async () => {
  const groups = new ListLineGroupsService(new FakeLineGateway());
  await assert.rejects(groups.execute(), typed(GroupsUnavailable));
});
