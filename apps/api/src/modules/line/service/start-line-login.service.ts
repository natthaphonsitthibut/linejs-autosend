import { Injectable } from '@nestjs/common';
import { LineLoginBusy } from '#modules/line/model/line.errors.js';
import { LineAccountStore } from '#modules/line/port/line-account-store.port.js';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { AccountRegistry } from './account-registry.service.js';

const connecting = new Set(['starting', 'scan', 'pin']);

/**
 * Starts connecting one account (QR, then PIN); a login in progress is returned as is. One QR at a time per team:
 * while another account of the team is being connected, LineLoginBusy.
 */
@Injectable()
export class StartLineLoginService {
  constructor(
    private readonly accounts: LineAccountStore,
    private readonly registry: AccountRegistry,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number, accountId: number) {
    const account = await this.registry.of(workspaceId, accountId);
    for (const other of await this.accounts.list(workspaceId))
      if (other.id !== account.id && connecting.has(this.registry.line(other).loginState().step))
        throw new LineLoginBusy();
    const state = this.registry.line(account).startLogin();
    this.events.emit('account', workspaceId);
    return state;
  }
}
