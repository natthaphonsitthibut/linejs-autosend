// Test wiring: real services and adapters, with doubles only at the edges (fake LINE, in-memory repositories).
import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule, httpProviders } from '../dist/app.module.js';
import { AuthModule } from '../dist/modules/auth/auth.module.js';
import { LoginAttempts } from '../dist/modules/auth/port/login-attempts.port.js';
import { SessionStore } from '../dist/modules/auth/port/session-store.port.js';
import { InMemoryLoginAttempts } from '../dist/modules/auth/repository/in-memory-login-attempts.repository.js';
import { UserStore } from '../dist/modules/auth/port/user-store.port.js';
import { WorkspaceStore } from '../dist/modules/workspace/port/workspace-store.port.js';
import { InMemoryWorkspaceStore } from '../dist/modules/workspace/repository/in-memory-workspace-store.repository.js';
import { WorkspaceModule } from '../dist/modules/workspace/workspace.module.js';
import { InMemorySessionStore } from '../dist/modules/auth/repository/in-memory-session-store.repository.js';
import { InMemoryUserStore } from '../dist/modules/auth/repository/in-memory-user-store.repository.js';
import { EventsModule } from '../dist/modules/events/events.module.js';
import { FakeLineGateways } from '../dist/modules/line/gateway/fake-line-gateways.gateway.js';
import { LineModule } from '../dist/modules/line/line.module.js';
import { LineAccountStore } from '../dist/modules/line/port/line-account-store.port.js';
import { LineGateways } from '../dist/modules/line/port/line-gateways.port.js';
import { InMemoryLineAccountStore } from '../dist/modules/line/repository/in-memory-line-account-store.repository.js';
import { AccountRegistry } from '../dist/modules/line/service/account-registry.service.js';
import { ResolveSenderService } from '../dist/modules/line/service/resolve-sender.service.js';
import { OaChannelStore } from '../dist/modules/oa/port/oa-channel-store.port.js';
import { InMemoryOaChannelStore } from '../dist/modules/oa/repository/in-memory-oa-channel-store.repository.js';
import { FakeOaGateway } from '../dist/modules/oa/gateway/fake-oa.gateway.js';
import { OaModule } from '../dist/modules/oa/oa.module.js';
import { AcknowledgementLog } from '../dist/modules/oa/port/acknowledgement-log.port.js';
import { OaMessenger } from '../dist/modules/oa/port/oa-messenger.port.js';
import { InMemoryAcknowledgementLog } from '../dist/modules/oa/repository/in-memory-acknowledgement-log.repository.js';
import { SessionLog } from '../dist/modules/line/port/session-log.port.js';
import { InMemorySessionLog } from '../dist/modules/line/repository/in-memory-session-log.repository.js';
import { SendLineMessageService } from '../dist/modules/line/service/send-line-message.service.js';
import { VerifyLineSessionService } from '../dist/modules/line/service/verify-line-session.service.js';
import { LineModuleGateway } from '../dist/modules/schedule/gateway/line-module.gateway.js';
import { DeliveryJournal } from '../dist/modules/schedule/port/delivery-journal.port.js';
import { ScheduleRepository } from '../dist/modules/schedule/port/schedule-repository.port.js';
import { InMemoryDeliveryJournal } from '../dist/modules/schedule/repository/in-memory-delivery-journal.repository.js';
import { InMemoryScheduleRepository } from '../dist/modules/schedule/repository/in-memory-schedule.repository.js';
import { ScheduleModule } from '../dist/modules/schedule/schedule.module.js';
import { DispatchService } from '../dist/modules/schedule/service/dispatch-deliveries.service.js';
import { AppConfig } from '../dist/shared/config/app-config.js';
import { Clock, SystemClock } from '../dist/shared/clock/clock.js';
import { ConfigModule } from '../dist/shared/config/config.module.js';
import { ChangeFeed } from '../dist/shared/events/change-feed.js';

export { BeforeSendError } from '../dist/modules/line/model/line.errors.js';

export const group = (n) => 'c' + String(n).padStart(32, '0');

/**
 * The schedule module's send path for team 1, whose one LINE account (id 1, fake) is connected: instant sends, no
 * pause. `accounts` / `gateways` add more accounts.
 */
export function setup({
  schedules = new InMemoryScheduleRepository(),
  journal = new InMemoryDeliveryJournal(),
} = {}) {
  const events = new ChangeFeed();
  const accounts = new InMemoryLineAccountStore();
  void accounts.create(1, null, 3); // stored at once (the promise only reports it)
  const gateways = new FakeLineGateways({ sendDelayMs: 0 });
  const registry = new AccountRegistry(
    accounts,
    gateways,
    new InMemorySessionLog(),
    new SystemClock(),
    events,
  );
  // `line.verifyError` / `line.sendError(groupId)` decide failures.
  const line = gateways.for(1);
  line.connect();
  const messenger = new LineModuleGateway(
    new ResolveSenderService(accounts),
    new VerifyLineSessionService(registry),
    new SendLineMessageService(registry),
  );
  const dispatch = new DispatchService(messenger, journal, events);
  dispatch.pauseMs = 0;
  return { line, gateways, accounts, registry, messenger, events, schedules, journal, dispatch };
}

export const input = (over = {}) => ({
  name: 'รอบเช้า',
  kind: 'weekly',
  date: null,
  time: '08:00',
  days: [1, 2, 3, 4, 5],
  enabled: true,
  targets: [1, 2, 3].map((n) => ({
    groupId: group(n),
    groupName: 'เขต ' + n,
    message: 'เคส {เลขที่} ถึง {กลุ่ม} รอบ {รอบ} {เวลา}',
  })),
  lineAccountId: null,
  ...over,
});

export const run = async (dispatch, claims) => {
  const r = await dispatch.deliver(claims);
  await r.done;
  return r;
};

/** Polls until `check` is true (async work started by a request), failing after `ms`. */
export async function until(check, ms = 5000) {
  const end = Date.now() + ms;
  while (!(await check())) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 20));
  }
}

/** Collects the change feed's events (pings left out). */
export function recorder(events = new ChangeFeed(), workspaceId = 1) {
  const seen = [];
  const sub = events.stream(workspaceId).subscribe((e) => {
    if (e.type !== 'ping') seen.push(e.type);
  });
  return { events, seen, stop: () => sub.unsubscribe() };
}

const config = (databaseUrl, secretKey = true) =>
  new AppConfig(
    databaseUrl ?? 'postgres://unused',
    0,
    '/nonexistent',
    mkdtempSync(join(tmpdir(), 'linejs-autosend-test-')),
    'sdk',
    true,
    5,
    {},
    false,
    undefined,
    3,
    secretKey ? randomBytes(32) : null,
  );

/**
 * The app on a random loopback port with only LINE faked (fast QR → PIN steps, no pause between groups).
 * `databaseUrl` given: the whole AppModule on that PostgreSQL. Omitted: the feature modules with in-memory
 * repositories, so the HTTP contract is checked on every run without a database.
 */
export async function startApi(
  databaseUrl,
  { oaSecret = null, anonymous = false, workspace = !anonymous, secretKey = true } = {},
) {
  const gateways = new FakeLineGateways({ stepMs: 5, sendDelayMs: 0 });
  const oa = new FakeOaGateway();
  // Real time, moved forward by hand when a test needs a session to expire.
  const clock = {
    offset: 0,
    now() {
      return new Date(Date.now() + this.offset);
    },
    advance(ms) {
      this.offset += ms;
    },
  };
  const users = new InMemoryUserStore();
  const rounds = new InMemoryScheduleRepository();
  let builder = databaseUrl
    ? Test.createTestingModule({ imports: [AppModule] })
    : Test.createTestingModule({
        imports: [
          ConfigModule,
          AuthModule,
          WorkspaceModule,
          EventsModule,
          LineModule,
          ScheduleModule,
          OaModule,
        ],
        providers: httpProviders,
      })
        .overrideProvider(ScheduleRepository)
        .useValue(rounds)
        .overrideProvider(LineAccountStore)
        .useValue(new InMemoryLineAccountStore((id) => rounds.usesAccount(id)))
        .overrideProvider(OaChannelStore)
        .useValue(new InMemoryOaChannelStore())
        .overrideProvider(DeliveryJournal)
        .useValue(new InMemoryDeliveryJournal())
        .overrideProvider(SessionLog)
        .useValue(new InMemorySessionLog())
        .overrideProvider(AcknowledgementLog)
        .useValue(new InMemoryAcknowledgementLog())
        .overrideProvider(UserStore)
        .useValue(users)
        .overrideProvider(SessionStore)
        .useValue(new InMemorySessionStore(users))
        .overrideProvider(LoginAttempts)
        .useValue(new InMemoryLoginAttempts())
        .overrideProvider(WorkspaceStore)
        .useValue(new InMemoryWorkspaceStore(users));
  builder = builder
    .overrideProvider(AppConfig)
    .useValue(config(databaseUrl, secretKey))
    .overrideProvider(LineGateways)
    .useValue(gateways)
    .overrideProvider(OaMessenger)
    .useValue(oa)
    .overrideProvider(Clock)
    .useValue(clock);
  const app = (await builder.compile()).createNestApplication({ logger: false, rawBody: true });
  app.get(DispatchService).pauseMs = 0;
  await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${app.getHttpServer().address().port}`;
  /** Signs a user up (or in, when the e-mail already has an account) and returns their session cookie. */
  const sessionOf = async (email, password = 'owner-password') => {
    const post = (path) =>
      fetch(base + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
    let res = await post('/api/auth/signup');
    if (res.status === 409) res = await post('/api/auth/login');
    return (res.headers.get('set-cookie') ?? '').split(';')[0];
  };
  /** Requests with one user's cookie. */
  const clientOf = (cookieOf) => {
    const send =
      (method) =>
      (path, body, headers = {}) => {
        const cookie = cookieOf();
        return fetch(base + path, {
          method,
          headers: {
            ...(cookie ? { cookie } : {}),
            ...(body === undefined ? {} : { 'content-type': 'application/json' }),
            ...headers,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      };
    return {
      get: (path, headers) => send('GET')(path, undefined, headers),
      post: send('POST'),
      put: send('PUT'),
      del: send('DELETE'),
    };
  };
  // Signed in as the owner of one team unless `anonymous`: every request below carries the session cookie.
  let cookie = '';
  let ws = null;
  let account = null;
  let channel = null;
  const owner = clientOf(() => cookie);
  const signIn = async () => {
    cookie = await sessionOf('owner@example.com');
    if (!workspace) return;
    ws = (await (await owner.post('/api/workspaces', { name: 'ทีมทดสอบ' })).json()).id;
    account = (await (await owner.post(`/api/w/${ws}/line/accounts`, {})).json()).id;
    if (oaSecret) {
      const settings = { name: 'OA ทดสอบ', channelSecret: oaSecret, accessToken: 'test-access-token' };
      channel = (await (await owner.put(`/api/w/${ws}/oa`, settings)).json()).channel.id;
    }
  };
  if (!anonymous) await signIn();
  const api = {
    gateways,
    /** The fake LINE behind the team's first account. */
    get line() {
      return gateways.for(account ?? 1);
    },
    oa,
    clock,
    get cookie() {
      return cookie;
    },
    app,
    base,
    ...owner,
    /** The owner's team. */
    get ws() {
      return ws;
    },
    /** The team's first LINE account. */
    get account() {
      return account;
    },
    /** The team's OA (when started with `oaSecret`). */
    get channel() {
      return channel;
    },
    /** A path inside a team's API (the owner's team unless another id is given). */
    w: (path = '', id = ws) => `/api/w/${id}${path}`,
    /** A path of one of the team's LINE accounts (its first unless another id is given). */
    a: (path = '', id = account) => `/api/w/${ws}/line/accounts/${id}${path}`,
    /** Another person, signed up (or logged in) with their own cookie. */
    async user(email) {
      const theirs = await sessionOf(email);
      return { email, cookie: theirs, ...clientOf(() => theirs) };
    },
    /** Empties the database and disconnects the fake account (PostgreSQL mode, between tests). */
    async reset() {
      // Log out first (that may record "disconnected"), then empty every table.
      await api.post(api.a('/logout'));
      api.line.cancelLogin();
      api.line.cancelLogin();
      api.line.verifyError = null;
      await app
        .get(DataSource)
        .query(
          'TRUNCATE login_attempts, deliveries, schedule_targets, schedules, session_events, case_acknowledgements, line_oa_channels, line_accounts, workspace_invitations, workspace_members, workspaces, user_sessions, users RESTART IDENTITY',
        );
      clock.offset = 0;
      if (!anonymous) await signIn();
      oa.replies.length = 0;
      oa.names.clear();
      oa.replyError = null;
      oa.nameError = null;
    },
    async connect(id = account) {
      await api.post(api.a('/login', id));
      await until(async () => (await (await api.get(api.a('/login', id))).json()).step === 'done');
    },
    /** Opens the event stream, runs `work`, and returns the first event of `type`. */
    async events(work, type) {
      const controller = new AbortController();
      const res = await fetch(base + api.w('/events'), { signal: controller.signal, headers: { cookie } });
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
