import { OnApplicationShutdown } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { chmod, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { Client } from '@evex-dev/linejs';
import { BaseClient } from '@evex-dev/linejs/base';
import type { BaseStorage } from '@evex-dev/linejs/storage';
import { encode } from 'uqr';
import { type Account, type Group, isGroupId, type LoginState } from '#modules/line/model/account.js';
import {
  BeforeSendError,
  LineCallTimeout,
  SendUnconfirmed,
  SessionError,
} from '#modules/line/model/line.errors.js';
import { loginFailureReason, readSentMessage, sessionKindOf } from '#modules/line/model/linejs-failure.js';
import { safeDetail } from '#modules/line/model/session.js';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';
import {
  LineSdk,
  type SdkClient,
  type SdkLoginEvents,
  type SdkProfile,
} from '#modules/line/port/line-sdk.port.js';

/** What LINEJS said: `TYPE: message (cause code)`, the same shape the CLI prints as `CODE: message`. */
function said(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const e = error as Error & { type?: unknown; cause?: unknown };
  const type = typeof e.type === 'string' && e.type ? e.type : e.name;
  const cause = e.cause as { code?: unknown } | undefined;
  const code = typeof cause?.code === 'string' ? ` (${cause.code})` : '';
  return `${type}: ${e.message}${code}`;
}

/** Turns a QR URL into the module grid the console draws (the code only; the console adds the quiet zone). */
export function qrGridOf(url: string): boolean[][] {
  return encode(url, { border: 0 }).data;
}

/**
 * LINE reached through the LINEJS SDK inside this server: one client held for the saved session, calls to LINE one
 * at a time with a deadline each. Same contract as the CLI adapter (LINE_DRIVER=cli falls back to it).
 */
export class LinejsSdkGateway extends LineGateway implements OnApplicationShutdown {
  private queue: Promise<unknown> = Promise.resolve();
  private current: Promise<SdkClient | null> | null = null;
  private login: { state: LoginState; abort?: AbortController; timer?: NodeJS.Timeout } = {
    state: { step: 'idle' },
  };
  private readonly callTimeoutMs: number;
  private readonly loginTimeoutMs: number;

  constructor(
    private readonly sdk: LineSdk,
    options: { callTimeoutMs?: number; loginTimeoutMs?: number } = {},
  ) {
    super();
    this.callTimeoutMs = options.callTimeoutMs ?? 30_000;
    this.loginTimeoutMs = options.loginTimeoutMs ?? 180_000;
  }

  /** The saved session's client, restored once. A failed restore counts as no session (and is tried again). */
  private client(): Promise<SdkClient | null> {
    this.current ??= this.sdk.restore().catch(() => {
      this.current = null;
      return null;
    });
    return this.current;
  }

  /** One call to LINE at a time (LINEJS keeps a request counter), each with its own deadline. */
  private call<T>(work: () => Promise<T>): Promise<T> {
    const timed = () =>
      new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new LineCallTimeout());
        }, this.callTimeoutMs);
        work()
          .then(resolve, reject)
          .finally(() => {
            clearTimeout(timer);
          });
      });
    const next = this.queue.then(timed, timed);
    this.queue = next.catch(() => undefined);
    return next;
  }

  async account(): Promise<Account> {
    const profile = (await this.client())?.profile;
    if (!profile) return { loggedIn: false, displayName: null, pictureUrl: null };
    const path = profile.picturePath;
    const plain = path && /^\/[\w-][\w\-./]*$/.test(path) && !path.includes('..');
    return {
      loggedIn: true,
      displayName: profile.displayName || null,
      pictureUrl: plain ? `https://profile.line-scdn.net${path}/preview` : null,
    };
  }

  loginState() {
    return this.login.state;
  }

  startLogin(): LoginState {
    if (this.login.abort) return this.login.state;
    const abort = new AbortController();
    const expiresAt = new Date(Date.now() + this.loginTimeoutMs).toISOString();
    this.login = { state: { step: 'starting' }, abort };
    this.login.timer = setTimeout(() => {
      this.stopLogin('คิวอาร์โค้ดหมดอายุ โปรดเริ่มเชื่อมต่อใหม่อีกครั้ง');
    }, this.loginTimeoutMs);
    this.login.timer.unref();
    const live = () => this.login.abort === abort && !abort.signal.aborted;
    this.sdk
      .login(
        {
          qr: (url) => {
            if (live()) this.login.state = { step: 'scan', qr: qrGridOf(url), url, expiresAt };
          },
          pin: (pin) => {
            if (live()) this.login.state = { step: 'pin', pin, expiresAt };
          },
        },
        abort.signal,
      )
      .then(
        (client) => {
          if (!live()) {
            client.close();
            return;
          }
          const before = this.current;
          this.current = Promise.resolve(client);
          void before?.then((old) => old?.close());
          this.finishLogin({ step: 'done', displayName: client.profile?.displayName ?? null });
        },
        (error: unknown) => {
          if (!live()) return;
          const e = error instanceof Error ? (error as Error & { type?: unknown }) : null;
          const code = typeof e?.type === 'string' ? e.type : (e?.name ?? null);
          this.finishLogin({ step: 'failed', reason: loginFailureReason(code, e?.message ?? null) });
        },
      );
    return this.login.state;
  }
  private finishLogin(state: LoginState) {
    clearTimeout(this.login.timer);
    this.login = { state };
  }

  /** Stops a login in progress, or clears a finished one so the console stops showing it. */
  cancelLogin() {
    if (this.login.abort) this.stopLogin('ยกเลิกการเชื่อมต่อแล้ว');
    else this.login = { state: { step: 'idle' } };
  }
  private stopLogin(reason: string) {
    if (!this.login.abort) return;
    this.login.abort.abort();
    this.finishLogin({ step: 'failed', reason });
  }

  async logout() {
    await this.call(async () => {
      const client = await this.client();
      await this.sdk.forget();
      client?.close();
      this.current = Promise.resolve(null);
    }).catch(() => undefined);
    this.login = { state: { step: 'idle' } };
  }

  async groups(): Promise<Group[]> {
    const client = await this.client();
    if (!client) throw new BeforeSendError('no session');
    const chats = await this.call(() => client.chats());
    return chats
      .flatMap((c) =>
        isGroupId(c.mid) ? [{ id: c.mid, name: typeof c.name === 'string' && c.name ? c.name : c.mid }] : [],
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'th'));
  }

  async verify() {
    const client = await this.client();
    if (!client) throw new SessionError('logged-out', 'not authenticated');
    try {
      await this.call(() => client.getProfile());
    } catch (error) {
      const timedOut = error instanceof LineCallTimeout;
      const text = timedOut ? 'timed out' : said(error);
      throw new SessionError(sessionKindOf(text, timedOut), safeDetail(text));
    }
  }

  async send(groupId: string, text: string) {
    if (!isGroupId(groupId) || !text) throw new BeforeSendError('input');
    const client = await this.client();
    if (!client) throw new BeforeSendError('no session');
    // From here on LINE may have the message, so any failure means the outcome is unknown.
    let reply: unknown;
    try {
      reply = await this.call(() => client.sendText(groupId, text));
    } catch (error) {
      if (error instanceof LineCallTimeout) throw new SendUnconfirmed('timeout');
      throw new SendUnconfirmed('exit', safeDetail(said(error)));
    }
    const sent = readSentMessage(reply, groupId);
    if ('problems' in sent) throw new SendUnconfirmed('receipt', sent.problems.join(' · '));
    return sent.id;
  }

  /** A login in progress is stopped with the server. */
  onApplicationShutdown() {
    this.stopLogin('ระบบปิดการทำงาน');
  }
}

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
interface ProfileData {
  [key: string]: unknown;
  version: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  device: string;
  authToken?: string | undefined;
  storage: Record<string, unknown>;
  profile?: unknown;
  account?: Record<string, unknown>;
}

/**
 * The session file, in the LINEJS CLI's format (`authToken`, `storage` with E2EE keys, refresh token and request
 * counters, the cached `profile`), so LINE_DRIVER can switch between the SDK and the CLI without a new login.
 * Owner-only (0600), written whole through a temporary file. A fresh file is written only once `keep()` is called.
 */
function profileFile(path: string, data: ProfileData, kept: boolean) {
  let chain: Promise<void> = Promise.resolve();
  const save = (): Promise<void> => {
    if (!kept) return Promise.resolve();
    data.updatedAt = new Date().toISOString();
    const snapshot = JSON.stringify(data, null, '\t') + '\n';
    const run = chain.then(async () => {
      const dir = dirname(path);
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const temporary = join(dir, `.${data.name}.${process.pid}.${randomUUID()}.tmp`);
      await writeFile(temporary, snapshot, { encoding: 'utf8', mode: 0o600 });
      await rename(temporary, path);
      await chmod(path, 0o600);
    });
    chain = run.catch(() => undefined);
    return run;
  };
  return {
    path,
    data,
    get authToken() {
      return data.authToken;
    },
    getStorage: (key: string) => data.storage[key],
    setStorage(key: string, value: unknown) {
      data.storage[key] = value;
      return save();
    },
    deleteStorage(key: string) {
      data.storage = Object.fromEntries(Object.entries(data.storage).filter(([k]) => k !== key));
      return save();
    },
    clearStorage() {
      data.storage = {};
      return save();
    },
    setAuthToken(token: string) {
      data.authToken = token;
      return save();
    },
    /** Caches the profile LINE returned, like the CLI does after a check. */
    setProfile(profile: unknown) {
      const p = toJson(profile) as Record<string, Json> | null;
      data.profile = p;
      data['profileUpdatedAt'] = new Date().toISOString();
      if (p && typeof p['mid'] === 'string')
        data.account = { ...data.account, mid: p['mid'], displayName: p['displayName'] ?? '' };
      return save();
    },
    /** Writes a fresh session for the first time (after a successful login). */
    keep(method: string) {
      kept = true;
      data['login'] = { method, at: new Date().toISOString() };
      return save();
    },
    /** Waits for every write so far. */
    flush: () => chain,
  };
}
export type ProfileFile = ReturnType<typeof profileFile>;

/** The saved session file, or null when there is none. */
export async function openProfileFile(path: string): Promise<ProfileFile | null> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if ((error as { code?: unknown }).code === 'ENOENT') return null;
    throw error;
  }
  const raw = JSON.parse(text) as Partial<ProfileData>;
  const now = new Date().toISOString();
  const storage = raw.storage && typeof raw.storage === 'object' ? raw.storage : {};
  return profileFile(
    path,
    {
      ...raw,
      version: typeof raw.version === 'number' ? raw.version : 1,
      name: typeof raw.name === 'string' ? raw.name : basename(path, '.json'),
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
      device: typeof raw.device === 'string' ? raw.device : 'ANDROIDSECONDARY',
      authToken: typeof raw.authToken === 'string' ? raw.authToken : undefined,
      storage,
    },
    true,
  );
}
/** A new session, kept in memory until the login succeeds. */
function freshProfileFile(path: string): ProfileFile {
  const now = new Date().toISOString();
  const data = { version: 1, name: basename(path, '.json'), createdAt: now, updatedAt: now };
  return profileFile(path, { ...data, device: 'ANDROIDSECONDARY', storage: {} }, false);
}
/** LINE data as plain JSON (bigints as text), the way the CLI caches it. */
function toJson(value: unknown): Json {
  return JSON.parse(
    JSON.stringify(value ?? null, (_k, v: unknown) => (typeof v === 'bigint' ? v.toString() : v)),
  ) as Json;
}

/** LINEJS storage kept inside the session file (LINEJS reads it through these five methods only). */
function profileStorage(
  file: ProfileFile,
): Pick<BaseStorage, 'set' | 'get' | 'delete' | 'clear' | 'migrate'> {
  return {
    set: (key: string, value: unknown) => file.setStorage(key, value),
    get: (key: string) => Promise.resolve(file.getStorage(key) as never),
    delete: (key: string) => file.deleteStorage(key),
    clear: () => file.clearStorage(),
    async migrate(storage: BaseStorage) {
      for (const [key, value] of Object.entries(file.data.storage)) await storage.set(key, value as never);
    },
  };
}

/**
 * LINEJS client settings. `legy.encrypted: false`: QR-login tokens are JWTs, for which LINEJS would route Talk calls
 * through LINE's encrypted gateway, which answers 404 to every request; the plain endpoint works.
 */
export function baseOptions(storage: object, device: string) {
  return { device, storage, legy: { encrypted: false } } as const;
}
const requestTimeoutMs = 15_000;

function makeBase(file: ProfileFile) {
  const base = new BaseClient(
    baseOptions(profileStorage(file), file.data.device) as ConstructorParameters<typeof BaseClient>[0],
  );
  base.config.timeout = requestTimeoutMs;
  base.config.longTimeout = Math.max(base.config.longTimeout, requestTimeoutMs);
  // LINEJS renews the access token itself: keep the new one so the next start still works.
  base.on('update:authtoken', (token) => {
    base.authToken = token;
    if (file.authToken !== token) void file.setAuthToken(token).catch(() => undefined);
  });
  return base;
}
const readProfile = (p: unknown): SdkProfile | undefined => {
  const r = p && typeof p === 'object' ? (p as Record<string, unknown>) : null;
  if (!r || typeof r['mid'] !== 'string') return undefined;
  return {
    mid: r['mid'],
    displayName: typeof r['displayName'] === 'string' ? r['displayName'] : '',
    picturePath: typeof r['picturePath'] === 'string' ? r['picturePath'] : undefined,
  };
};
function wrap(base: BaseClient, file: ProfileFile): SdkClient {
  return {
    get profile() {
      return readProfile(base.profile);
    },
    async getProfile() {
      const profile = await base.talk.getProfile();
      base.profile = profile;
      await file.setProfile(profile).catch(() => undefined);
      return readProfile(profile) ?? { mid: '', displayName: '' };
    },
    async chats() {
      return (await new Client(base).fetchJoinedChats()).map((c) => ({ mid: c.mid, name: c.name }));
    },
    sendText(to, text) {
      return base.talk.sendMessage({ to, text, e2ee: true });
    },
    close() {
      base.disabled = true;
    },
  };
}

/** The real LINEJS, over the session file at `path`. */
export class LinejsSdk extends LineSdk {
  constructor(private readonly path: string) {
    super();
  }

  async restore(): Promise<SdkClient | null> {
    const file = await openProfileFile(this.path);
    if (!file?.authToken) return null;
    const base = makeBase(file);
    const cached = file.data.profile ?? file.data.account;
    if (readProfile(cached)) base.profile = cached as NonNullable<typeof base.profile>;
    await base.loginProcess.login({ authToken: file.authToken, skipCheck: true });
    return wrap(base, file);
  }

  async login(on: SdkLoginEvents, signal: AbortSignal): Promise<SdkClient> {
    const file = freshProfileFile(this.path);
    const base = makeBase(file);
    base.on('qrcall', (url) => {
      on.qr(url);
    });
    base.on('pincall', (pin) => {
      on.pin(pin);
    });
    signal.addEventListener('abort', () => {
      base.disabled = true;
    });
    await base.loginProcess.login({ qr: true });
    if (signal.aborted) throw new Error('login cancelled');
    file.data.authToken = base.authToken;
    if (base.profile) await file.setProfile(base.profile);
    await file.keep('qr');
    await file.flush();
    return wrap(base, file);
  }

  async forget() {
    await rm(this.path, { force: true });
  }
}
