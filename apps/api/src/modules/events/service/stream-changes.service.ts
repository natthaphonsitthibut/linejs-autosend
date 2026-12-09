import { Injectable } from '@nestjs/common';
import { ChangeFeed } from '#shared/events/change-feed.js';

/** The console's live feed for one team: which kind of data changed, so it refetches only that. */
@Injectable()
export class StreamChangesService {
  constructor(private readonly feed: ChangeFeed) {}
  execute(workspaceId: number) {
    return this.feed.stream(workspaceId);
  }
}
