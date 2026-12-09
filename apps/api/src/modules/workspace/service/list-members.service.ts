import { Injectable } from '@nestjs/common';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';

@Injectable()
export class ListMembersService {
  constructor(private readonly teams: WorkspaceStore) {}
  execute(workspaceId: number) {
    return this.teams.members(workspaceId);
  }
}
