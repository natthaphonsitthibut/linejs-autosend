// Runs the TypeORM repositories against a real PostgreSQL. Needs TEST_DATABASE_URL (a throwaway database:
// its tables are dropped). Without it these tests are skipped, never faked.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { DataSource } from 'typeorm';
import { TypeOrmDeliveryJournal } from '../dist/modules/schedule/repository/typeorm-delivery-journal.repository.js';
import { TypeOrmScheduleRepository } from '../dist/modules/schedule/repository/typeorm-schedule.repository.js';
import { databaseOptions } from '../dist/shared/database/options.js';
import { BeforeSendError, group, input, run, setup } from './support.mjs';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: url ? false : 'set TEST_DATABASE_URL to run PostgreSQL tests' };
let db;
before(async () => {
  if (!url) return;
  db = new DataSource({ ...databaseOptions(url), migrationsRun: false });
  await db.initialize();
  await db.query('DROP TABLE IF EXISTS deliveries, schedule_targets, schedules, migrations CASCADE');
  await db.runMigrations();
});
beforeEach(async () => {
  if (db) await db.query('TRUNCATE deliveries, schedule_targets, schedules RESTART IDENTITY');
});
after(async () => {
  if (db) await db.destroy();
});
const repos = () => ({
  schedules: new TypeOrmScheduleRepository(db),
  journal: new TypeOrmDeliveryJournal(db),
});
const at = (n) => ({ runKey: 'pg-' + n, date: '2026-12-08', time: '08:00', trigger: 'schedule' });

test(
  'rounds round-trip with their groups in order; edit replaces groups; delete cascades',
  opts,
  async () => {
    const { schedules } = repos();
    const s = await schedules.create(input({ days: [5, 1] }));
    const got = await schedules.get(s.id);
    assert.deepEqual([got.name, got.time, got.days, got.enabled], ['รอบเช้า', '08:00', [5, 1], true]);
    assert.deepEqual(
      got.targets.map((t) => t.groupId),
      [group(1), group(2), group(3)],
    );
    const edited = await schedules.update(
      s.id,
      input({
        name: 'รอบบ่าย',
        time: '14:00',
        targets: [{ groupId: group(9), groupName: 'เก้า', message: 'hi' }],
      }),
    );
    assert.deepEqual(
      [edited.name, edited.time, edited.targets.map((t) => t.groupId)],
      ['รอบบ่าย', '14:00', [group(9)]],
    );
    assert.ok(Date.parse(edited.updatedAt) >= Date.parse(got.updatedAt));
    assert.equal(await schedules.update(999999, input()), null);
    assert.equal(await schedules.remove(s.id), true);
    assert.equal(await schedules.get(s.id), null);
    assert.equal(
      (await db.query('SELECT count(*)::int AS n FROM schedule_targets WHERE schedule_id = $1', [s.id]))[0].n,
      0,
    );
  },
);

test('the database rejects what the app would never write', opts, async () => {
  await assert.rejects(
    db.query(`INSERT INTO schedules (name, time, days, enabled) VALUES ('x', '25:00', '{1}', true)`),
  );
  await assert.rejects(
    db.query(`INSERT INTO schedules (name, time, days, enabled) VALUES ('x', '08:00', '{9}', true)`),
  );
});

test('concurrent claims of one occurrence: exactly one sender per group', opts, async () => {
  const w = setup(repos());
  const s = await w.schedules.create(input());
  const claims = w.dispatch.claims(s, s.targets, at(1));
  const results = await Promise.all(
    Array.from({ length: 5 }, () => Promise.all(claims.map((c) => w.journal.claim(c)))),
  );
  assert.equal(results.flat().filter(Boolean).length, 3);
});

test('claim → send → finish, retry after failure, unknown not reclaimed, restart settles', opts, async () => {
  const w = setup(repos());
  const s = await w.schedules.create(input());
  w.line.sendError = (id) =>
    id === group(2) ? new BeforeSendError() : id === group(3) ? new Error('timeout') : null;
  await run(w.dispatch, w.dispatch.claims(s, s.targets, at(2)));
  const rows = Object.fromEntries((await w.journal.recent(3)).map((d) => [d.groupId, d]));
  assert.deepEqual(
    [rows[group(1)].status, rows[group(2)].status, rows[group(3)].status],
    ['sent', 'failed', 'unknown'],
  );
  assert.equal(rows[group(1)].receipt, 'fake-1');
  w.line.sendError = () => null;
  const again = await run(w.dispatch, w.dispatch.claims(s, s.targets, at(2)));
  assert.equal(again.claimed, 1);
  assert.equal(await w.journal.started(at(2).runKey), true);
  assert.equal(await w.journal.started('nope'), false);
  await w.journal.claim({ ...w.dispatch.claims(s, s.targets, at(3))[0] });
  assert.equal(await w.journal.settleInterrupted(), 1);
  const latest = (await w.journal.recent(1))[0];
  assert.equal(latest.status, 'unknown');
  assert.deepEqual(await w.journal.get(latest.id), latest);
});
