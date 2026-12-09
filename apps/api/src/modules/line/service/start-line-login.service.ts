import { Injectable } from '@nestjs/common';
import { LineLoginBusy } from '#modules/line/model/line.errors.js';
import type { Connector } from '#modules/line/model/line-account.js';
import { LineAccountStore } from '#modules/line/port/line-account-store.port.js';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { AccountRegistry } from './account-registry.service.js';

const connecting = new Set(['starting', 'scan', 'pin']);

/**
 * Starts connecting one account (QR, then PIN); a login in progress is returned as is. Whoever starts it is recorded
 * as the connector once LINE confirms it. One QR at a time per team: while another account of the team is being
 * connected, LineLoginBusy.
 */
@Injectable()
export class StartLineLoginService {
  constructor(
    private readonly accounts: LineAccountStore,
    private readonly registry: AccountRegistry,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number, accountId: number, by: Connector) {
    const account = await this.registry.settle(await this.registry.of(workspaceId, accountId));
    const line = this.registry.line(account);
    for (const other of await this.accounts.list(workspaceId))
      if (other.id !== account.id && connecting.has(this.registry.line(other).loginState().step))
        throw new LineLoginBusy();
    const before = line.loginState().step;
    const state = line.startLogin();
    if (!connecting.has(before)) this.registry.startedBy(account, by);
    this.events.emit('account', workspaceId);
    return state;
  }
}
