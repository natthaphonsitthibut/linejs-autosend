import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RunDueSchedulesService } from '../dist/modules/schedule/service/run-due-schedules.service.js';
import { input, setup } from './support.mjs';

async function world(over) {
  const w = setup();
  const s = await w.schedules.create(input(over));
  w.schedules.touch(s.id, '2026-12-01T00:00:00Z');
  return { ...w, scheduler: new RunDueSchedulesService(w.schedules, w.journal, w.dispatch), s };
}
const tick = async (scheduler, iso) => Promise.all(await scheduler.execute(new Date(iso)));

test('fires at the set Bangkok minute and only once across repeated polls', async () => {
  const { scheduler, line } = await world();
  await tick(scheduler, '2026-12-08T00:59:50Z');
  assert.equal(line.sent.length, 0);
  await tick(scheduler, '2026-12-08T01:00:00Z');
  await tick(scheduler, '2026-12-08T01:00:10Z');
  await tick(scheduler, '2026-12-08T01:10:00Z');
  assert.equal(line.sent.length, 3);
});

test('overlapping polls in the same minute still send once', async () => {
  const { scheduler, line } = await world();
  const runs = await Promise.all([
    scheduler.execute(new Date('2026-12-08T01:00:00Z')),
    scheduler.execute(new Date('2026-12-08T01:00:05Z')),
  ]);
  await Promise.all(runs.flat());
  assert.equal(line.sent.length, 3);
});

test('two rounds a day are independent and each fires once', async () => {
  const w = await world();
  const pm = await w.schedules.create(input({ name: 'รอบบ่าย', time: '14:00' }));
  w.schedules.touch(pm.id, '2026-12-01T00:00:00Z');
  await tick(w.scheduler, '2026-12-08T01:00:00Z');
  await tick(w.scheduler, '2026-12-08T07:00:00Z');
  await tick(w.scheduler, '2026-12-08T07:00:30Z');
  assert.equal(w.line.sent.length, 6);
  await tick(w.scheduler, '2026-12-09T01:00:00Z');
  assert.equal(w.line.sent.length, 9);
});

test('catches up after a short outage but not after the grace window', async () => {
  const a = await world();
  await tick(a.scheduler, '2026-12-08T01:09:00Z');
  assert.equal(a.line.sent.length, 3);
  const b = await world();
  await tick(b.scheduler, '2026-12-08T01:20:00Z');
  assert.equal(b.line.sent.length, 0);
});

test('disabled rounds and days not chosen do not fire', async () => {
  const off = await world({ enabled: false });
  await tick(off.scheduler, '2026-12-08T01:00:00Z');
  const sunday = await world();
  await tick(sunday.scheduler, '2026-12-13T01:00:00Z');
  assert.equal(off.line.sent.length + sunday.line.sent.length, 0);
});

test('a manual send of the round does not stop or double the scheduled one', async () => {
  const w = await world();
  const manual = await w.dispatch.deliver(
    w.dispatch.claims(w.s, w.s.targets, {
      runKey: 'm-1',
      date: '2026-12-08',
      time: '07:58',
      trigger: 'manual',
    }),
  );
  await manual.done;
  await tick(w.scheduler, '2026-12-08T01:00:00Z');
  await tick(w.scheduler, '2026-12-08T01:00:20Z');
  assert.equal(w.line.sent.length, 6);
});
