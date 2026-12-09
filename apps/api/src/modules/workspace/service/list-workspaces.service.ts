import { Injectable } from '@nestjs/common';
import { toWorkspaceView } from '#modules/workspace/dto/workspace.response.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';

/** The person's teams, and the deleted ones they own (to restore). */
@Injectable()
export class ListWorkspacesService {
  constructor(private readonly teams: WorkspaceStore) {}
  async execute(userId: number) {
    return (await this.teams.listFor(userId)).map(toWorkspaceView);
  }
}
