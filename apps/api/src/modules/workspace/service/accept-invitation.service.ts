import { Injectable } from '@nestjs/common';
import {
  AlreadyMember,
  InvitationForOtherEmail,
  InvitationNotFound,
} from '#modules/workspace/model/workspace.errors.js';
import { invitationTokenHash, isInvitationToken } from '#modules/workspace/model/invitation-token.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';
import { Clock } from '#shared/clock/clock.js';
import { AppConfig } from '#shared/config/app-config.js';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { limitError } from './limit-refusal.js';

/** The invited person, logged in with the invited e-mail, joins the team with the invited role. */
@Injectable()
export class AcceptInvitationService {
  constructor(
    private readonly teams: WorkspaceStore,
    private readonly clock: Clock,
    private readonly config: AppConfig,
    private readonly events: ChangeFeed,
  ) {}
  async execute(user: { id: number; email: string }, token: string) {
    if (!isInvitationToken(token)) throw new InvitationNotFound();
    const now = this.clock.now();
    const found = await this.teams.invitationByToken(invitationTokenHash(token), now);
    if (!found) throw new InvitationNotFound();
    if (found.invitation.email !== user.email) throw new InvitationForOtherEmail();
    if (await this.teams.membership(found.workspace.id, user.id)) throw new AlreadyMember();
    const joined = await this.teams.accept(found.invitation.id, user.id, now, this.config.workspaceLimits);
    if (joined === null) throw new InvitationNotFound();
    if (joined !== true) throw limitError(joined, this.config.workspaceLimits);
    this.events.emit('workspace', found.workspace.id);
    return { workspaceId: found.workspace.id };
  }
}
