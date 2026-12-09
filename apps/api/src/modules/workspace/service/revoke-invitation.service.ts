import { Injectable } from '@nestjs/common';
import { InvitationNotFound } from '#modules/workspace/model/workspace.errors.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';

/** The owner cancels a pending invitation: its link stops working. */
@Injectable()
export class RevokeInvitationService {
  constructor(private readonly teams: WorkspaceStore) {}
  async execute(workspaceId: number, invitationId: number) {
    if (!(await this.teams.revokeInvitation(workspaceId, invitationId))) throw new InvitationNotFound();
  }
}
