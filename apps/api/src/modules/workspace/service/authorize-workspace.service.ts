import { Injectable } from '@nestjs/common';
import { WorkspaceForbidden, WorkspaceNotFound } from '#modules/workspace/model/workspace.errors.js';
import { allows, type Role } from '#modules/workspace/model/workspace.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';

/** The person's role in a live team when it allows `needed`; WorkspaceNotFound for outsiders and deleted teams. */
@Injectable()
export class AuthorizeWorkspaceService {
  constructor(private readonly teams: WorkspaceStore) {}
  async execute(userId: number, workspaceId: number, needed: Role): Promise<{ id: number; role: Role }> {
    const found = await this.teams.membership(workspaceId, userId);
    if (!found || found.workspace.deletedAt) throw new WorkspaceNotFound();
    if (!allows(found.role, needed)) throw new WorkspaceForbidden();
    return { id: workspaceId, role: found.role };
  }
}
