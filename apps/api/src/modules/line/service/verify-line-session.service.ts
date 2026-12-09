import { Injectable } from '@nestjs/common';
import { AccountRegistry } from './account-registry.service.js';

/**
 * Exported for the schedule module: confirms an account's session works before a round goes out. Goes through its
 * monitor, so a drop found right before sending is recorded and shown like any other.
 */
@Injectable()
export class VerifyLineSessionService {
  constructor(private readonly registry: AccountRegistry) {}
  /** Throws SessionError (a BeforeSendError) when the session cannot send, LineAccountNotFound when it is gone. */
  async execute(workspaceId: number, accountId: number) {
    await this.registry.monitor(await this.registry.of(workspaceId, accountId)).verify();
  }
}
