import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { SessionError } from '#modules/line/model/line.errors.js';
import {
  describeEvents,
  type LostReason,
  lostReasons,
  type SessionEvent,
  type SessionEventView,
  type SessionState,
} from '#modules/line/model/session.js';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';
import { SessionLog } from '#modules/line/port/session-log.port.js';
import { Clock } from '#shared/clock/clock.js';
import { ChangeFeed } from '#shared/events/change-feed.js';

const unchecked: SessionState = { state: 'unchecked', checkedAt: null, since: null, reason: null };

/**
 * Checks the saved LINE session every 10 minutes (one getProfile call) and before every round, and keeps the log of
 * connections and drops: a passing check after anything else is "connected", a failing one (not the network) after
 * anything else is "lost", the owner ending it is "disconnected". Each change is recorded once.
 */
@Injectable()
export class SessionMonitor implements OnApplicationBootstrap, OnApplicationShutdown {
  static readonly everyMs = 10 * 60_000;
  private current: SessionState = unchecked;
  private timer?: NodeJS.Timeout;
  private running?: Promise<{ state: SessionState; error: SessionError | null }> | undefined;
  private readonly log = new Logger('Session');
  constructor(
    private readonly line: LineGateway,
    private readonly sessions: SessionLog,
    private readonly clock: Clock,
    private readonly events: ChangeFeed,
  ) {}

  state() {
    return this.current;
  }

  /** A check that never throws: for the background timer and the owner's "check now". */
  async check(): Promise<SessionState> {
    return (await this.run()).state;
  }

  /** The check before sending: same rules and log, and throws SessionError when nothing can be sent. */
  async verify(): Promise<void> {
    const { error } = await this.run();
    if (error) throw error;
  }

  /** The owner ended the connection (only called while one existed). */
  async disconnected() {
    const latest = await this.sessions.latest();
    if (latest?.kind !== 'disconnected') await this.record('disconnected', null, null);
  }

  /** Newest first, with reasons and durations. */
  async history(limit: number): Promise<SessionEventView[]> {
    return describeEvents(await this.sessions.recent(limit + 1), limit);
  }

  /** Overlapping checks share one LINE call. */
  private run() {
    this.running ??= this.checkOnce().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }
  private async checkOnce(): Promise<{ state: SessionState; error: SessionError | null }> {
    if (!(await this.line.account()).loggedIn) {
      this.current = unchecked;
      this.events.emit('account');
      return { state: this.current, error: new SessionError('logged-out', 'not authenticated') };
    }
    const checkedAt = this.clock.now().toISOString();
    let error: SessionError | null = null;
    try {
      await this.line.verify();
    } catch (e) {
      error = e instanceof SessionError ? e : new SessionError('unknown', null);
    }
    let latest = await this.sessions.latest();
    if (!error) {
      if (latest?.kind !== 'connected') latest = await this.record('connected', null, null);
      this.current = { state: 'ok', checkedAt, since: latest.at, reason: null };
    } else if (error.kind === 'network') {
      // Could not ask LINE: say so, change nothing in the log.
      this.current = { state: 'unreachable', checkedAt, since: latest?.at ?? null, reason: null };
    } else {
      if (latest?.kind !== 'lost') {
        latest = await this.record('lost', error.kind, error.detail);
        this.log.warn(`LINE session lost (${error.kind})`);
      }
      const reason = latest.reasonKind ?? error.kind;
      this.current = { state: 'expired', checkedAt, since: latest.at, reason: lostReasons[reason] };
    }
    this.events.emit('account');
    return { state: this.current, error };
  }
  private record(kind: SessionEvent['kind'], reasonKind: LostReason | null, detail: string | null) {
    return this.sessions.append({ kind, reasonKind, detail, at: this.clock.now().toISOString() });
  }

  onApplicationBootstrap() {
    void this.check();
    this.timer = setInterval(() => void this.check(), SessionMonitor.everyMs);
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }
}
