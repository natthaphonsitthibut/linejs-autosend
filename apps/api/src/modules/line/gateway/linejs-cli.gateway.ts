import { OnApplicationShutdown } from '@nestjs/common';
import { ChildProcess, execFile, spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { type Account, type Group, isGroupId, type LoginState } from '#modules/line/model/account.js';
import { BeforeSendError } from '#modules/line/model/line.errors.js';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';

export type Invoke = (args: string[]) => Promise<unknown>;
export type Spawn = (args: string[]) => ChildProcess;

/** The pinned LINEJS CLI inside node_modules (resolved from this module, so it works from any cwd). */
export const cliPath = () => fileURLToPath(import.meta.resolve('@evex-dev/linejs-cli/dist/line.mjs'));
/** The CLI process gets only HOME and PATH. Its output carries session data, so it is parsed here and never logged. */
export interface CliEnv {
  HOME?: string;
  PATH?: string;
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
        while (end >= 0 && !lines[end].trim()) end--;
        let start = end;
        while (start >= 0 && lines[start].trim() && /^[█ ]+$/.test(lines[start])) start--;
        result.qr = qrGrid(lines.slice(start + 1, end + 1));
        result.pin = undefined;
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
  if (!filledRows.length) return undefined;
  const [top, bottom, left, right] = [
    filledRows[0],
    filledRows[filledRows.length - 1],
    Math.min(...cols),
    Math.max(...cols),
  ];
  return grid.slice(top, bottom + 1).map((row) => row.slice(left, right + 1));
}
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}
/**
 * The CLI prints failures to stderr as one JSON line: {"error":{"code","message"}}. Returns a reason fit for the
 * owner's screen, with URLs and anything token-like removed (the QR URL and tokens are session data).
 */
export function loginFailure(stderr: string): string {
  const line = stderr
    .split('\n')
    .reverse()
    .find((l) => l.trim().startsWith('{"error"'));
  const error = record(record(line ? safeJson(line.trim()) : null).error);
  const code = typeof error.code === 'string' ? error.code : null;
  const message =
    typeof error.message === 'string'
      ? error.message
          .replace(/https?:\/\/\S+/g, '[url]')
          .replace(/[A-Za-z0-9+/=_.-]{32,}/g, '[…]')
          .slice(0, 300)
      : '';
  if (!code) return 'เชื่อมต่อบัญชี LINE ไม่สำเร็จ โปรดลองอีกครั้ง';
  return 'เชื่อมต่อบัญชี LINE ไม่สำเร็จ (' + code + (message ? ': ' + message : '') + ')';
}

export class LinejsGateway extends LineGateway implements OnApplicationShutdown {
  private queue: Promise<unknown> = Promise.resolve();
  private login: { state: LoginState; child?: ChildProcess; timer?: NodeJS.Timeout; expiresAt?: string } = {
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
      const profile = record(await this.serial(() => this.invoke(['profile', 'get'])));
      const path = typeof profile.picturePath === 'string' ? profile.picturePath : null;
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
      const status = record(await this.invoke(['auth', 'status']));
      const name = typeof status.displayName === 'string' ? status.displayName : null;
      const loggedIn = status.authenticated === true;
      const mid = typeof status.mid === 'string' ? status.mid : '';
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
                const account = record(record(safeJson(stdout)).account);
                this.login.state = {
                  step: 'done',
                  displayName: typeof account.displayName === 'string' ? account.displayName : null,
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
    const result = record(await this.serial(() => this.invoke(['chats', 'list'])));
    const chats = Array.isArray(result.chats) ? result.chats.map(record) : [];
    return chats
      .filter((c) => isGroupId(c.mid))
      .map((c) => ({
        id: c.mid as string,
        name: typeof c.name === 'string' && c.name ? c.name : (c.mid as string),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'th'));
  }

  async verify() {
    let status: Record<string, unknown>;
    try {
      status = record(await this.serial(() => this.invoke(['auth', 'status', '--verify'])));
    } catch {
      throw new BeforeSendError('session');
    }
    if (status.verified !== true || status.authenticated !== true) throw new BeforeSendError('session');
  }

  async send(groupId: string, text: string) {
    if (!isGroupId(groupId) || !text) throw new BeforeSendError('input');
    // `--text=` keeps a message that starts with "-" from being read as an option.
    const result = record(await this.serial(() => this.invoke(['chats', 'send', groupId, '--text=' + text])));
    const message = record(result.message);
    if (
      result.ok !== true ||
      message.to !== groupId ||
      typeof message.id !== 'string' ||
      !message.id.trim()
    ) {
      throw new Error('receipt');
    }
    return message.id;
  }

  /** A login in progress is stopped with the server, so no CLI process outlives it. */
  onApplicationShutdown() {
    this.stopLogin('ระบบปิดการทำงาน');
  }
}
function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
