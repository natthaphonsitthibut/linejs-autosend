import { Injectable } from '@nestjs/common';
import { LineAccountNotYours } from '#modules/line/model/line.errors.js';
import type { AccountActor } from '#modules/line/model/line-account.js';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { AccountRegistry } from './account-registry.service.js';

/** Stops a login in progress (the owner or whoever asked for the QR), or clears a finished one from the console. */
@Injectable()
export class CancelLineLoginService {
  constructor(
    private readonly registry: AccountRegistry,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number, accountId: number, actor: AccountActor) {
    const account = await this.registry.of(workspaceId, accountId);
    const starter = this.registry.starter(account);
    if (actor.role !== 'owner' && starter && starter.userId !== actor.userId) throw new LineAccountNotYours();
    this.registry.line(account).cancelLogin();
    await this.registry.settle(account);
    this.events.emit('account', workspaceId);
  }
}
