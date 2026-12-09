import { OnApplicationShutdown } from '@nestjs/common';
import { ChildProcess, execFile, spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { z } from 'zod';
import { type Account, type Group, isGroupId, type LoginState } from '#modules/line/model/account.js';
import { BeforeSendError, SendUnconfirmed, SessionError } from '#modules/line/model/line.errors.js';
import { safeDetail, type SessionErrorKind } from '#modules/line/model/session.js';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';

export type Invoke = (args: string[]) => Promise<unknown>;
export type Spawn = (args: string[]) => ChildProcess;

/** The pinned LINEJS CLI inside node_modules (resolved from this module, so it works from any cwd). */
export const cliPath = () => fileURLToPath(import.meta.resolve('@evex-dev/linejs-cli/dist/line.mjs'));
/** The CLI process gets only HOME and PATH. Its output carries session data, so it is parsed here and never logged. */
export interface CliEnv {
  HOME?: string | undefined;
  PATH?: string | undefined;
}
const childEnv = (env: CliEnv) => ({ ...env, LINEJS_NONINTERACTIVE: '1', NO_COLOR: '1' });
/**
 * Global CLI flags. `--no-legy-encrypted`: for QR-login (JWT) tokens LINEJS routes Talk calls through LINE's
 * encrypted gateway, which currently answers 404 to every request (login then fails at getProfile). The plain
 * endpoint works, so force it.
 */
export const cliArgs = (profile: string) => [
  '--profile',
  profile,
  '--json',
  '--no-color',
  '--timeout',
  '15000',
  '--no-legy-encrypted',
];
const base = cliArgs;

export function cliInvoke(profile: string, env: CliEnv): Invoke {
  return async (args) => {
    const { stdout } = await promisify(execFile)(process.execPath, [cliPath(), ...base(profile), ...args], {
      timeout: 30_000,
      killSignal: 'SIGKILL',
      maxBuffer: 8 * 1024 * 1024,
      env: childEnv(env),
    });
    return JSON.parse(stdout) as unknown;
  };
}
export function cliSpawn(profile: string, env: CliEnv): Spawn {
  return (args) =>
    spawn(process.execPath, [cliPath(), ...base(profile), ...args], {
      env: childEnv(env),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
}
export const profilePath = (dataDir: string) => resolve(dataDir, 'line-session.json');

/** Reads the QR (ascii format), its URL and the PIN from what `auth login` writes to stderr so far. */
export function readLoginOutput(text: string): { qr?: boolean[][]; url?: string; pin?: string } {
  const lines = text.split('\n').map((l) => l.replace(/\r$/, ''));
  const result: { qr?: boolean[][]; url?: string; pin?: string } = {};
  lines.forEach((line, i) => {
    if (line.includes('Scan this URL with LINE')) {
      const url = lines.at(i + 1)?.trim();
      if (url?.startsWith('https://')) {
        result.url = url;
        let end = i - 1;
        while (end >= 0 && !lines[end]?.trim()) end--;
        let start = end;
        while (start >= 0 && /^[█ ]+$/.test(lines[start] ?? '') && lines[start]?.trim()) start--;
        const qr = qrGrid(lines.slice(start + 1, end + 1));
        if (qr) result.qr = qr;
        delete result.pin;
      }
    }
    if (line.includes('Enter this PIN in the LINE app')) {
      const pin = lines.at(i + 1)?.trim();
      if (pin && /^\d{4,8}$/.test(pin)) result.pin = pin;
    }
  });
  return result;
}
/** Module grid cropped to the code itself; the console adds its own quiet zone. */
function qrGrid(rows: string[]): boolean[][] | undefined {
  const width = Math.max(0, ...rows.map((r) => r.length));
  const grid = rows.map((r) =>
    Array.from({ length: Math.ceil(width / 2) }, (_, c) => r.slice(c * 2, c * 2 + 2) === '██'),
  );
  const filledRows = grid.map((row, y) => (row.includes(true) ? y : -1)).filter((y) => y >= 0);
  const cols = grid.flatMap((row) => row.map((on, x) => (on ? x : -1)).filter((x) => x >= 0));
  const top = filledRows.at(0);
  const bottom = filledRows.at(-1);
  if (top === undefined || bottom === undefined) return undefined;
  const [left, right] = [Math.min(...cols), Math.max(...cols)];
  return grid.slice(top, bottom + 1).map((row) => row.slice(left, right + 1));
}
/*
 * What the CLI prints, read leniently: a field of the wrong type counts as missing, never as a crash. Only the
 * fields used here are read; everything else in the CLI's output (tokens, phone, e-mail) is dropped on parse.
 */
const someText = z.string().optional().catch(undefined);
const flag = z.boolean().optional().catch(undefined);
const cliError = z.object({ error: z.object({ code: z.string(), message: someText }) });
const authStatus = z.object({ authenticated: flag, verified: flag, displayName: someText, mid: someText });
const profile = z.object({ picturePath: someText });
const chatList = z.object({
  chats: z.array(z.object({ mid: z.unknown(), name: z.unknown() })).catch([]),
});
const loginDone = z.object({ account: z.object({ displayName: someText }).catch({}) });
/** `to` is optional: LINE's reply to an E2EE group message leaves it out (seen with the real account, 9 Dec 2026). */
const sendReceipt = z.object({
  ok: z.literal(true),
  message: z.object({ id: z.string(), to: z.string().optional() }),
});
/** Parsed output, or null when it does not have the expected shape. */
const read = <S extends z.ZodType>(schema: S, value: unknown): z.output<S> | null => {
  const result = schema.safeParse(value);
  return result.success ? result.data : null;
};
/**
 * The CLI prints failures to stderr as one JSON line: {"error":{"code","message"}}. Returns a reason fit for the
 * owner's screen, with URLs and anything token-like removed (the QR URL and tokens are session data).
 */
export function loginFailure(stderr: string): string {
  const line = stderr
    .split('\n')
    .reverse()
    .find((l) => l.trim().startsWith('{"error"'));
  const error = read(cliError, line ? safeJson(line.trim()) : null)?.error;
  const code = error?.code ?? null;
  const message = (error?.message ?? '')
    .replace(/https?:\/\/\S+/g, '[url]')
    .replace(/[A-Za-z0-9+/=_.-]{32,}/g, '[…]')
    .slice(0, 300);
  if (!code) return 'เชื่อมต่อบัญชี LINE ไม่สำเร็จ โปรดลองอีกครั้ง';
  return 'เชื่อมต่อบัญชี LINE ไม่สำเร็จ (' + code + (message ? ': ' + message : '') + ')';
}

export class LinejsGateway extends LineGateway implements OnApplicationShutdown {
  private queue: Promise<unknown> = Promise.resolve();
  private login: {
    state: LoginState;
    child?: ChildProcess | undefined;
    timer?: NodeJS.Timeout;
    expiresAt?: string;
  } = {
    state: { step: 'idle' },
  };

  constructor(
    private readonly invoke: Invoke,
    private readonly spawnCli: Spawn,
    private readonly loginTimeoutMs = 180_000,
  ) {
    super();
  }

  /** One CLI process at a time: the profile file holds a request counter that concurrent runs would corrupt. */
  private serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Profile picture URL, read once per login from the CLI's cached profile (no LINE call). */
  private picture: { for: string; url: string | null } | null = null;
  private async pictureUrl(mid: string): Promise<string | null> {
    if (this.picture?.for === mid) return this.picture.url;
    let url: string | null = null;
    try {
      // Only the picture path is kept: the cached profile also holds phone and e-mail, which never leave here.
      const path = read(profile, await this.serial(() => this.invoke(['profile', 'get'])))?.picturePath;
      if (path && /^\/[\w-][\w\-./]*$/.test(path) && !path.includes('..'))
        url = `https://profile.line-scdn.net${path}/preview`;
    } catch {
      url = null;
    }
    this.picture = { for: mid, url };
    return url;
  }

  async account(): Promise<Account> {
    try {
      // Reads the saved profile only (no network, no counter), so it may run beside a login in progress.
      const status = read(authStatus, await this.invoke(['auth', 'status']));
      const name = status?.displayName ?? null;
      const loggedIn = status?.authenticated === true;
      const mid = status?.mid ?? '';
      return { loggedIn, displayName: name, pictureUrl: loggedIn && mid ? await this.pictureUrl(mid) : null };
    } catch {
      return { loggedIn: false, displayName: null, pictureUrl: null };
    }
  }

  loginState() {
    return this.login.state;
  }

  startLogin(): LoginState {
    if (this.login.child) return this.login.state;
    let stderr = '';
    let stdout = '';
    this.login = { state: { step: 'starting' } };
    void this.serial(
      () =>
        new Promise<void>((done) => {
          const child = this.spawnCli(['auth', 'login', '--qr-format', 'ascii', '--force']);
          this.login.child = child;
          // The console counts down to this; the login is stopped when it passes.
          this.login.expiresAt = new Date(Date.now() + this.loginTimeoutMs).toISOString();
          this.login.timer = setTimeout(() => {
            this.stopLogin('คิวอาร์โค้ดหมดอายุ โปรดเริ่มเชื่อมต่อใหม่อีกครั้ง');
          }, this.loginTimeoutMs);
          child.stderr?.setEncoding('utf8').on('data', (chunk: string) => {
            stderr = (stderr + chunk).slice(-200_000);
            const seen = readLoginOutput(stderr);
            const expiresAt =
              this.login.expiresAt ?? new Date(Date.now() + this.loginTimeoutMs).toISOString();
            if (seen.pin) this.login.state = { step: 'pin', pin: seen.pin, expiresAt };
            else if (seen.qr && seen.url)
              this.login.state = { step: 'scan', qr: seen.qr, url: seen.url, expiresAt };
          });
          child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
            stdout = (stdout + chunk).slice(-200_000);
          });
          child.on('close', (code) => {
            clearTimeout(this.login.timer);
            if (this.login.state.step !== 'failed') {
              if (code === 0) {
                this.login.state = {
                  step: 'done',
                  displayName: read(loginDone, safeJson(stdout))?.account.displayName ?? null,
                };
              } else {
                this.login.state = { step: 'failed', reason: loginFailure(stderr) };
              }
            }
            this.login.child = undefined;
            done();
          });
          child.on('error', () => {
            this.stopLogin('ไม่สามารถเริ่มการเชื่อมต่อ LINE ได้');
          });
        }),
    );
    return this.login.state;
  }

  /** Stops a login in progress, or clears a finished one so the console stops showing it. */
  cancelLogin() {
    if (this.login.child) this.stopLogin('ยกเลิกการเชื่อมต่อแล้ว');
    else this.login = { state: { step: 'idle' } };
  }
  private stopLogin(reason: string) {
    clearTimeout(this.login.timer);
    if (this.login.child) {
      this.login.state = { step: 'failed', reason };
      this.login.child.kill('SIGKILL');
    }
  }

  async logout() {
    await this.serial(() => this.invoke(['auth', 'logout', '--yes'])).catch(() => undefined);
    this.login = { state: { step: 'idle' } };
  }

  async groups(): Promise<Group[]> {
    const chats = read(chatList, await this.serial(() => this.invoke(['chats', 'list'])))?.chats ?? [];
    return chats
      .flatMap((c) =>
        isGroupId(c.mid) ? [{ id: c.mid, name: typeof c.name === 'string' && c.name ? c.name : c.mid }] : [],
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'th'));
  }

  async verify() {
    let status: z.output<typeof authStatus> | null;
    try {
      status = read(authStatus, await this.serial(() => this.invoke(['auth', 'status', '--verify'])));
    } catch (error) {
      throw sessionFailure(error);
    }
    if (status?.authenticated === false) throw new SessionError('logged-out', 'not authenticated');
    if (status?.verified !== true || status.authenticated !== true)
      throw new SessionError('unknown', 'session not verified');
  }

  async send(groupId: string, text: string) {
    if (!isGroupId(groupId) || !text) throw new BeforeSendError('input');
    // `--text=` keeps a message that starts with "-" from being read as an option.
    // From here on the command ran, so any failure means the message may have gone out (outcome unknown).
    let output: unknown;
    try {
      output = await this.serial(() => this.invoke(['chats', 'send', groupId, '--text=' + text]));
    } catch (error) {
      throw sendFailure(error);
    }
    const receipt = read(sendReceipt, output);
    if (!receipt?.message.id.trim() || (receipt.message.to !== undefined && receipt.message.to !== groupId))
      throw new SendUnconfirmed('receipt', receiptProblems(output, groupId));
    return receipt.message.id;
  }

  /** A login in progress is stopped with the server, so no CLI process outlives it. */
  onApplicationShutdown() {
    this.stopLogin('ระบบปิดการทำงาน');
  }
}
/**
 * Why `auth status --verify` failed, from what execFile rejected with (the CLI's stderr travels on the error).
 * Device logouts first: LINE reports them inside AUTH_FAILED too.
 */
export function sessionFailure(error: unknown): SessionError {
  const { failure, said } = cliSaid(error);
  const kind: SessionErrorKind = said.includes('NOT_AUTHORIZED_DEVICE')
    ? 'logged-out'
    : /status=40[13]\b|AUTH_FAILED|MUST_REFRESH|INVALID_TOKEN/.test(said)
      ? 'revoked'
      : failure?.signal === 'SIGKILL' ||
          /ETIMEDOUT|ENOTFOUND|ECONNRESET|ECONNREFUSED|EAI_AGAIN|fetch failed|timed out/i.test(said)
        ? 'network'
        : 'unknown';
  return new SessionError(kind, safeDetail(said));
}
/** What a failed CLI call said: its {"error"} line on stderr if any, else stderr or the error message. */
function cliSaid(error: unknown) {
  const failure = error instanceof Error ? (error as Error & { stderr?: unknown; signal?: unknown }) : null;
  const stderr = typeof failure?.stderr === 'string' ? failure.stderr : '';
  const errorLine = stderr
    .split('\n')
    .reverse()
    .find((l) => l.trim().startsWith('{"error"'));
  const cli = read(cliError, errorLine ? safeJson(errorLine.trim()) : null);
  const said = cli
    ? `${cli.error.code}: ${cli.error.message ?? ''}`
    : stderr.trim() || (failure?.message ?? '');
  return { failure, said };
}
/** Why `chats send` failed after it started. JSON.parse failing on stdout means the CLI printed something else. */
export function sendFailure(error: unknown): SendUnconfirmed {
  if (error instanceof SyntaxError) return new SendUnconfirmed('output');
  const { failure, said } = cliSaid(error);
  if (failure?.signal === 'SIGKILL') return new SendUnconfirmed('timeout');
  return new SendUnconfirmed('exit', safeDetail(said));
}
/** How the send output differs from a receipt for this group: field names and types only, never values. */
function receiptProblems(output: unknown, groupId: string): string {
  const fields = (v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  const top = fields(output);
  if (!top) return 'not an object';
  const problems: string[] = [];
  if (top['ok'] !== true)
    problems.push(
      'ok: ' + (top['ok'] === undefined ? 'missing' : top['ok'] === false ? 'false' : typeof top['ok']),
    );
  const message = fields(top['message']);
  if (!message) problems.push('message: missing (keys: ' + Object.keys(top).slice(0, 10).join(', ') + ')');
  else {
    const id = message['id'];
    if (typeof id !== 'string' || !id.trim())
      problems.push('id: ' + (id === undefined ? 'missing' : typeof id));
    const to = message['to'];
    if (to !== undefined && to !== groupId) problems.push('to: another chat');
  }
  return problems.join(' · ') || 'unreadable';
}
function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
