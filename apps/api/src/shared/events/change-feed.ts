import { Injectable, MessageEvent } from '@nestjs/common';
import { filter, interval, map, merge, Observable, Subject } from 'rxjs';

export type Change = 'deliveries' | 'schedules' | 'account' | 'acknowledgements' | 'workspace';

/**
 * In-process change feed for the console (server-sent events). Services publish what changed in which team (null:
 * for every team), never data; the events resource streams one team's changes. Services never call the resource
 * (that would be a call upward).
 */
@Injectable()
export class ChangeFeed {
  private readonly changes = new Subject<{ type: Change; workspaceId: number | null }>();
  emit(type: Change, workspaceId: number | null = null) {
    this.changes.next({ type, workspaceId });
  }
  stream(workspaceId: number): Observable<MessageEvent> {
    // A ping every 25 s keeps proxies and the browser from closing an idle stream.
    return merge(
      this.changes.pipe(
        filter((c) => c.workspaceId === null || c.workspaceId === workspaceId),
        map(({ type }) => ({ type, data: type })),
      ),
      interval(25_000).pipe(map(() => ({ type: 'ping', data: '' }))),
    );
  }
}
