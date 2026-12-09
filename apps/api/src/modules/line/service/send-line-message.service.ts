import { Injectable } from '@nestjs/common';
import { AccountRegistry } from './account-registry.service.js';

/** Exported for the schedule module: sends one text to one group from one of the team's accounts. */
@Injectable()
export class SendLineMessageService {
  constructor(private readonly registry: AccountRegistry) {}
  /** LINE's message ID. BeforeSendError = not sent; any other error = outcome unknown. */
  async execute(workspaceId: number, accountId: number, groupId: string, text: string) {
    return this.registry.line(await this.registry.of(workspaceId, accountId)).send(groupId, text);
  }
}
