import { Injectable } from '@nestjs/common';
import { GroupsUnavailable } from '#modules/line/model/line.errors.js';
import { AccountRegistry } from './account-registry.service.js';

/** The groups one account is in, to pick targets from. */
@Injectable()
export class ListLineGroupsService {
  constructor(private readonly registry: AccountRegistry) {}
  async execute(workspaceId: number, accountId: number) {
    const account = await this.registry.of(workspaceId, accountId);
    try {
      return await this.registry.line(account).groups();
    } catch {
      throw new GroupsUnavailable();
    }
  }
}
