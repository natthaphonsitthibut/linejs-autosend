import { Injectable } from '@nestjs/common';
import type { AccountStatusResponse } from '#modules/line/dto/line.response.js';
import type { LineAccount } from '#modules/line/model/line-account.js';
import { AccountRegistry } from './account-registry.service.js';

/** What the console shows of one account: who is connected, the login in progress and the last session check. */
@Injectable()
export class GetAccountStatusService {
  constructor(private readonly registry: AccountRegistry) {}
  async execute(workspaceId: number, accountId: number) {
    return this.of(await this.registry.of(workspaceId, accountId));
  }
  async of(account: LineAccount): Promise<AccountStatusResponse> {
    const line = this.registry.line(account);
    return {
      ...(await line.account()),
      login: line.loginState(),
      session: this.registry.monitor(account).state(),
    };
  }
}
