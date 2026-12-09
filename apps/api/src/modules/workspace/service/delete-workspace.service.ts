import { Injectable } from '@nestjs/common';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';
import { Clock } from '#shared/clock/clock.js';
import { ChangeFeed } from '#shared/events/change-feed.js';

/**
 * The owner deletes the team: it goes to the 30-day bin. Members stop seeing it and the scheduler skips its rounds
 * at once; the owner can restore it until the purge.
 */
@Injectable()
export class DeleteWorkspaceService {
  constructor(
    private readonly teams: WorkspaceStore,
    private readonly clock: Clock,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number) {
    await this.teams.softDelete(workspaceId, this.clock.now());
    this.events.emit('workspace', workspaceId);
  }
}
