import { Injectable } from '@nestjs/common';
import { toWorkspaceView } from '#modules/workspace/dto/workspace.response.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';
import { AppConfig } from '#shared/config/app-config.js';
import { limitError } from './limit-refusal.js';

/** A new team with its creator as owner, within the limits on owning and belonging. */
@Injectable()
export class CreateWorkspaceService {
  constructor(
    private readonly teams: WorkspaceStore,
    private readonly config: AppConfig,
  ) {}
  async execute(userId: number, name: string) {
    const made = await this.teams.create(userId, name, this.config.workspaceLimits);
    if (typeof made === 'string') throw limitError(made, this.config.workspaceLimits);
    return toWorkspaceView({ ...made, role: 'owner' });
  }
}
