import { Injectable } from '@nestjs/common';
import { MemberNotFound, OwnerRoleFixed } from '#modules/workspace/model/workspace.errors.js';
import type { InvitedRole } from '#modules/workspace/model/workspace.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';
import { ChangeFeed } from '#shared/events/change-feed.js';

/** The owner makes a member an editor or a viewer; the owner's own role changes only by transfer. */
@Injectable()
export class ChangeMemberRoleService {
  constructor(
    private readonly teams: WorkspaceStore,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number, userId: number, role: InvitedRole) {
    const target = await this.teams.membership(workspaceId, userId);
    if (!target) throw new MemberNotFound();
    if (target.role === 'owner') throw new OwnerRoleFixed();
    await this.teams.setRole(workspaceId, userId, role);
    this.events.emit('workspace', workspaceId);
    return { userId, role };
  }
}
