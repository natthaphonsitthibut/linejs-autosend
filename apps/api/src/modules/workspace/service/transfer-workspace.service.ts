import { Injectable } from '@nestjs/common';
import { MemberNotFound } from '#modules/workspace/model/workspace.errors.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';
import { AppConfig } from '#shared/config/app-config.js';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { limitError } from './limit-refusal.js';

/** The owner hands the team to another member (who may own one more); the old owner stays on as an editor. */
@Injectable()
export class TransferWorkspaceService {
  constructor(
    private readonly teams: WorkspaceStore,
    private readonly config: AppConfig,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number, ownerId: number, to: number) {
    const target = await this.teams.membership(workspaceId, to);
    if (!target || to === ownerId) throw new MemberNotFound();
    const moved = await this.teams.transfer(workspaceId, ownerId, to, this.config.workspaceLimits);
    if (moved !== true) throw limitError(moved, this.config.workspaceLimits);
    this.events.emit('workspace', workspaceId);
  }
}
