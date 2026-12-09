import { Injectable } from '@nestjs/common';
import { TeamLineSessions } from '#modules/workspace/port/team-line-sessions.port.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';
import { Clock } from '#shared/clock/clock.js';
import { ChangeFeed } from '#shared/events/change-feed.js';

/**
 * The owner deletes the team: it goes to the 30-day bin. Members stop seeing it, the scheduler skips its rounds and
 * its LINE accounts are logged out (session files deleted) at once; the owner can restore it until the purge, and
 * then connects the accounts again.
 */
@Injectable()
export class DeleteWorkspaceService {
  constructor(
    private readonly teams: WorkspaceStore,
    private readonly clock: Clock,
    private readonly events: ChangeFeed,
    private readonly lineSessions: TeamLineSessions,
  ) {}
  async execute(workspaceId: number) {
    await this.teams.softDelete(workspaceId, this.clock.now());
    await this.lineSessions.forget(workspaceId);
    this.events.emit('workspace', workspaceId);
  }
}
