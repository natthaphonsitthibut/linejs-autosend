import { Injectable } from '@nestjs/common';
import { LineAccountNotFound } from '#modules/line/model/line.errors.js';
import { LineAccountStore } from '#modules/line/port/line-account-store.port.js';
import { ChangeFeed } from '#shared/events/change-feed.js';

@Injectable()
export class RenameLineAccountService {
  constructor(
    private readonly accounts: LineAccountStore,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number, accountId: number, name: string) {
    const renamed = await this.accounts.rename(workspaceId, accountId, name);
    if (!renamed) throw new LineAccountNotFound();
    this.events.emit('account', workspaceId);
    return { id: renamed.id, name: renamed.name };
  }
}
