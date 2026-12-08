const { BeforeSendError } = require('../dist/port/line.js');
const { InMemoryDeliveries, InMemorySchedules } = require('../dist/repository/in-memory-store.js');
const { DispatchService } = require('../dist/service/dispatch.js');

const group = (n) => 'c' + String(n).padStart(32, '0');
// Fake LINE: records sends; `verifyError` / `sendError(groupId)` decide failures.
class FakeLine {
  constructor() {
    this.sent = [];
    this.verifyError = null;
    this.sendError = () => null;
  }
  async verify() {
    if (this.verifyError) throw this.verifyError;
  }
  async send(groupId, text) {
    this.sent.push({ groupId, text });
    const error = this.sendError(groupId);
    if (error) throw error;
    return 'msg-' + this.sent.length;
  }
}
function setup({ schedules = new InMemorySchedules(), journal = new InMemoryDeliveries() } = {}) {
  const line = new FakeLine();
  const dispatch = new DispatchService(line, journal);
  dispatch.pauseMs = 0;
  return { line, schedules, journal, dispatch };
}
const input = (over = {}) => ({
  name: 'รอบเช้า',
  time: '08:00',
  days: [1, 2, 3, 4, 5],
  enabled: true,
  targets: [1, 2, 3].map((n) => ({
    groupId: group(n),
    groupName: 'เขต ' + n,
    message: 'เคส {เลขที่} ถึง {กลุ่ม} รอบ {รอบ} {เวลา}',
  })),
  ...over,
});
const run = async (dispatch, claims) => {
  const r = await dispatch.deliver(claims);
  await r.done;
  return r;
};
/** Polls until `check` is true (async work started by a request), failing after `ms`. */
async function until(check, ms = 5000) {
  const end = Date.now() + ms;
  while (!(await check())) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 20));
  }
}

/**
 * The wired app on a random loopback port, with only LINE faked (fast QR → PIN steps, no pause between groups).
 * `reset()` empties the database and disconnects the fake account.
 */
async function startApi(databaseUrl) {
  process.env.DATABASE_URL = databaseUrl;
  const { Test } = require('@nestjs/testing');
  const { DataSource } = require('typeorm');
  const { AppModule } = require('../dist/app.module.js');
  const { LineGateway } = require('../dist/port/line.js');
  const { FakeLineGateway } = require('../dist/gateway/fake-line.js');
  const { DispatchService } = require('../dist/service/dispatch.js');
  const line = new FakeLineGateway(5);
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(LineGateway)
    .useValue(line)
    .compile();
  const app = moduleRef.createNestApplication({ logger: false });
  app.get(DispatchService).pauseMs = 0;
  await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${app.getHttpServer().address().port}`;
  const send =
    (method) =>
    (path, body, headers = {}) =>
      fetch(base + path, {
        method,
        headers: body === undefined ? headers : { 'content-type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
  const api = {
    line,
    app,
    get: (path, headers) => send('GET')(path, undefined, headers),
    post: send('POST'),
    put: send('PUT'),
    del: send('DELETE'),
    async reset() {
      const db = app.get(DataSource);
      await db.query('TRUNCATE deliveries, schedule_targets, schedules RESTART IDENTITY');
      await api.post('/api/line/logout');
      line.cancelLogin();
      line.cancelLogin();
    },
    async connect() {
      await api.post('/api/line/login');
      await until(async () => (await (await api.get('/api/line/login')).json()).step === 'done');
    },
    /** Opens the event stream, runs `work`, and returns the first event of `type`. */
    async events(work, type) {
      const controller = new AbortController();
      const res = await fetch(base + '/api/events', { signal: controller.signal });
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      await work();
      let text = '';
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          text += value;
          const block = text.split('\n\n').find((b) => b.includes(`event: ${type}`));
          if (block) {
            const field = (name) => block.match(new RegExp(`^${name}: (.*)$`, 'm'))?.[1];
            return { event: field('event'), data: field('data') };
          }
        }
      } finally {
        controller.abort();
      }
      return null;
    },
    close: () => app.close(),
  };
  return api;
}

module.exports = { BeforeSendError, FakeLine, group, setup, input, run, until, startApi };
