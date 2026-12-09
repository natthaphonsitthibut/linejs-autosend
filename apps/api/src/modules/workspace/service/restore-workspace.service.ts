import { Injectable } from '@nestjs/common';
import { WorkspaceNotFound } from '#modules/workspace/model/workspace.errors.js';
import { binLifetimeMs } from '#modules/workspace/model/workspace.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';
import { Clock } from '#shared/clock/clock.js';
import { AppConfig } from '#shared/config/app-config.js';
import { limitError } from './limit-refusal.js';

/** The owner takes a deleted team back within 30 days, if they may own one more. */
@Injectable()
export class RestoreWorkspaceService {
  constructor(
    private readonly teams: WorkspaceStore,
    private readonly clock: Clock,
    private readonly config: AppConfig,
  ) {}
  async execute(userId: number, workspaceId: number) {
    const found = await this.teams.membership(workspaceId, userId);
    const deletedAt = found?.workspace.deletedAt;
    if (found?.role !== 'owner' || !deletedAt) throw new WorkspaceNotFound();
    if (this.clock.now().getTime() - Date.parse(deletedAt) >= binLifetimeMs) throw new WorkspaceNotFound();
    const restored = await this.teams.restore(workspaceId, userId, this.config.workspaceLimits);
    if (typeof restored === 'string') throw limitError(restored, this.config.workspaceLimits);
    if (!restored) throw new WorkspaceNotFound();
  }
}
