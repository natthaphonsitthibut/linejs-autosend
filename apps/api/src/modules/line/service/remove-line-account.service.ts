import { Injectable } from '@nestjs/common';
import { LineAccountInUse, LineAccountNotFound } from '#modules/line/model/line.errors.js';
import { LineAccountStore } from '#modules/line/port/line-account-store.port.js';
import { AccountRegistry } from './account-registry.service.js';

/** The owner removes an account no round sends from: logged out of LINE, its session files deleted. */
@Injectable()
export class RemoveLineAccountService {
  constructor(
    private readonly accounts: LineAccountStore,
    private readonly registry: AccountRegistry,
  ) {}
  async execute(workspaceId: number, accountId: number) {
    const account = await this.registry.of(workspaceId, accountId);
    const removed = await this.accounts.remove(workspaceId, accountId);
    if (removed === 'in-use') throw new LineAccountInUse();
    if (!removed) throw new LineAccountNotFound();
    await this.registry.forget(account);
  }
}
