// Teams (workspaces), members, invitations, owner transfer and soft delete over real HTTP (docs/stories/workspaces.md).
// In-memory every run and again on PostgreSQL with TEST_DATABASE_URL.
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { DataSource } from 'typeorm';
import { RunDueSchedulesService } from '../dist/modules/schedule/service/run-due-schedules.service.js';
import { PurgeDeletedWorkspacesService } from '../dist/modules/workspace/service/purge-deleted-workspaces.service.js';
import {
  invitationResponse,
  invitationsResponse,
  membersResponse,
  newInvitationResponse,
  workspaceResponse,
  workspacesResponse,
} from '../dist/modules/workspace/dto/workspace.response.js';
import { input, until } from './support.mjs';
import { startApi } from './support.mjs';

const url = process.env.TEST_DATABASE_URL;
const day = 24 * 60 * 60 * 1000;
let api;
describe('teams on in-memory repositories', () => {
  beforeEach(async () => {
    api = await startApi();
  });
  afterEach(() => api.close());
  contract();
});
describe('teams on PostgreSQL', { skip: url ? false : 'set TEST_DATABASE_URL to run on PostgreSQL' }, () => {
  before(async () => {
    api = await startApi(url);
  });
  after(() => api.close());
  beforeEach(() => api.reset());
  contract();

  test('a deleted team stops its rounds at once; the purge removes everything of it after 30 days', async () => {
    await api.connect();
    const round = await (await api.post(api.w('/schedules'), input({ time: '08:00' }))).json();
    assert.equal((await api.del(api.w())).status, 204);
    const at = new Date(round.nextRun);
    const scheduler = api.app.get(RunDueSchedulesService);
    assert.deepEqual(await scheduler.execute(new Date(at.getTime() + 60_000)), []);
    const db = api.app.get(DataSource);
    api.clock.advance(31 * day);
    assert.equal(await api.app.get(PurgeDeletedWorkspacesService).execute(), 1);
    const [{ count }] = await db.query('SELECT count(*)::int AS count FROM schedules');
    assert.equal(count, 0);
  });
});

/** { status, code } of an error response. */
const error = async (res) => {
  const body = await res.json();
  return { status: res.status, code: body.error?.code };
};
/** Invites `email` as `role` into the owner's team; returns the invitation (with its one-time link). */
const invite = async (email, role = 'editor', id = api.ws, by = api) =>
  (await by.post(api.w('/invitations', id), { email, role })).json();
/** Invites and accepts: `email` becomes a member with `role`. */
const join = async (email, role = 'editor', id = api.ws) => {
  const { token } = await invite(email, role, id);
  const person = await api.user(email);
  assert.equal((await person.post(`/api/invitations/${token}/accept`)).status, 200);
  return person;
};

function contract() {
  test('creating a team: the creator is its owner; the name is 1–80 characters after trimming', async () => {
    const res = await api.post('/api/workspaces', { name: '  ฝ่ายบริการ  ' });
    assert.equal(res.status, 201);
    const team = workspaceResponse.parse(await res.json());
    assert.deepEqual([team.name, team.role, team.deletedAt], ['ฝ่ายบริการ', 'owner', null]);
    const mine = workspacesResponse.parse(await (await api.get('/api/workspaces')).json());
    assert.deepEqual(
      mine.map((w) => [w.name, w.role]),
      [
        ['ทีมทดสอบ', 'owner'],
        ['ฝ่ายบริการ', 'owner'],
      ],
    );
    workspaceResponse.parse(await (await api.get(api.w('', team.id))).json());
    const other = await api.user('other@example.com');
    for (const name of ['', '   ', 'ก'.repeat(81)])
      assert.deepEqual(await error(await other.post('/api/workspaces', { name })), {
        status: 400,
        code: 'INVALID_WORKSPACE',
      });
    assert.equal((await other.post('/api/workspaces', { name: 'ก' })).status, 201);
    assert.equal((await other.post('/api/workspaces', { name: 'ก'.repeat(80) })).status, 201);
    assert.equal((await other.post('/api/workspaces', { name: 'x', extra: 1 })).status, 400);
  });

  test('a person owns at most 2 teams (deleted ones do not count) and belongs to at most 5', async () => {
    await api.post('/api/workspaces', { name: 'ทีมสอง' });
    assert.deepEqual(await error(await api.post('/api/workspaces', { name: 'ทีมสาม' })), {
      status: 409,
      code: 'WORKSPACE_LIMIT_OWNED',
    });
    assert.equal((await api.del(api.w())).status, 204);
    assert.equal((await api.post('/api/workspaces', { name: 'ทีมสาม' })).status, 201);

    // dao owns 2 and joins 3 more: 5 in all; a sixth invitation cannot be accepted, nor can a third team be created.
    const dao = await api.user('dao@example.com');
    await dao.post('/api/workspaces', { name: 'ของดาว 1' });
    await dao.post('/api/workspaces', { name: 'ของดาว 2' });
    const hosts = await Promise.all(['a', 'b', 'c', 'd'].map((n) => api.user(`${n}@example.com`)));
    const teams = [];
    for (const host of hosts)
      teams.push((await (await host.post('/api/workspaces', { name: 'x' })).json()).id);
    for (const [i, host] of hosts.slice(0, 3).entries()) {
      const { token } = await invite('dao@example.com', 'viewer', teams[i], host);
      assert.equal((await dao.post(`/api/invitations/${token}/accept`)).status, 200);
    }
    const { token } = await invite('dao@example.com', 'viewer', teams[3], hosts[3]);
    assert.deepEqual(await error(await dao.post(`/api/invitations/${token}/accept`)), {
      status: 409,
      code: 'WORKSPACE_LIMIT_JOINED',
    });
  });

  test('outsiders and deleted teams get 404; a viewer reads but cannot change; an editor cannot manage members', async () => {
    const outsider = await api.user('outsider@example.com');
    assert.deepEqual(await error(await outsider.get(api.w('/schedules'))), {
      status: 404,
      code: 'WORKSPACE_NOT_FOUND',
    });
    assert.deepEqual(await error(await api.get(api.w('/schedules', 999))), {
      status: 404,
      code: 'WORKSPACE_NOT_FOUND',
    });
    assert.equal((await api.get('/api/w/abc/schedules')).status, 400);

    const viewer = await join('viewer@example.com', 'viewer');
    assert.equal((await viewer.get(api.w('/schedules'))).status, 200);
    assert.equal((await viewer.get(api.w('/deliveries'))).status, 200);
    assert.equal((await viewer.get(api.w('/members'))).status, 200);
    for (const res of [
      await viewer.post(api.w('/schedules'), input()),
      await viewer.post(api.w('/test-send'), { groupId: input().targets[0].groupId, message: 'hi' }),
    ])
      assert.deepEqual(await error(res), { status: 403, code: 'WORKSPACE_FORBIDDEN' });

    const editor = await join('editor@example.com', 'editor');
    const round = await editor.post(api.w('/schedules'), input());
    assert.equal(round.status, 201);
    for (const res of [
      await editor.post(api.w('/invitations'), { email: 'x@example.com', role: 'viewer' }),
      await editor.get(api.w('/invitations')),
      await editor.put(api.w(), { name: 'ชื่อใหม่' }),
      await editor.del(api.w()),
    ])
      assert.deepEqual(await error(res), { status: 403, code: 'WORKSPACE_FORBIDDEN' });
  });

  test("one team's rounds and deliveries cannot be reached through another team's path", async () => {
    const mine = await (await api.post(api.w('/schedules'), input())).json();
    await api.post(api.w(`/schedules/${mine.id}/send`));
    await until(async () =>
      (await (await api.get(api.w('/deliveries'))).json()).every((d) => d.status !== 'sending'),
    );
    const [delivery] = await (await api.get(api.w('/deliveries'))).json();
    const dao = await api.user('dao@example.com');
    const theirs = (await (await dao.post('/api/workspaces', { name: 'ทีมดาว' })).json()).id;
    const path = (p) => api.w(p, theirs);
    assert.deepEqual(await (await dao.get(path('/schedules'))).json(), []);
    assert.deepEqual(await (await dao.get(path('/deliveries'))).json(), []);
    assert.deepEqual(await error(await dao.put(path(`/schedules/${mine.id}`), input())), {
      status: 404,
      code: 'SCHEDULE_NOT_FOUND',
    });
    assert.equal((await dao.del(path(`/schedules/${mine.id}`))).status, 404);
    assert.equal((await dao.post(path(`/schedules/${mine.id}/send`))).status, 404);
    assert.equal((await dao.post(path(`/deliveries/${delivery.id}/resend`))).status, 404);
    assert.equal((await dao.post(path(`/deliveries/${delivery.id}/check`), { arrived: true })).status, 404);
    assert.equal((await (await api.get(api.w('/schedules'))).json()).length, 1);
  });

  test('an invitation: a one-time link for one e-mail and role, 7 days; re-inviting replaces it', async () => {
    const res = await api.post(api.w('/invitations'), { email: ' Dao@Example.com ', role: 'editor' });
    assert.equal(res.status, 201);
    const made = newInvitationResponse.parse(await res.json());
    assert.equal(made.email, 'dao@example.com');
    assert.equal(made.link, `/invite/${made.token}`);
    const pending = invitationsResponse.parse(await (await api.get(api.w('/invitations'))).json());
    assert.deepEqual(
      pending.map((i) => [i.email, i.role]),
      [['dao@example.com', 'editor']],
    );
    assert.equal(Date.parse(pending[0].expiresAt) - Date.now() > 6.9 * day, true);

    const dao = await api.user('dao@example.com');
    const seen = invitationResponse.parse(await (await dao.get(`/api/invitations/${made.token}`)).json());
    assert.deepEqual([seen.workspaceName, seen.role, seen.email], ['ทีมทดสอบ', 'editor', 'dao@example.com']);

    const again = await invite('dao@example.com', 'viewer');
    assert.deepEqual(await error(await dao.post(`/api/invitations/${made.token}/accept`)), {
      status: 404,
      code: 'INVITATION_NOT_FOUND',
    });
    const somchai = await api.user('somchai@example.com');
    assert.deepEqual(await error(await somchai.post(`/api/invitations/${again.token}/accept`)), {
      status: 403,
      code: 'INVITATION_OTHER_EMAIL',
    });
    const accepted = await dao.post(`/api/invitations/${again.token}/accept`);
    assert.deepEqual([accepted.status, (await accepted.json()).workspaceId], [200, api.ws]);
    const members = membersResponse.parse(await (await api.get(api.w('/members'))).json());
    assert.deepEqual(
      members.map((m) => [m.email, m.role]),
      [
        ['owner@example.com', 'owner'],
        ['dao@example.com', 'viewer'],
      ],
    );
    assert.deepEqual(await (await api.get(api.w('/invitations'))).json(), []);
    assert.equal((await dao.post(`/api/invitations/${again.token}/accept`)).status, 404);
    const twice = await invite('dao@example.com', 'editor');
    assert.deepEqual(await error(await dao.post(`/api/invitations/${twice.token}/accept`)), {
      status: 409,
      code: 'ALREADY_MEMBER',
    });

    const late = await invite('late@example.com');
    api.clock.advance(7 * day + 1000);
    const lateUser = await api.user('late@example.com');
    assert.equal((await lateUser.post(`/api/invitations/${late.token}/accept`)).status, 404);
    assert.equal((await lateUser.get(`/api/invitations/${late.token}`)).status, 404);
    assert.equal((await lateUser.get('/api/invitations/not-a-token')).status, 404);
    for (const body of [{ email: 'x', role: 'editor' }, { email: 'x@example.com', role: 'owner' }, {}])
      assert.deepEqual(await error(await api.post(api.w('/invitations'), body)), {
        status: 400,
        code: 'INVALID_WORKSPACE',
      });
  });

  test('an invitation can be revoked; a team holds at most 5 people, pending invitations included', async () => {
    const revoked = await invite('gone@example.com');
    const [pending] = await (await api.get(api.w('/invitations'))).json();
    assert.equal((await api.del(api.w(`/invitations/${pending.id}`))).status, 204);
    const gone = await api.user('gone@example.com');
    assert.equal((await gone.post(`/api/invitations/${revoked.token}/accept`)).status, 404);
    assert.equal((await api.del(api.w(`/invitations/${pending.id}`))).status, 404);

    await join('m1@example.com');
    await join('m2@example.com');
    await join('m3@example.com');
    await invite('m4@example.com');
    assert.deepEqual(
      await error(await api.post(api.w('/invitations'), { email: 'm5@example.com', role: 'viewer' })),
      { status: 409, code: 'MEMBER_LIMIT' },
    );
  });

  test('the owner changes roles and removes members; members leave; the owner must transfer first', async () => {
    const dao = await join('dao@example.com', 'viewer');
    const members = await (await api.get(api.w('/members'))).json();
    const daoId = members.find((m) => m.email === 'dao@example.com').userId;
    const ownerId = members.find((m) => m.role === 'owner').userId;
    assert.equal((await api.put(api.w(`/members/${daoId}`), { role: 'editor' })).status, 200);
    assert.equal((await dao.post(api.w('/schedules'), input())).status, 201);
    assert.deepEqual(await error(await api.put(api.w(`/members/${ownerId}`), { role: 'editor' })), {
      status: 409,
      code: 'OWNER_ROLE_FIXED',
    });
    assert.equal((await api.put(api.w(`/members/${daoId}`), { role: 'owner' })).status, 400);
    assert.equal((await api.put(api.w('/members/999'), { role: 'viewer' })).status, 404);
    assert.deepEqual(await error(await dao.del(api.w(`/members/${ownerId}`))), {
      status: 403,
      code: 'WORKSPACE_FORBIDDEN',
    });
    assert.deepEqual(await error(await api.del(api.w(`/members/${ownerId}`))), {
      status: 409,
      code: 'OWNER_MUST_TRANSFER',
    });
    assert.equal((await dao.del(api.w(`/members/${daoId}`))).status, 204);
    assert.equal((await dao.get(api.w('/schedules'))).status, 404);

    const ton = await join('ton@example.com', 'viewer');
    const tonId = (await (await api.get(api.w('/members'))).json()).find((m) => m.email === ton.email).userId;
    assert.equal((await api.del(api.w(`/members/${tonId}`))).status, 204);
    assert.equal((await ton.get(api.w('/schedules'))).status, 404);
  });

  test('transferring the team: the new owner must be a member who may own one more; the old owner becomes editor', async () => {
    const dao = await join('dao@example.com', 'editor');
    const daoId = (await (await api.get(api.w('/members'))).json()).find((m) => m.email === dao.email).userId;
    assert.deepEqual(await error(await dao.post(api.w('/transfer'), { userId: daoId })), {
      status: 403,
      code: 'WORKSPACE_FORBIDDEN',
    });
    assert.equal((await api.post(api.w('/transfer'), { userId: 999 })).status, 404);

    await dao.post('/api/workspaces', { name: 'ของดาว 1' });
    await dao.post('/api/workspaces', { name: 'ของดาว 2' });
    assert.deepEqual(await error(await api.post(api.w('/transfer'), { userId: daoId })), {
      status: 409,
      code: 'WORKSPACE_LIMIT_OWNED',
    });
    const [first] = (await (await dao.get('/api/workspaces')).json()).filter((w) => w.name === 'ของดาว 1');
    await dao.del(api.w('', first.id));

    assert.equal((await api.post(api.w('/transfer'), { userId: daoId })).status, 204);
    const roles = Object.fromEntries(
      (await (await api.get(api.w('/members'))).json()).map((m) => [m.email, m.role]),
    );
    assert.deepEqual(roles, { 'owner@example.com': 'editor', 'dao@example.com': 'owner' });
    assert.equal((await api.get(api.w('/invitations'))).status, 403);
    assert.equal((await dao.get(api.w('/invitations'))).status, 200);
  });

  test('renaming; deleting hides the team from everyone; the owner restores it within 30 days', async () => {
    const dao = await join('dao@example.com', 'editor');
    assert.equal((await api.put(api.w(), { name: 'ชื่อใหม่' })).status, 200);
    assert.equal((await (await dao.get(api.w())).json()).name, 'ชื่อใหม่');
    await api.post(api.w('/schedules'), input());

    assert.equal((await api.del(api.w())).status, 204);
    assert.equal((await dao.get(api.w('/schedules'))).status, 404);
    assert.deepEqual(await (await dao.get('/api/workspaces')).json(), []);
    const [deleted] = await (await api.get('/api/workspaces')).json();
    assert.equal(deleted.id, api.ws);
    assert.ok(deleted.deletedAt);
    assert.equal(Date.parse(deleted.purgeAt) - Date.parse(deleted.deletedAt), 30 * day);
    assert.equal((await api.get(api.w('/schedules'))).status, 404);
    assert.deepEqual(await error(await dao.post(`/api/workspaces/${api.ws}/restore`)), {
      status: 404,
      code: 'WORKSPACE_NOT_FOUND',
    });

    assert.equal((await api.post(`/api/workspaces/${api.ws}/restore`)).status, 204);
    assert.equal((await (await dao.get(api.w('/schedules'))).json()).length, 1);
    assert.equal((await api.post(`/api/workspaces/${api.ws}/restore`)).status, 404);

    await api.del(api.w());
    api.clock.advance(30 * day + 1000);
    const owner = await api.user('owner@example.com'); // the 30-day session ended too: log in again
    assert.equal((await owner.post(`/api/workspaces/${api.ws}/restore`)).status, 404);
    assert.equal(await api.app.get(PurgeDeletedWorkspacesService).execute(), 1);
    assert.deepEqual(await (await owner.get('/api/workspaces')).json(), []);
  });

  test("the event stream is the team's: members of another team hear nothing of it", async () => {
    const seen = await api.events(async () => {
      await api.post(api.w('/schedules'), input());
    }, 'schedules');
    assert.deepEqual(seen, { event: 'schedules', data: 'schedules' });
    const outsider = await api.user('outsider@example.com');
    assert.equal((await outsider.get(api.w('/events'))).status, 404);
  });
}
