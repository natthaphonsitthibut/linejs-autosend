import { Injectable } from '@nestjs/common';
import type { InvitationResponse } from '#modules/workspace/dto/workspace.response.js';
import { InvitationNotFound } from '#modules/workspace/model/workspace.errors.js';
import { invitationTokenHash, isInvitationToken } from '#modules/workspace/model/invitation-token.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';
import { Clock } from '#shared/clock/clock.js';

/** What an invitation link offers (the team, the role, for which e-mail), while it is still valid. */
@Injectable()
export class GetInvitationService {
  constructor(
    private readonly teams: WorkspaceStore,
    private readonly clock: Clock,
  ) {}
  async execute(token: string): Promise<InvitationResponse> {
    if (!isInvitationToken(token)) throw new InvitationNotFound();
    const found = await this.teams.invitationByToken(invitationTokenHash(token), this.clock.now());
    if (!found) throw new InvitationNotFound();
    const { email, role, expiresAt } = found.invitation;
    return { workspaceName: found.workspace.name, email, role, expiresAt };
  }
}
