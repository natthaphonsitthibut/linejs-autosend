import { Injectable } from '@nestjs/common';
import { AccountRegistry } from './account-registry.service.js';

/** Someone asks to check an account's session now instead of waiting for the next background check. */
@Injectable()
export class CheckLineSessionService {
  constructor(private readonly registry: AccountRegistry) {}
  async execute(workspaceId: number, accountId: number) {
    return this.registry.monitor(await this.registry.of(workspaceId, accountId)).check();
  }
}
