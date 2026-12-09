import { Injectable } from '@nestjs/common';
import type { LineAccountResponse } from '#modules/line/dto/line.response.js';
import { LineAccountStore } from '#modules/line/port/line-account-store.port.js';
import { GetAccountStatusService } from './get-account-status.service.js';

/** The team's LINE accounts, oldest first, each with its status. */
@Injectable()
export class ListLineAccountsService {
  constructor(
    private readonly accounts: LineAccountStore,
    private readonly status: GetAccountStatusService,
  ) {}
  async execute(workspaceId: number): Promise<LineAccountResponse[]> {
    const out: LineAccountResponse[] = [];
    for (const a of await this.accounts.list(workspaceId))
      out.push({ id: a.id, name: a.name, ...(await this.status.of(a)) });
    return out;
  }
}
