import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ChangeFeed } from '#shared/events/change-feed.js';
import type { SessionState } from '#modules/line/model/session.js';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';

/**
 * Checks the saved LINE session every 10 minutes (one getProfile call), so an expired session shows up in the
 * console before a round is due instead of when it fails.
 */
@Injectable()
export class SessionMonitor implements OnApplicationBootstrap, OnApplicationShutdown {
  static readonly everyMs = 10 * 60_000;
  private current: SessionState = { state: 'unchecked', checkedAt: null };
  private timer?: NodeJS.Timeout;
  private running?: Promise<SessionState> | undefined;
  private readonly log = new Logger('Session');
  constructor(
    private readonly line: LineGateway,
    private readonly events: ChangeFeed,
  ) {}

  state() {
    return this.current;
  }

  check(): Promise<SessionState> {
    this.running ??= this.run().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }
  private async run(): Promise<SessionState> {
    const before = this.current.state;
    if (!(await this.line.account()).loggedIn) this.current = { state: 'unchecked', checkedAt: null };
    else {
      let ok = true;
      try {
        await this.line.verify();
      } catch {
        ok = false;
      }
      this.current = { state: ok ? 'ok' : 'expired', checkedAt: new Date().toISOString() };
      if (!ok && before !== 'expired') this.log.warn('LINE session is no longer valid');
    }
    this.events.emit('account');
    return this.current;
  }
  onApplicationBootstrap() {
    void this.check();
    this.timer = setInterval(() => void this.check(), SessionMonitor.everyMs);
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }
}
