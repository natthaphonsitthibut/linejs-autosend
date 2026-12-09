import { Injectable } from '@nestjs/common';
import { AccountRegistry } from './account-registry.service.js';

/** One account's latest 20 connections, drops and disconnections, with why and for how long. */
@Injectable()
export class ListSessionEventsService {
  constructor(private readonly registry: AccountRegistry) {}
  async execute(workspaceId: number, accountId: number) {
    return this.registry.monitor(await this.registry.of(workspaceId, accountId)).history(20);
  }
}
