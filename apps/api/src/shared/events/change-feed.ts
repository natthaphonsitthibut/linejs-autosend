import { Injectable, MessageEvent } from '@nestjs/common';
import { interval, map, merge, Observable, Subject } from 'rxjs';

export type Change = 'deliveries' | 'schedules' | 'account' | 'acknowledgements';

/**
 * In-process change feed for the console (server-sent events). Services publish what changed, never data; the
 * events resource streams it. Services never call the resource (that would be a call upward).
 */
@Injectable()
export class ChangeFeed {
  private readonly changes = new Subject<Change>();
  emit(change: Change) {
    this.changes.next(change);
  }
  stream(): Observable<MessageEvent> {
    // A ping every 25 s keeps proxies and the browser from closing an idle stream.
    return merge(
      this.changes.pipe(map((type) => ({ type, data: type }))),
      interval(25_000).pipe(map(() => ({ type: 'ping', data: '' }))),
    );
  }
}
