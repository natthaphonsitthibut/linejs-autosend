import { Injectable } from '@nestjs/common';
import type { InvitationRequest } from '#modules/workspace/dto/workspace.request.js';
import type { NewInvitationResponse } from '#modules/workspace/dto/workspace.response.js';
import { invitationTokenHash, newInvitationToken } from '#modules/workspace/model/invitation-token.js';
import { invitationLifetimeMs } from '#modules/workspace/model/workspace.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';
import { Clock } from '#shared/clock/clock.js';
import { AppConfig } from '#shared/config/app-config.js';
import { limitError } from './limit-refusal.js';

/**
 * The owner invites an e-mail as editor or viewer: a link valid for 7 days, shown once (only its hash is kept).
 * There is no mail yet: the owner passes the link on.
 */
@Injectable()
export class InviteMemberService {
  constructor(
    private readonly teams: WorkspaceStore,
    private readonly clock: Clock,
    private readonly config: AppConfig,
  ) {}
  async execute(
    workspaceId: number,
    invitedBy: number,
    request: InvitationRequest,
  ): Promise<NewInvitationResponse> {
    const token = newInvitationToken();
    const now = this.clock.now();
    const made = await this.teams.invite(
      {
        workspaceId,
        email: request.email,
        role: request.role,
        expiresAt: new Date(now.getTime() + invitationLifetimeMs).toISOString(),
        tokenHash: invitationTokenHash(token),
        invitedBy,
      },
      now,
      this.config.workspaceLimits,
    );
    if (typeof made === 'string') throw limitError(made, this.config.workspaceLimits);
    const { id, email, role, expiresAt } = made;
    return { id, email, role, expiresAt, token, link: `/invite/${token}` };
  }
}
