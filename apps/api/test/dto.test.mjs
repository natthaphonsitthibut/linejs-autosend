// Request DTOs: zod allow-lists at the HTTP boundary. Each rejected input gets one Thai reason and the right
// typed error; accepted input comes out normalised. Equivalence classes and boundaries per field.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deliveriesQueryPipe } from '../dist/modules/schedule/dto/delivery.request.js';
import { previewRequestPipe, testSendRequestPipe } from '../dist/modules/schedule/dto/message.request.js';
import { scheduleRequestPipe } from '../dist/modules/schedule/dto/schedule.request.js';
import { InvalidMessage, InvalidSchedule } from '../dist/modules/schedule/model/schedule.errors.js';
import { InvalidRequest } from '../dist/shared/errors/domain-error.js';
import { lineAccountNamePipe } from '../dist/modules/line/dto/line.request.js';
import { InvalidLineAccount } from '../dist/modules/line/model/line.errors.js';
import { oaSettingsPipe } from '../dist/modules/oa/dto/oa.request.js';
import { InvalidOaSettings } from '../dist/modules/oa/model/oa.errors.js';
import { workspaceNamePipe } from '../dist/modules/workspace/dto/workspace.request.js';
import { InvalidWorkspaceRequest } from '../dist/modules/workspace/model/workspace.errors.js';
import { group, input } from './support.mjs';

const rejects = (pipe, body, type, message) =>
  assert.throws(
    () => pipe.transform(body),
    (e) => e instanceof type && e.message === message,
    JSON.stringify(body).slice(0, 80),
  );
const target = (over = {}) => ({ groupId: group(1), groupName: 'เขต 1', message: 'hi', ...over });

test('a valid round is accepted and normalised', () => {
  const r = scheduleRequestPipe.transform({
    ...input(),
    name: '  รอบเช้า  ',
    days: [5, 1, 1],
    targets: [target({ groupName: '  เขต 1  ', message: 'a\r\nb' })],
  });
  assert.equal(r.name, 'รอบเช้า');
  assert.deepEqual(r.days, [1, 5]);
  assert.deepEqual(r.targets, [{ groupId: group(1), groupName: 'เขต 1', message: 'a\nb' }]);
  // Boundaries that pass.
  for (const over of [
    { name: 'x'.repeat(80), time: '00:00', days: [0, 1, 2, 3, 4, 5, 6] },
    { time: '23:59', days: [0, 6] },
    { targets: [target({ groupName: undefined, message: 'x'.repeat(5000) })] },
    { targets: Array.from({ length: 50 }, (_, n) => target({ groupId: group(n) })) },
  ])
    assert.doesNotThrow(() => scheduleRequestPipe.transform(input(over)), JSON.stringify(over).slice(0, 60));
});

test('each invalid round field is InvalidSchedule with its Thai reason', () => {
  const name = 'กรุณาระบุชื่อรอบการส่ง ความยาวไม่เกิน 80 ตัวอักษร';
  const time = 'กรุณาระบุเวลาส่งให้ถูกต้อง';
  const days = 'กรุณาเลือกวันที่ส่งอย่างน้อย 1 วัน';
  const targets = 'กรุณาเลือกกลุ่มปลายทาง 1–50 กลุ่ม';
  const message = 'กรุณาระบุข้อความสำหรับกลุ่ม เขต 1 ความยาวไม่เกิน 5,000 ตัวอักษร';
  const cases = [
    [{ name: '' }, name],
    [{ name: '   ' }, name],
    [{ name: 'x'.repeat(81) }, name],
    [{ name: 5 }, name],
    [{ time: '8:00' }, time],
    [{ time: '24:00' }, time],
    [{ time: '07:60' }, time],
    [{ time: undefined }, time],
    [{ days: [] }, days],
    [{ days: [7] }, days],
    [{ days: [-1] }, days],
    [{ days: [1.5] }, days],
    [{ days: 'mon' }, days],
    [{ enabled: 'yes' }, 'กรุณาระบุสถานะการใช้งาน'],
    [{ targets: [] }, targets],
    [{ targets: Array.from({ length: 51 }, (_, n) => target({ groupId: group(n) })) }, targets],
    [{ targets: [target({ groupId: 'u' + '0'.repeat(32) })] }, 'รหัสกลุ่ม LINE ไม่ถูกต้อง'],
    [{ targets: [target({ message: '   ' })] }, message],
    [{ targets: [target({ message: 'x'.repeat(5001) })] }, message],
    [{ targets: [target({ message: 7 })] }, message],
    [
      { targets: [target({ groupName: '', message: '' })] },
      `กรุณาระบุข้อความสำหรับกลุ่ม ${group(1)} ความยาวไม่เกิน 5,000 ตัวอักษร`,
    ],
    [{ targets: [target(), target()] }, 'ไม่สามารถเลือกกลุ่มเดียวกันซ้ำในรอบการส่งเดียวกัน'],
    [{ id: 3 }, 'ข้อมูลรอบการส่งไม่ถูกต้อง'],
    [{ targets: [{ ...target(), extra: 1 }] }, 'ข้อมูลรอบการส่งไม่ถูกต้อง'],
  ];
  for (const [over, reason] of cases) rejects(scheduleRequestPipe, input(over), InvalidSchedule, reason);
  rejects(scheduleRequestPipe, null, InvalidSchedule, 'ข้อมูลรอบการส่งไม่ถูกต้อง');
  // The first broken field (in form order) decides the reason.
  rejects(scheduleRequestPipe, input({ name: '', time: 'x' }), InvalidSchedule, name);
});

test('test send and preview: one group and a message; the round name and time are optional', () => {
  assert.deepEqual(testSendRequestPipe.transform({ ...target(), scheduleName: '  รอบเช้า ' }), {
    ...target(),
    scheduleName: 'รอบเช้า',
    lineAccountId: null,
  });
  assert.deepEqual(testSendRequestPipe.transform({ groupId: group(1), message: 'hi', scheduleName: '  ' }), {
    groupId: group(1),
    groupName: '',
    message: 'hi',
    scheduleName: null,
    lineAccountId: null,
  });
  assert.deepEqual(previewRequestPipe.transform({ ...target(), time: '08:30' }), {
    ...target(),
    scheduleName: null,
    time: '08:30',
  });
  assert.equal(previewRequestPipe.transform(target()).time, null);
  const pick = 'กรุณาเลือกกลุ่มปลายทาง';
  const message = 'กรุณาระบุข้อความ ความยาวไม่เกิน 5,000 ตัวอักษร';
  for (const pipe of [testSendRequestPipe, previewRequestPipe]) {
    rejects(pipe, { message: 'hi' }, InvalidMessage, pick);
    rejects(pipe, target({ groupId: 'x' }), InvalidMessage, pick);
    rejects(pipe, target({ message: ' ' }), InvalidMessage, message);
    rejects(pipe, target({ message: 'x'.repeat(5001) }), InvalidMessage, message);
    rejects(pipe, { ...target(), extra: 1 }, InvalidMessage, 'ข้อมูลข้อความไม่ถูกต้อง');
    assert.doesNotThrow(() => pipe.transform(target({ message: 'x'.repeat(5000) })));
  }
  rejects(previewRequestPipe, { ...target(), time: '8:30' }, InvalidMessage, 'กรุณาระบุเวลาส่งให้ถูกต้อง');
});

test('history limit: 1–500, default 200', () => {
  assert.deepEqual(deliveriesQueryPipe.transform({}), { limit: 200 });
  assert.deepEqual(deliveriesQueryPipe.transform({ limit: '1' }), { limit: 1 });
  assert.deepEqual(deliveriesQueryPipe.transform({ limit: '500' }), { limit: 500 });
  for (const limit of ['0', '501', 'abc', '2.5'])
    rejects(deliveriesQueryPipe, { limit }, InvalidRequest, 'คำขอไม่ถูกต้อง');
});

test('a one-time round: a real date, no weekdays; old clients without a kind still get a weekly round', () => {
  const once = scheduleRequestPipe.transform(input({ kind: 'once', date: '2026-12-18', days: [1, 2] }));
  assert.deepEqual([once.kind, once.date, once.days], ['once', '2026-12-18', []]);
  const old = input();
  delete old.kind;
  delete old.date;
  const weekly = scheduleRequestPipe.transform(old);
  assert.deepEqual([weekly.kind, weekly.date, weekly.days], ['weekly', null, [1, 2, 3, 4, 5]]);
  assert.equal(scheduleRequestPipe.transform(input({ kind: 'weekly', date: null })).date, null);
  const date = 'กรุณาเลือกวันที่ส่ง';
  for (const value of [
    undefined,
    null,
    '',
    '2026-02-30',
    '2026-13-01',
    '18/12/2569',
    '2026-12-18T09:00',
    20261218,
  ])
    rejects(scheduleRequestPipe, input({ kind: 'once', date: value }), InvalidSchedule, date);
  rejects(scheduleRequestPipe, input({ kind: 'daily' }), InvalidSchedule, 'ข้อมูลรอบการส่งไม่ถูกต้อง');
  rejects(
    scheduleRequestPipe,
    input({ kind: 'weekly', days: [] }),
    InvalidSchedule,
    'กรุณาเลือกวันที่ส่งอย่างน้อย 1 วัน',
  );
  // A weekly round never carries a date.
  rejects(
    scheduleRequestPipe,
    input({ kind: 'weekly', date: '2026-12-18' }),
    InvalidSchedule,
    'ข้อมูลรอบการส่งไม่ถูกต้อง',
  );
});

// Names people see (team, LINE account, OA, round): one rule. NFC, any run of white space → one space, trimmed;
// then 1–max code points (as PostgreSQL's length() counts) and no invisible or direction-changing characters.
const names = [
  {
    label: 'team',
    pipe: workspaceNamePipe,
    body: (name) => ({ name }),
    max: 50,
    type: InvalidWorkspaceRequest,
    reason: 'กรุณาระบุชื่อทีม ความยาวไม่เกิน 50 ตัวอักษร',
  },
  {
    label: 'LINE account',
    pipe: lineAccountNamePipe,
    body: (name) => ({ name }),
    max: 50,
    type: InvalidLineAccount,
    reason: 'กรุณาระบุชื่อบัญชี ความยาวไม่เกิน 50 ตัวอักษร',
  },
  {
    label: 'OA',
    pipe: oaSettingsPipe,
    body: (name) => ({ name }),
    max: 50,
    type: InvalidOaSettings,
    reason: 'กรุณาระบุชื่อ OA ความยาวไม่เกิน 50 ตัวอักษร',
  },
  {
    label: 'round',
    pipe: scheduleRequestPipe,
    body: (name) => input({ name }),
    max: 80,
    type: InvalidSchedule,
    reason: 'กรุณาระบุชื่อรอบการส่ง ความยาวไม่เกิน 80 ตัวอักษร',
  },
];
const badCharacter = 'ชื่อมีอักขระที่ใช้ไม่ได้ (อักขระควบคุม อักขระที่มองไม่เห็น หรือวรรณยุกต์ซ้อนเกิน 3 ตัว)';
for (const n of names)
  test(`a ${n.label} name is normalised, 1–${n.max} characters, with no hidden characters`, () => {
    const ok = (raw, expected) =>
      assert.equal(n.pipe.transform(n.body(raw)).name, expected, JSON.stringify(raw));
    ok('  ฝ่าย \t  บริการ  ', 'ฝ่าย บริการ');
    ok('ฝ่าย\nบริการ', 'ฝ่าย บริการ');
    ok('Café', 'Café'); // NFD → NFC
    ok('ก'.repeat(n.max), 'ก'.repeat(n.max));
    ok('😀'.repeat(n.max), '😀'.repeat(n.max)); // code points, like PostgreSQL
    ok('ปุ่มกี่น้ำ', 'ปุ่มกี่น้ำ');
    ok('ก' + 'ิ่์', 'ก' + 'ิ่์'); // 3 marks on one letter: still allowed
    for (const raw of ['', '   ', ' ', 'ก'.repeat(n.max + 1), '😀'.repeat(n.max + 1)])
      rejects(n.pipe, n.body(raw), n.type, n.reason);
    for (const raw of ['​', 'a​b', 'a\u0000b', 'a\u0007b', 'a‮b', 'a﻿b', 'ก' + '่'.repeat(4)])
      rejects(n.pipe, n.body(raw), n.type, badCharacter);
  });
