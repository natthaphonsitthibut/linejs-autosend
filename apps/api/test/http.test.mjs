// Every endpoint over real HTTP: guard, pipes, controllers, services and repositories wired as in the app, with
// only LINE faked. Runs on in-memory repositories every time, and again on PostgreSQL when TEST_DATABASE_URL is set
// (a throwaway database).
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import {
  accountStatusResponse,
  groupsResponse,
  loginStateResponse,
  sessionEventsResponse,
  sessionStateResponse,
} from '../dist/modules/line/dto/line.response.js';
import { SessionError } from '../dist/modules/line/model/line.errors.js';
import { deliveriesResponse, deliveryResponse } from '../dist/modules/schedule/dto/delivery.response.js';
import {
  previewResponse,
  scheduleResponse,
  schedulesResponse,
  sendResultResponse,
  settingsResponse,
} from '../dist/modules/schedule/dto/schedule.response.js';
import { group, input, startApi, until } from './support.mjs';

/** Every error has one envelope: { error: { code, message } } with a stable code and a Thai message. */
const failure = async (res) => {
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ['error']);
  return { status: res.status, ...body.error };
};

const url = process.env.TEST_DATABASE_URL;
let api;
describe('HTTP on in-memory repositories', () => {
  beforeEach(async () => {
    api = await startApi();
  });
  afterEach(() => api.close());
  contract();
});
describe('HTTP on PostgreSQL', { skip: url ? false : 'set TEST_DATABASE_URL to run on PostgreSQL' }, () => {
  before(async () => {
    api = await startApi(url);
  });
  after(() => api.close());
  beforeEach(() => api.reset());
  contract();
});

function contract() {
  test('every success matches its strict response schema (nothing extra leaves the API)', async () => {
    const ok = async (res, status, schema) => {
      assert.equal(res.status, status);
      return schema.parse(await res.json());
    };
    await ok(await api.get('/api/settings'), 200, settingsResponse);
    await ok(await api.get('/api/line/status'), 200, accountStatusResponse);
    await ok(await api.post('/api/line/login'), 200, loginStateResponse);
    await until(async () => {
      const state = await ok(await api.get('/api/line/login'), 200, loginStateResponse);
      return state.step === 'done';
    });
    await ok(await api.get('/api/line/status'), 200, accountStatusResponse);
    await ok(await api.get('/api/line/groups'), 200, groupsResponse);
    await ok(await api.post('/api/line/check'), 200, sessionStateResponse);
    const s = await ok(await api.post(api.w('/schedules'), input()), 201, scheduleResponse);
    await ok(await api.put(api.w(`/schedules/${s.id}`), input()), 200, scheduleResponse);
    await ok(await api.get(api.w('/schedules')), 200, schedulesResponse);
    await ok(await api.post(api.w(`/schedules/${s.id}/send`)), 202, sendResultResponse);
    await ok(
      await api.post(api.w('/test-send'), { groupId: group(1), message: 'hi' }),
      202,
      sendResultResponse,
    );
    await ok(await api.post('/api/preview', { groupId: group(1), message: 'hi' }), 200, previewResponse);
    await until(async () =>
      (await (await api.get(api.w('/deliveries'))).json()).every((d) => d.status === 'sent'),
    );
    await ok(await api.get(api.w('/deliveries')), 200, deliveriesResponse);
    await ok(await api.get('/api/line/sessions'), 200, sessionEventsResponse);
  });

  test('LINE session history: connected, a drop with its reason and duration, a blip, the owner ending it', async () => {
    const sessions = async () => (await api.get('/api/line/sessions')).json();
    assert.deepEqual(await sessions(), []);
    await api.connect();
    await until(async () => (await sessions()).length === 1);
    const [connected] = await sessions();
    assert.equal(connected.kind, 'connected');
    let status = await (await api.get('/api/line/status')).json();
    assert.deepEqual(
      [status.session.state, status.session.since, status.session.reason],
      ['ok', connected.at, null],
    );

    api.line.verifyError = new SessionError('logged-out', 'NOT_AUTHORIZED_DEVICE');
    const checked = await (await api.post('/api/line/check')).json();
    assert.equal(checked.state, 'expired');
    assert.equal(checked.reason, 'ถูกออกจากระบบจากแอป LINE');
    const [lost] = await sessions();
    assert.deepEqual(
      [lost.kind, lost.reason, lost.detail, lost.duration, checked.since],
      ['lost', 'ถูกออกจากระบบจากแอป LINE', 'NOT_AUTHORIZED_DEVICE', 'น้อยกว่า 1 นาที', lost.at],
    );
    assert.equal(lost.durationMs, Date.parse(lost.at) - Date.parse(connected.at));
    await api.post('/api/line/check'); // still lost: no second row
    assert.equal((await sessions()).length, 2);

    api.line.verifyError = new SessionError('network', 'ETIMEDOUT');
    assert.equal((await (await api.post('/api/line/check')).json()).state, 'unreachable');
    assert.equal((await sessions()).length, 2);

    api.line.verifyError = null;
    await api.post('/api/line/check');
    assert.deepEqual(
      (await sessions()).map((e) => e.kind),
      ['connected', 'lost', 'connected'],
    );
    status = await (await api.get('/api/line/status')).json();
    assert.equal(status.session.state, 'ok');

    await api.post('/api/line/logout');
    const [ended] = await sessions();
    assert.deepEqual([ended.kind, ended.reason, ended.duration], ['disconnected', null, 'น้อยกว่า 1 นาที']);
    await api.post('/api/line/logout'); // not connected any more: nothing to record
    assert.equal((await sessions()).length, 4);
  });

  test('a test send without a round name is recorded as a test send', async () => {
    await api.connect();
    await api.post(api.w('/test-send'), { groupId: group(1), message: 'hi', scheduleName: '  ' });
    await until(async () => (await (await api.get(api.w('/deliveries'))).json())[0]?.status === 'sent');
    assert.equal((await (await api.get(api.w('/deliveries'))).json())[0].scheduleName, 'การส่งทดสอบ');
  });

  test('history limit outside 1–500 is a bad request', async () => {
    assert.deepEqual(await failure(await api.get(api.w('/deliveries?limit=0'))), {
      status: 400,
      code: 'BAD_REQUEST',
      message: 'คำขอไม่ถูกต้อง',
    });
  });

  test('settings list the placeholders and the starting message', async () => {
    const res = await api.get('/api/settings');
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.placeholders, ['เลขที่', 'วันที่', 'วัน', 'เวลา', 'รอบ', 'กลุ่ม']);
    assert.match(body.defaultMessage, /\{เลขที่\}/);
  });

  test('rounds: create, list, edit, delete', async () => {
    const created = await api.post(api.w('/schedules'), input());
    assert.equal(created.status, 201);
    const s = await created.json();
    assert.equal(s.name, 'รอบเช้า');
    assert.equal(typeof s.nextRun, 'string');
    assert.deepEqual(
      (await (await api.get(api.w('/schedules'))).json()).map((x) => x.id),
      [s.id],
    );
    const edited = await api.put(api.w(`/schedules/${s.id}`), input({ name: 'รอบบ่าย', enabled: false }));
    assert.equal(edited.status, 200);
    assert.deepEqual([(await edited.json()).name, s.id], ['รอบบ่าย', s.id]);
    assert.equal((await api.del(api.w(`/schedules/${s.id}`))).status, 204);
    assert.deepEqual(await (await api.get(api.w('/schedules'))).json(), []);
  });

  test('a one-time round: saved with its date, next run on that date; a past date only while switched off', async () => {
    const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    const ahead = await api.post(
      api.w('/schedules'),
      input({ kind: 'once', date: day(3), time: '09:00', days: [] }),
    );
    assert.equal(ahead.status, 201);
    const saved = scheduleResponse.parse(await ahead.json());
    assert.deepEqual([saved.kind, saved.date, saved.days], ['once', day(3), []]);
    assert.equal(saved.nextRun, new Date(`${day(3)}T09:00:00+07:00`).toISOString());
    const listed = schedulesResponse.parse(await (await api.get(api.w('/schedules'))).json());
    assert.equal(listed.find((r) => r.id === saved.id).date, day(3));
    const past = input({ kind: 'once', date: day(-2), time: '09:00', days: [] });
    assert.deepEqual(await failure(await api.post(api.w('/schedules'), past)), {
      status: 400,
      code: 'INVALID_SCHEDULE',
      message: 'วันเวลาที่เลือกผ่านไปแล้ว โปรดเลือกวันเวลาใหม่ หรือปิดการใช้งานรอบนี้',
    });
    assert.deepEqual(await failure(await api.put(api.w(`/schedules/${saved.id}`), past)), {
      status: 400,
      code: 'INVALID_SCHEDULE',
      message: 'วันเวลาที่เลือกผ่านไปแล้ว โปรดเลือกวันเวลาใหม่ หรือปิดการใช้งานรอบนี้',
    });
    const off = await api.post(api.w('/schedules'), { ...past, enabled: false });
    assert.equal(off.status, 201);
    assert.equal((await off.json()).nextRun, null);
  });

  test('rounds: bad input is 400 and a missing round is 404, with a Thai reason', async () => {
    assert.deepEqual(await failure(await api.post(api.w('/schedules'), input({ name: '' }))), {
      status: 400,
      code: 'INVALID_SCHEDULE',
      message: 'กรุณาระบุชื่อรอบการส่ง ความยาวไม่เกิน 80 ตัวอักษร',
    });
    assert.deepEqual(await failure(await api.post(api.w('/schedules'), input({ time: '24:00' }))), {
      status: 400,
      code: 'INVALID_SCHEDULE',
      message: 'กรุณาระบุเวลาส่งให้ถูกต้อง',
    });
    const missing = { status: 404, code: 'SCHEDULE_NOT_FOUND', message: 'ไม่พบรอบการส่งที่ระบุ' };
    assert.deepEqual(await failure(await api.put(api.w('/schedules/999'), input())), missing);
    assert.deepEqual(await failure(await api.del(api.w('/schedules/999'))), missing);
    assert.deepEqual(await failure(await api.post(api.w('/schedules/999/send'))), missing);
    assert.deepEqual(await failure(await api.get(api.w('/schedules/abc/send'))), {
      status: 404,
      code: 'NOT_FOUND',
      message: 'ไม่พบสิ่งที่ร้องขอ',
    });
    assert.deepEqual(await failure(await api.del(api.w('/schedules/abc'))), {
      status: 400,
      code: 'BAD_REQUEST',
      message: 'คำขอไม่ถูกต้อง',
    });
  });

  test('LINE account: connect through QR and PIN, list groups, check, disconnect', async () => {
    let status = await (await api.get('/api/line/status')).json();
    assert.equal(status.loggedIn, false);
    assert.deepEqual(status.session, { state: 'unchecked', checkedAt: null, since: null, reason: null });
    assert.deepEqual(await failure(await api.get('/api/line/groups')), {
      status: 503,
      code: 'LINE_UNAVAILABLE',
      message: 'ไม่สามารถดึงรายชื่อกลุ่มได้ โปรดตรวจสอบการเชื่อมต่อบัญชี LINE',
    });
    const started = await api.post('/api/line/login');
    assert.equal(started.status, 200);
    assert.deepEqual(await started.json(), { step: 'starting' });
    await until(async () => (await (await api.get('/api/line/login')).json()).step === 'done');
    status = await (await api.get('/api/line/status')).json();
    assert.equal(status.loggedIn, true);
    assert.equal(status.displayName, 'บัญชีทดสอบ');
    assert.equal((await (await api.get('/api/line/groups')).json()).length, 14);
    const checked = await api.post('/api/line/check');
    assert.equal(checked.status, 200);
    assert.equal((await checked.json()).state, 'ok');
    assert.equal((await api.post('/api/line/login/cancel')).status, 204);
    assert.equal((await api.post('/api/line/logout')).status, 204);
    assert.equal((await (await api.get('/api/line/status')).json()).loggedIn, false);
  });

  test('a login can be cancelled while waiting for the scan', async () => {
    await api.post('/api/line/login');
    assert.equal((await api.post('/api/line/login/cancel')).status, 204);
    assert.deepEqual(await (await api.get('/api/line/login')).json(), {
      step: 'failed',
      reason: 'ยกเลิกการเชื่อมต่อแล้ว',
    });
  });

  test('send now, test send and preview', async () => {
    await api.connect();
    const s = await (await api.post(api.w('/schedules'), input())).json();
    const now = await api.post(api.w(`/schedules/${s.id}/send`));
    assert.equal(now.status, 202);
    assert.deepEqual(await now.json(), { groups: 3 });
    const sent = await api.post(api.w('/test-send'), {
      groupId: group(4),
      groupName: 'เขต 4',
      message: 'ทดสอบ {กลุ่ม}',
      scheduleName: 'รอบทดสอบ',
    });
    assert.deepEqual([sent.status, await sent.json()], [202, { groups: 1 }]);
    await until(async () => {
      const rows = await (await api.get(api.w('/deliveries'))).json();
      return rows.length === 4 && rows.every((d) => d.status === 'sent');
    });
    const rows = await (await api.get(api.w('/deliveries?limit=1'))).json();
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].body, rows[0].scheduleName], ['ทดสอบ เขต 4', 'รอบทดสอบ']);
    const preview = await api.post('/api/preview', {
      groupId: group(1),
      groupName: 'เขต 1',
      message: '{รอบ} {เวลา} {กลุ่ม}',
      scheduleName: 'รอบเช้า',
      time: '08:00',
    });
    assert.deepEqual([preview.status, await preview.json()], [200, { text: 'รอบเช้า 08:00 เขต 1' }]);
    assert.deepEqual(await failure(await api.post(api.w('/test-send'), { groupId: 'x', message: 'hi' })), {
      status: 400,
      code: 'INVALID_MESSAGE',
      message: 'กรุณาเลือกกลุ่มปลายทาง',
    });
    assert.deepEqual(await failure(await api.post('/api/preview', { groupId: group(1), message: ' ' })), {
      status: 400,
      code: 'INVALID_MESSAGE',
      message: 'กรุณาระบุข้อความ ความยาวไม่เกิน 5,000 ตัวอักษร',
    });
  });

  test('a failed delivery can be sent again; a sent one cannot', async () => {
    const s = await (
      await api.post(api.w('/schedules'), input({ targets: input().targets.slice(0, 1) }))
    ).json();
    await api.post(api.w(`/schedules/${s.id}/send`)); // not connected: fails before sending
    await until(async () => (await (await api.get(api.w('/deliveries'))).json())[0]?.status === 'failed');
    const [failed] = await (await api.get(api.w('/deliveries'))).json();
    assert.equal(failed.note, 'ยังไม่ได้เชื่อมต่อบัญชี LINE หรือการเชื่อมต่อหลุด');
    await api.connect();
    const again = await api.post(api.w(`/deliveries/${failed.id}/resend`));
    assert.deepEqual([again.status, await again.json()], [202, { groups: 1 }]);
    await until(async () => (await (await api.get(api.w('/deliveries'))).json())[0].status === 'sent');
    const [sent] = await (await api.get(api.w('/deliveries'))).json();
    assert.deepEqual(await failure(await api.post(api.w(`/deliveries/${sent.id}/resend`))), {
      status: 409,
      code: 'DELIVERY_NOT_RESENDABLE',
      message: 'รายการนี้ส่งสำเร็จแล้วหรืออยู่ระหว่างการส่ง',
    });
    assert.deepEqual(await failure(await api.post(api.w('/deliveries/999/resend'))), {
      status: 404,
      code: 'DELIVERY_NOT_FOUND',
      message: 'ไม่พบรายการส่งที่ระบุ',
    });
  });

  test('the owner settles an unconfirmed delivery after checking the group: arrived, or not (then resend)', async () => {
    const s = await (await api.post(api.w('/schedules'), input())).json();
    await api.connect();
    api.line.sendError = (id) => (id === group(3) ? null : new Error('no receipt'));
    await api.post(api.w(`/schedules/${s.id}/send`));
    await until(async () =>
      (await (await api.get(api.w('/deliveries'))).json()).every((d) => d.status !== 'sending'),
    );
    api.line.sendError = () => null;
    const rows = Object.fromEntries(
      (await (await api.get(api.w('/deliveries'))).json()).map((d) => [d.groupId, d]),
    );
    const [arrived, missing, sent] = [rows[group(1)], rows[group(2)], rows[group(3)]];
    assert.deepEqual(
      [arrived.status, missing.status, sent.status, arrived.checkedAt],
      ['unknown', 'unknown', 'sent', null],
    );

    const ok = await api.post(api.w(`/deliveries/${arrived.id}/check`), { arrived: true });
    assert.equal(ok.status, 200);
    const checked = deliveryResponse.parse(await ok.json());
    assert.equal(checked.status, 'sent');
    assert.equal(checked.note, 'ตรวจสอบในกลุ่มแล้ว: ข้อความถึงกลุ่ม');
    assert.ok(checked.checkedAt);
    assert.equal(checked.receipt, null);

    const no = deliveryResponse.parse(
      await (await api.post(api.w(`/deliveries/${missing.id}/check`), { arrived: false })).json(),
    );
    assert.deepEqual([no.status, no.note], ['failed', 'ตรวจสอบในกลุ่มแล้ว: ข้อความไม่ถึงกลุ่ม ส่งอีกครั้งได้']);
    assert.equal((await api.post(api.w(`/deliveries/${missing.id}/resend`))).status, 202);

    for (const id of [arrived.id, sent.id]) {
      assert.deepEqual(await failure(await api.post(api.w(`/deliveries/${id}/check`), { arrived: true })), {
        status: 409,
        code: 'DELIVERY_NOT_CHECKABLE',
        message: 'ยืนยันผลได้เฉพาะรายการที่รอตรวจสอบ',
      });
    }
    assert.deepEqual(await failure(await api.post(api.w('/deliveries/999/check'), { arrived: true })), {
      status: 404,
      code: 'DELIVERY_NOT_FOUND',
      message: 'ไม่พบรายการส่งที่ระบุ',
    });
    for (const body of [{}, { arrived: 'yes' }, { arrived: true, extra: 1 }]) {
      assert.equal(
        (await failure(await api.post(api.w(`/deliveries/${missing.id}/check`), body))).status,
        400,
      );
    }
  });

  test('the event stream says what changed, never the data', async () => {
    const seen = await api.events(async () => {
      await api.post(api.w('/schedules'), input());
    }, 'schedules');
    assert.deepEqual(seen, { event: 'schedules', data: 'schedules' });
  });

  test('requests from another site are refused', async () => {
    const res = await api.get(api.w('/schedules'), { origin: 'https://evil.example' });
    assert.deepEqual(await failure(res), {
      status: 403,
      code: 'LOCAL_ONLY',
      message: 'อนุญาตให้ใช้งานจากเครื่องนี้เท่านั้น',
    });
  });
}
