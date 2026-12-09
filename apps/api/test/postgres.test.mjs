// Runs the TypeORM repositories against a real PostgreSQL. Needs TEST_DATABASE_URL (a throwaway database:
// its tables are dropped). Without it these tests are skipped, never faked.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { DataSource } from 'typeorm';
import { TypeOrmDeliveryJournal } from '../dist/modules/schedule/repository/typeorm-delivery-journal.repository.js';
import { TypeOrmScheduleRepository } from '../dist/modules/schedule/repository/typeorm-schedule.repository.js';
import { InMemorySessionLog } from '../dist/modules/line/repository/in-memory-session-log.repository.js';
import { TypeOrmSessionLog } from '../dist/modules/line/repository/typeorm-session-log.repository.js';
import { databaseOptions } from '../dist/shared/database/options.js';
import { BeforeSendError, group, input, run, setup } from './support.mjs';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: url ? false : 'set TEST_DATABASE_URL to run PostgreSQL tests' };
let db;
before(async () => {
  if (!url) return;
  db = new DataSource({ ...databaseOptions(url), migrationsRun: false });
  await db.initialize();
  await db.query(
    'DROP TABLE IF EXISTS login_attempts, line_oa_channels, line_accounts, workspace_invitations, workspace_members, workspaces, user_sessions, users, case_acknowledgements, session_events, deliveries, schedule_targets, schedules, migrations CASCADE',
  );
  await db.runMigrations();
});
beforeEach(async () => {
  if (!db) return;
  await db.query(
    'TRUNCATE deliveries, schedule_targets, schedules, session_events, workspaces RESTART IDENTITY CASCADE',
  );
  // Team 1 and its LINE account 1, which every round, delivery and session event here belongs to.
  await db.query(`INSERT INTO workspaces (name) VALUES ('ทีมทดสอบ')`);
  await db.query(`INSERT INTO line_accounts (workspace_id, name) VALUES (1, 'บัญชี LINE 1')`);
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
    const s = await schedules.create(1, input({ days: [5, 1] }));
    const got = await schedules.get(1, s.id);
    assert.deepEqual([got.name, got.time, got.days, got.enabled], ['รอบเช้า', '08:00', [5, 1], true]);
    assert.deepEqual(
      got.targets.map((t) => t.groupId),
      [group(1), group(2), group(3)],
    );
    const edited = await schedules.update(
      1,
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
    assert.equal(await schedules.update(1, 999999, input()), null);
    assert.equal(await schedules.remove(1, s.id), true);
    assert.equal(await schedules.get(1, s.id), null);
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
  // Team, LINE account and OA names: 1–50 characters, counted like the API (code points).
  await db.query(`INSERT INTO workspaces (name) VALUES (repeat('ก', 50))`);
  await assert.rejects(
    db.query(`INSERT INTO workspaces (name) VALUES (repeat('ก', 51))`),
    /workspaces_name_check/,
  );
  await assert.rejects(
    db.query(`INSERT INTO line_accounts (workspace_id, name) VALUES (1, repeat('x', 51))`),
    /line_accounts_name_check/,
  );
  await assert.rejects(
    db.query(`UPDATE line_accounts SET name = '' WHERE id = 1`),
    /line_accounts_name_check/,
  );
});

test('concurrent claims of one occurrence: exactly one sender per group', opts, async () => {
  const w = setup(repos());
  const s = await w.schedules.create(1, input());
  const claims = w.dispatch.claims(s, s.targets, at(1));
  const results = await Promise.all(
    Array.from({ length: 5 }, () => Promise.all(claims.map((c) => w.journal.claim(c)))),
  );
  assert.equal(results.flat().filter(Boolean).length, 3);
});

test('claim → send → finish, retry after failure, unknown not reclaimed, restart settles', opts, async () => {
  const w = setup(repos());
  const s = await w.schedules.create(1, input());
  w.line.sendError = (id) =>
    id === group(2) ? new BeforeSendError() : id === group(3) ? new Error('timeout') : null;
  await run(w.dispatch, w.dispatch.claims(s, s.targets, at(2)));
  const rows = Object.fromEntries((await w.journal.recent(1, 3)).map((d) => [d.groupId, d]));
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
  const latest = (await w.journal.recent(1, 1))[0];
  assert.equal(latest.status, 'unknown');
  assert.deepEqual(await w.journal.get(1, latest.id), latest);
});

test(
  'settling an unknown delivery: one of two racing owners wins, and only unknown rows change',
  opts,
  async () => {
    const w = setup(repos());
    const s = await w.schedules.create(1, input());
    w.line.sendError = (id) => (id === group(1) ? new Error('no receipt') : null);
    await run(w.dispatch, w.dispatch.claims(s, s.targets, at(4)));
    const rows = Object.fromEntries((await w.journal.recent(1, 3)).map((d) => [d.groupId, d]));
    const unknown = rows[group(1)];
    const results = await Promise.all([
      w.journal.check(1, unknown.id, true, 'a'),
      w.journal.check(1, unknown.id, false, 'b'),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
    const after = await w.journal.get(1, unknown.id);
    assert.ok(after.checkedAt);
    assert.ok(['sent', 'failed'].includes(after.status));
    assert.equal(await w.journal.check(1, rows[group(2)].id, true, 'x'), null);
    assert.equal(await w.journal.check(1, 999, true, 'x'), null);
  },
);

// One contract for the session log, run against the in-memory fake and PostgreSQL, so the fake cannot lie.
const logs = [
  ['in-memory', () => new InMemorySessionLog(), {}],
  ['PostgreSQL', () => new TypeOrmSessionLog(db), opts],
];
for (const [name, make, options] of logs) {
  test(`session log (${name}): appends, reads the latest and the newest first`, options, async () => {
    const log = make();
    assert.equal(await log.latest(1), null);
    assert.deepEqual(await log.recent(1, 5), []);
    const a = await log.append(1, {
      kind: 'connected',
      reasonKind: null,
      detail: null,
      at: '2026-12-08T02:00:00.000Z',
    });
    const b = await log.append(1, {
      kind: 'lost',
      reasonKind: 'logged-out',
      detail: 'NOT_AUTHORIZED_DEVICE',
      at: '2026-12-08T05:10:00.000Z',
    });
    assert.deepEqual(a, {
      id: a.id,
      kind: 'connected',
      reasonKind: null,
      detail: null,
      at: '2026-12-08T02:00:00.000Z',
    });
    assert.ok(b.id > a.id);
    assert.deepEqual(await log.latest(1), b);
    assert.deepEqual(await log.recent(1, 5), [b, a]);
    assert.deepEqual(await log.recent(1, 1), [b]);
  });
}

test('the database rejects session events the app would never write', opts, async () => {
  const bad = [
    `INSERT INTO session_events (kind) VALUES ('dropped')`,
    `INSERT INTO session_events (kind, reason_kind) VALUES ('connected', 'revoked')`,
    `INSERT INTO session_events (kind) VALUES ('lost')`,
    `INSERT INTO session_events (kind, reason_kind) VALUES ('lost', 'network')`,
    `INSERT INTO session_events (kind, reason_kind, detail) VALUES ('lost', 'unknown', repeat('x', 301))`,
  ];
  for (const sql of bad) await assert.rejects(db.query(sql), sql);
  await db.query(`INSERT INTO session_events (kind) VALUES ('connected')`);
});
