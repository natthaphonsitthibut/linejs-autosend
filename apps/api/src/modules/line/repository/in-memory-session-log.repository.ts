import type { NewSessionEvent, SessionEvent } from '#modules/line/model/session.js';
import { SessionLog } from '#modules/line/port/session-log.port.js';

/** Same behaviour as the PostgreSQL log (one contract test runs against both). */
export class InMemorySessionLog extends SessionLog {
  private rows: (SessionEvent & { accountId: number })[] = [];
  private next = 1;
  async append(accountId: number, event: NewSessionEvent) {
    const row = { id: this.next++, accountId, ...event };
    this.rows.push(row);
    return view(row);
  }
  async latest(accountId: number) {
    return (await this.recent(accountId, 1))[0] ?? null;
  }
  async recent(accountId: number, limit: number) {
    return [...this.rows]
      .reverse()
      .filter((r) => r.accountId === accountId)
      .slice(0, limit)
      .map(view);
  }
}
const view = ({ accountId: _account, ...event }: SessionEvent & { accountId: number }): SessionEvent => ({
  ...event,
});
