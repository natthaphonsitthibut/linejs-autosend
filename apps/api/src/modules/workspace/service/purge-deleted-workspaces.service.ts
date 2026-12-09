import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { binLifetimeMs } from '#modules/workspace/model/workspace.js';
import { WorkspaceStore } from '#modules/workspace/port/workspace-store.port.js';
import { Clock } from '#shared/clock/clock.js';

/** Once at start and then daily: teams deleted more than 30 days ago go for good, with everything of theirs. */
@Injectable()
export class PurgeDeletedWorkspacesService implements OnApplicationBootstrap, OnApplicationShutdown {
  static readonly everyMs = 24 * 60 * 60 * 1000;
  private timer?: NodeJS.Timeout;
  private readonly log = new Logger('Teams');
  constructor(
    private readonly teams: WorkspaceStore,
    private readonly clock: Clock,
  ) {}
  async execute(): Promise<number> {
    const purged = await this.teams.purge(new Date(this.clock.now().getTime() - binLifetimeMs));
    if (purged) this.log.log(`purged ${purged} team(s) deleted more than 30 days ago`);
    return purged;
  }
  onApplicationBootstrap() {
    const run = () => {
      this.execute().catch(() => {
        this.log.error('purge failed');
      });
    };
    run();
    this.timer = setInterval(run, PurgeDeletedWorkspacesService.everyMs);
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }
}
