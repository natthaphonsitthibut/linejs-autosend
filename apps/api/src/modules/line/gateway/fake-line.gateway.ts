import type { Account, Group, LoginState } from '#modules/line/model/account.js';
import { readFileSync } from 'node:fs';
import { BeforeSendError, SendUnconfirmed, SessionError } from '#modules/line/model/line.errors.js';
import type { SessionErrorKind } from '#modules/line/model/session.js';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';

export interface FakeLineOptions {
  /** Time per QR → PIN → done step of the fake login. */
  stepMs?: number;
  /** How long one send takes. */
  sendDelayMs?: number;
  /**
   * A JSON file read on every session check and send: { "verify": "logged-out" | "revoked" | "network" | "unknown" }
   * makes the check fail that way; { "send": "unconfirmed" } makes sends go out without LINE's receipt (outcome
   * unknown). No file = everything works. Lets browser journeys steer the fake account (LINE_FAKE=1 only).
   */
  controlFile?: string;
}

/**
 * Stand-in for LINE (LINE_FAKE=1 and tests): same contract, no network. Tests steer failures through
 * `verifyError` and `sendError(groupId)`; `sent` lists what may have reached the groups.
 */
export class FakeLineGateway extends LineGateway {
  private state: LoginState = { step: 'idle' };
  private name: string | null = null;
  private timers: NodeJS.Timeout[] = [];
  private count = 0;
  private readonly stepMs: number;
  private readonly sendDelayMs: number;
  private readonly controlFile: string | undefined;
  /** How many session checks reached the fake. */
  verifyCalls = 0;
  readonly sent: { groupId: string; text: string }[] = [];
  /** When set, the session check fails with it. */
  verifyError: Error | null = null;
  /** Decides per group whether a send fails: BeforeSendError = not sent, any other error = outcome unknown. */
  sendError: (groupId: string) => Error | null = () => null;

  constructor({ stepMs = 1500, sendDelayMs = 200, controlFile }: FakeLineOptions = {}) {
    super();
    this.stepMs = stepMs;
    this.sendDelayMs = sendDelayMs;
    this.controlFile = controlFile;
  }

  /** Connects at once, skipping the QR and PIN steps. */
  connect(name = 'บัญชีทดสอบ') {
    this.name = name;
    this.state = { step: 'idle' };
  }

  async account(): Promise<Account> {
    return { loggedIn: this.name !== null, displayName: this.name, pictureUrl: null };
  }
  loginState() {
    return this.state;
  }
  startLogin(): LoginState {
    if (['starting', 'scan', 'pin'].includes(this.state.step)) return this.state;
    this.state = { step: 'starting' };
    const expiresAt = new Date(Date.now() + 180_000).toISOString();
    const grid = Array.from({ length: 25 }, (_, y) =>
      Array.from(
        { length: 25 },
        (_, x) => (x * 7 + y * 13) % 5 === 0 || ((x < 7 || x > 17) && (y < 7 || y > 17)),
      ),
    );
    this.later(1, () => {
      this.state = { step: 'scan', qr: grid, url: 'https://line.me/R/au/lgn/sq/fake', expiresAt };
    });
    this.later(3, () => {
      this.state = { step: 'pin', pin: '123456', expiresAt };
    });
    this.later(5, () => {
      this.name = 'บัญชีทดสอบ';
      this.state = { step: 'done', displayName: this.name };
    });
    return this.state;
  }
  cancelLogin() {
    this.timers.forEach(clearTimeout);
    this.state = ['starting', 'scan', 'pin'].includes(this.state.step)
      ? { step: 'failed', reason: 'ยกเลิกการเชื่อมต่อแล้ว' }
      : { step: 'idle' };
  }
  async logout() {
    this.name = null;
    this.state = { step: 'idle' };
  }
  async groups(): Promise<Group[]> {
    if (!this.name) throw new Error('not logged in');
    return Array.from({ length: 14 }, (_, i) => ({
      id: 'c' + String(i + 1).padStart(32, 'f'),
      name: `กลุ่มทดสอบ เขต ${String(i + 1).padStart(2, '0')}`,
    }));
  }
  async verify() {
    this.verifyCalls++;
    if (this.verifyError) throw this.verifyError;
    const controlled = this.controlled();
    if (controlled) throw new SessionError(controlled, 'simulated by the fake LINE account');
    if (!this.name) throw new SessionError('logged-out', 'not authenticated');
  }
  private control(): { verify?: unknown; send?: unknown } {
    if (!this.controlFile) return {};
    try {
      return JSON.parse(readFileSync(this.controlFile, 'utf8')) as { verify?: unknown; send?: unknown };
    } catch {
      return {};
    }
  }
  private controlled(): SessionErrorKind | null {
    const { verify } = this.control();
    return verify === 'logged-out' || verify === 'revoked' || verify === 'network' || verify === 'unknown'
      ? verify
      : null;
  }
  async send(groupId: string, text: string) {
    if (this.sendDelayMs) await new Promise((r) => setTimeout(r, this.sendDelayMs));
    const error =
      this.sendError(groupId) ??
      (this.control().send === 'unconfirmed' ? new SendUnconfirmed('receipt', 'to: missing') : null);
    if (error instanceof BeforeSendError) throw error;
    this.sent.push({ groupId, text });
    if (error) throw error;
    return `fake-${++this.count}`;
  }
  private later(step: number, work: () => void) {
    this.timers.push(setTimeout(work, step * this.stepMs));
  }
}
