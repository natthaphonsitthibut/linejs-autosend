import { Injectable } from '@nestjs/common';
import type { LineAccountResponse } from '#modules/line/dto/line.response.js';
import { LineAccountLimitReached } from '#modules/line/model/line.errors.js';
import { LineAccountStore } from '#modules/line/port/line-account-store.port.js';
import { AppConfig } from '#shared/config/app-config.js';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { AccountRegistry } from './account-registry.service.js';
import { GetAccountStatusService } from './get-account-status.service.js';

/** The owner adds a LINE account to the team (not connected yet), within the team's limit. */
@Injectable()
export class CreateLineAccountService {
  constructor(
    private readonly accounts: LineAccountStore,
    private readonly status: GetAccountStatusService,
    private readonly config: AppConfig,
    private readonly events: ChangeFeed,
    private readonly registry: AccountRegistry,
  ) {}
  async execute(workspaceId: number, name: string | null): Promise<LineAccountResponse> {
    const made = await this.accounts.create(workspaceId, name, this.config.lineAccountLimit);
    if (made === 'limit') throw new LineAccountLimitReached(this.config.lineAccountLimit);
    await this.registry.adoptLegacy(made);
    this.events.emit('account', workspaceId);
    return { id: made.id, name: made.name, ...(await this.status.of(made)) };
  }
}
