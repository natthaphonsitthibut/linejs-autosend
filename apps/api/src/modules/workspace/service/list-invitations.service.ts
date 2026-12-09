import { Injectable } from '@nestjs/common';
import type { InvitationListItem } from '#modules/workspace/dto/workspace.response.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';
import { Clock } from '#shared/clock/clock.js';

/** Invitations not yet accepted and not expired (without their links: those were shown once). */
@Injectable()
export class ListInvitationsService {
  constructor(
    private readonly teams: WorkspaceStore,
    private readonly clock: Clock,
  ) {}
  async execute(workspaceId: number): Promise<InvitationListItem[]> {
    return (await this.teams.pendingInvitations(workspaceId, this.clock.now())).map(
      ({ id, email, role, expiresAt }) => ({ id, email, role, expiresAt }),
    );
  }
}
