import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { LineAccountNotFound } from '#modules/line/model/line.errors.js';
import type { Connector, LineAccount } from '#modules/line/model/line-account.js';
import type { LineGateway } from '#modules/line/port/line-gateway.port.js';
import { LineAccountStore } from '#modules/line/port/line-account-store.port.js';
import { LineGateways } from '#modules/line/port/line-gateways.port.js';
import { SessionLog } from '#modules/line/port/session-log.port.js';
import { Clock } from '#shared/clock/clock.js';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { SessionMonitor } from './session-monitor.service.js';

/**
 * Each team's LINE accounts with their gateway and session monitor (made once per account and kept). At start it
 * hands the session saved before accounts belonged to teams to the oldest team's first account; then every 10
 * minutes it checks every account of every live team.
 */
@Injectable()
export class AccountRegistry implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly monitors = new Map<number, SessionMonitor>();
  /** Who asked for the QR in progress, per account: recorded as the connector once LINE confirms the login. */
  private readonly starters = new Map<number, Connector>();
  private timer?: NodeJS.Timeout;
  private readonly log = new Logger('Session');
  constructor(
    private readonly accounts: LineAccountStore,
    private readonly gateways: LineGateways,
    private readonly sessions: SessionLog,
    private readonly clock: Clock,
    private readonly events: ChangeFeed,
  ) {}

  /** The team's account, or LineAccountNotFound (another team's account is not found either). */
  async of(workspaceId: number, accountId: number): Promise<LineAccount> {
    const account = await this.accounts.get(workspaceId, accountId);
    if (!account) throw new LineAccountNotFound();
    return account;
  }
  line(account: LineAccount): LineGateway {
    return this.gateways.for(account.id);
  }
  monitor(account: LineAccount): SessionMonitor {
    let monitor = this.monitors.get(account.id);
    if (!monitor) {
      monitor = new SessionMonitor(this.line(account), this.sessions, this.clock, this.events, account);
      this.monitors.set(account.id, monitor);
    }
    return monitor;
  }
  /** Who asked for the account's QR in progress, if anyone. */
  starter(account: LineAccount) {
    return this.starters.get(account.id) ?? null;
  }
  startedBy(account: LineAccount, who: Connector | null) {
    if (who) this.starters.set(account.id, who);
    else this.starters.delete(account.id);
  }
  /**
   * Once the login in progress has ended: done → whoever asked for the QR is recorded as the connector; failed or
   * cancelled → nobody is. Returns the account as it now stands.
   */
  async settle(account: LineAccount): Promise<LineAccount> {
    const who = this.starters.get(account.id);
    const step = this.line(account).loginState().step;
    if (!who || step === 'starting' || step === 'scan' || step === 'pin') return account;
    this.starters.delete(account.id);
    if (step !== 'done') return account;
    const at = this.clock.now().toISOString();
    await this.accounts.setConnector(account.workspaceId, account.id, { ...who, at });
    return { ...account, connectedBy: who, connectedAt: at };
  }
  /** The account's connection ended: nobody is its connector any more. */
  async forgetConnector(account: LineAccount) {
    this.starters.delete(account.id);
    await this.accounts.setConnector(account.workspaceId, account.id, null);
  }
  /** A team's first account made after the server started still inherits the session saved before accounts existed. */
  async adoptLegacy(account: LineAccount) {
    if ((await this.accounts.oldest())?.id === account.id) await this.gateways.adoptLegacy(account.id);
  }
  /** Logs the account out of LINE and deletes its session files (the account itself stays). */
  async forget(account: LineAccount) {
    await this.gateways.forget(account.id);
    this.monitors.delete(account.id);
    await this.forgetConnector(account);
    this.events.emit('account', account.workspaceId);
  }

  private async checkAll() {
    for (const account of await this.accounts.live()) await this.monitor(account).check();
  }
  async onApplicationBootstrap() {
    const first = await this.accounts.oldest().catch(() => null);
    if (first && (await this.gateways.adoptLegacy(first.id)))
      this.log.log(`the saved LINE session now belongs to account ${first.id}`);
    const run = () => {
      this.checkAll().catch(() => {
        this.log.error('session checks failed');
      });
    };
    run();
    this.timer = setInterval(run, SessionMonitor.everyMs);
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }
}
