import { Injectable } from '@nestjs/common';
import { LineAccountStore } from '#modules/line/port/line-account-store.port.js';
import { AccountRegistry } from './account-registry.service.js';

/** Exported for the team module: a deleted team's accounts are logged out and their session files deleted at once. */
@Injectable()
export class ForgetTeamLineSessionsService {
  constructor(
    private readonly accounts: LineAccountStore,
    private readonly registry: AccountRegistry,
  ) {}
  async execute(workspaceId: number) {
    for (const account of await this.accounts.list(workspaceId)) await this.registry.forget(account);
  }
}
