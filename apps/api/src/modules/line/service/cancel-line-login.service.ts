import { Injectable } from '@nestjs/common';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { AccountRegistry } from './account-registry.service.js';

/** Stops a login in progress (nobody is recorded as its connector), or clears a finished one from the console. */
@Injectable()
export class CancelLineLoginService {
  constructor(
    private readonly registry: AccountRegistry,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number, accountId: number) {
    const account = await this.registry.of(workspaceId, accountId);
    this.registry.line(account).cancelLogin();
    await this.registry.settle(account);
    this.events.emit('account', workspaceId);
  }
}
