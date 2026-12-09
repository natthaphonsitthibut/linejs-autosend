import { Injectable } from '@nestjs/common';
import { toWorkspaceView } from '#modules/workspace/dto/workspace.response.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';

/** The owner renames the team (the guard has checked the role). */
@Injectable()
export class RenameWorkspaceService {
  constructor(private readonly teams: WorkspaceStore) {}
  async execute(workspaceId: number, name: string) {
    return toWorkspaceView({ ...(await this.teams.rename(workspaceId, name)), role: 'owner' });
  }
}
