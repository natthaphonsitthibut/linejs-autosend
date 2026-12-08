import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InvalidSchedule } from '../dist/modules/schedule/model/schedule.errors.js';
import * as m from '../dist/modules/schedule/model/schedule.js';
import { group, input } from './support.mjs';

const saved = (over = {}) => ({ id: 1, updatedAt: '2026-12-01T00:00:00Z', ...input(), ...over });

test('a valid round is accepted and normalised', () => {
  const r = m.readSchedule({ ...input(), name: '  รอบเช้า  ', days: [5, 1, 1] });
  assert.equal(r.name, 'รอบเช้า');
  assert.deepEqual(r.days, [1, 5]);
});

test('invalid rounds are rejected with a reason', () => {
  const bad = [
    { name: '' },
    { name: 'x'.repeat(81) },
    { time: '8:00' },
    { time: '24:00' },
    { time: '07:60' },
    { days: [] },
    { days: [7] },
    { days: [1.5] },
    { enabled: 'yes' },
    { targets: [] },
    { targets: [{ groupId: 'u' + '0'.repeat(32), groupName: 'x', message: 'hi' }] },
    { targets: [{ groupId: group(1), groupName: 'x', message: '   ' }] },
    { targets: [{ groupId: group(1), groupName: 'x', message: 'x'.repeat(5001) }] },
    { targets: [1, 1].map((n) => ({ groupId: group(n), groupName: 'x', message: 'hi' })) },
    { targets: Array.from({ length: 51 }, (_, n) => ({ groupId: group(n), groupName: 'x', message: 'hi' })) },
  ];
  for (const over of bad)
    assert.throws(() => m.readSchedule(input(over)), InvalidSchedule, JSON.stringify(over).slice(0, 60));
  assert.doesNotThrow(() => m.readSchedule(input({ time: '23:59', days: [0, 6] })));
});

test('placeholders are filled; others stay as typed', () => {
  const text = m.render('{เลขที่}|{กลุ่ม}|{รอบ}|{เวลา}|{วัน}|{วันที่}|{อื่น}', {
    date: '2026-12-08',
    time: '08:00',
    schedule: 'เช้า',
    group: 'เขต 1',
    ticket: 'TK-1',
  });
  assert.equal(text, 'TK-1|เขต 1|เช้า|08:00|วันอังคาร|8 ธันวาคม 2569|{อื่น}');
});

test('ticket numbers differ per round, time and group', () => {
  assert.equal(m.ticket(3, '2026-12-08', '08:00', 0), 'TK-20261208-0800-3-01');
  assert.equal(m.ticket(null, '2026-12-08', '14:05', 11), 'TK-20261208-1405-M-12');
});

test('Bangkok calendar: midnight and weekday', () => {
  assert.deepEqual(m.bangkokParts(new Date('2026-12-08T16:59:00Z')), { date: '2026-12-08', time: '23:59' });
  assert.deepEqual(m.bangkokParts(new Date('2026-12-08T17:00:00Z')), { date: '2026-12-09', time: '00:00' });
  assert.equal(m.weekday('2026-12-08'), 2); // Tuesday
  assert.equal(m.weekday('2026-12-13'), 0); // Sunday
});

test('due window: from the set minute to 15 minutes after, on chosen days only', () => {
  const s = saved();
  const at = (iso) => m.dueOccurrence(s, new Date(iso));
  assert.equal(at('2026-12-08T00:59:59Z'), null); // 07:59:59
  assert.deepEqual(at('2026-12-08T01:00:00Z'), {
    date: '2026-12-08',
    time: '08:00',
    runKey: 's1@2026-12-08T08:00',
  });
  assert.ok(at('2026-12-08T01:14:59Z')); // 08:14:59
  assert.equal(at('2026-12-08T01:15:00Z'), null); // 08:15
  assert.equal(at('2026-12-13T01:00:00Z'), null); // Sunday not chosen
  assert.equal(m.dueOccurrence({ ...s, enabled: false }, new Date('2026-12-08T01:00:00Z')), null);
});

test('a round saved after its time today waits for the next occurrence', () => {
  const s = saved({ updatedAt: '2026-12-08T01:05:00Z' });
  assert.equal(m.dueOccurrence(s, new Date('2026-12-08T01:06:00Z')), null);
  assert.ok(m.dueOccurrence(s, new Date('2026-12-09T01:00:00Z')));
});

test('a round just before midnight is still due just after midnight', () => {
  const s = saved({ time: '23:55', days: [0, 1, 2, 3, 4, 5, 6] });
  assert.equal(m.dueOccurrence(s, new Date('2026-12-08T17:05:00Z')).date, '2026-12-08'); // 00:05 on the 9th
});

test('next run skips days not chosen', () => {
  const s = saved({ days: [1] }); // Mondays
  assert.equal(m.nextRun(s, new Date('2026-12-08T01:00:00Z')).toISOString(), '2026-12-14T01:00:00.000Z');
  assert.equal(m.nextRun({ ...s, enabled: false }, new Date()), null);
});
