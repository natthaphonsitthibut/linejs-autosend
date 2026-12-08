import { DataSource } from 'typeorm';
import { SessionEventEntity } from '#modules/line/model/session-event.entity.js';
import type { NewSessionEvent, SessionEvent } from '#modules/line/model/session.js';
import { SessionLog } from '#modules/line/port/session-log.port.js';

const toEvent = (r: SessionEventEntity): SessionEvent => ({
  id: Number(r.id),
  kind: r.kind,
  reasonKind: r.reasonKind,
  detail: r.detail,
  at: r.at.toISOString(),
});

export class TypeOrmSessionLog extends SessionLog {
  constructor(private readonly db: DataSource) {
    super();
  }
  async append(event: NewSessionEvent) {
    const repo = this.db.getRepository(SessionEventEntity);
    return toEvent(await repo.save(repo.create({ ...event, at: new Date(event.at) })));
  }
  async latest() {
    return (await this.recent(1))[0] ?? null;
  }
  /** Newest first by id (the primary key), so no extra index is needed. */
  async recent(limit: number) {
    const rows = await this.db.manager.find(SessionEventEntity, { order: { id: 'DESC' }, take: limit });
    return rows.map(toEvent);
  }
}
