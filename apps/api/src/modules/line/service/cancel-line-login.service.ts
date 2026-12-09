import { Injectable } from '@nestjs/common';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { AccountRegistry } from './account-registry.service.js';

/** Stops a login in progress, or clears a finished one from the console. */
@Injectable()
export class CancelLineLoginService {
  constructor(
    private readonly registry: AccountRegistry,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number, accountId: number) {
    this.registry.line(await this.registry.of(workspaceId, accountId)).cancelLogin();
    this.events.emit('account', workspaceId);
  }
}
