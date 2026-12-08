import type { NewSessionEvent, SessionEvent } from '#modules/line/model/session.js';
import { SessionLog } from '#modules/line/port/session-log.port.js';

/** Same behaviour as the PostgreSQL log (one contract test runs against both). */
export class InMemorySessionLog extends SessionLog {
  private rows: SessionEvent[] = [];
  private next = 1;
  async append(event: NewSessionEvent) {
    const row = { id: this.next++, ...event };
    this.rows.push(row);
    return { ...row };
  }
  async latest() {
    const row = this.rows.at(-1);
    return row ? { ...row } : null;
  }
  async recent(limit: number) {
    return [...this.rows]
      .reverse()
      .slice(0, limit)
      .map((r) => ({ ...r }));
  }
}
