import { Injectable } from '@nestjs/common';
import {
  MemberNotFound,
  OwnerMustTransfer,
  WorkspaceForbidden,
} from '#modules/workspace/model/workspace.errors.js';
import type { Role } from '#modules/workspace/model/workspace.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';
import { ChangeFeed } from '#shared/events/change-feed.js';

/** Anyone may leave a team; only the owner removes someone else; the owner leaves only after a transfer. */
@Injectable()
export class RemoveMemberService {
  constructor(
    private readonly teams: WorkspaceStore,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number, actor: { userId: number; role: Role }, userId: number) {
    if (actor.userId !== userId && actor.role !== 'owner') throw new WorkspaceForbidden();
    const target = await this.teams.membership(workspaceId, userId);
    if (!target) throw new MemberNotFound();
    if (target.role === 'owner') throw new OwnerMustTransfer();
    await this.teams.removeMember(workspaceId, userId);
    this.events.emit('workspace', workspaceId);
  }
}
