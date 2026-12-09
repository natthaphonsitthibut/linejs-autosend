import { Injectable } from '@nestjs/common';
import { toWorkspaceView } from '#modules/workspace/dto/workspace.response.js';
import { WorkspaceNotFound } from '#modules/workspace/model/workspace.errors.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';

@Injectable()
export class GetWorkspaceService {
  constructor(private readonly teams: WorkspaceStore) {}
  async execute(userId: number, workspaceId: number) {
    const found = await this.teams.membership(workspaceId, userId);
    if (!found) throw new WorkspaceNotFound();
    return toWorkspaceView({ ...found.workspace, role: found.role });
  }
}
