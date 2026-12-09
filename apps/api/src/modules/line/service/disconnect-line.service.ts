import { Injectable } from '@nestjs/common';
import { AccountRegistry } from './account-registry.service.js';

/**
 * Logs one account out of this machine; recorded as "disconnected" when it was connected, and nobody is its
 * connector any more.
 */
@Injectable()
export class DisconnectLineService {
  constructor(private readonly registry: AccountRegistry) {}
  async execute(workspaceId: number, accountId: number) {
    const account = await this.registry.settle(await this.registry.of(workspaceId, accountId));
    const line = this.registry.line(account);
    const session = this.registry.monitor(account);
    const wasConnected = (await line.account()).loggedIn;
    await line.logout();
    await this.registry.forgetConnector(account);
    if (wasConnected) await session.disconnected();
    await session.check();
  }
}
