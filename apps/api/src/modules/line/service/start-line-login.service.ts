import { Injectable } from '@nestjs/common';
import { LineAccountNotYours, LineLoginBusy } from '#modules/line/model/line.errors.js';
import { type AccountActor, handles } from '#modules/line/model/line-account.js';
import { LineAccountStore } from '#modules/line/port/line-account-store.port.js';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { AccountRegistry } from './account-registry.service.js';

const connecting = new Set(['starting', 'scan', 'pin']);

/**
 * Starts connecting one account (QR, then PIN); a login in progress is returned as is. Any editor may connect an
 * account that is not connected; a connected one only its connector or the owner (connecting again replaces it).
 * One QR at a time per team: while another account of the team is being connected, LineLoginBusy.
 */
@Injectable()
export class StartLineLoginService {
  constructor(
    private readonly accounts: LineAccountStore,
    private readonly registry: AccountRegistry,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number, accountId: number, actor: AccountActor) {
    const account = await this.registry.settle(await this.registry.of(workspaceId, accountId));
    const line = this.registry.line(account);
    if ((await line.account()).loggedIn && !handles(actor, account)) throw new LineAccountNotYours();
    for (const other of await this.accounts.list(workspaceId))
      if (other.id !== account.id && connecting.has(this.registry.line(other).loginState().step))
        throw new LineLoginBusy();
    const before = line.loginState().step;
    const starter = this.registry.starter(account);
    if (connecting.has(before) && starter && starter.userId !== actor.userId && actor.role !== 'owner')
      throw new LineAccountNotYours();
    const state = line.startLogin();
    if (!connecting.has(before)) this.registry.startedBy(account, actor);
    this.events.emit('account', workspaceId);
    return state;
  }
}
