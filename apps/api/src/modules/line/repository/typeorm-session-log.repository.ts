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
  async append(accountId: number, event: NewSessionEvent) {
    const repo = this.db.getRepository(SessionEventEntity);
    return toEvent(
      await repo.save(repo.create({ ...event, lineAccountId: String(accountId), at: new Date(event.at) })),
    );
  }
  async latest(accountId: number) {
    return (await this.recent(accountId, 1))[0] ?? null;
  }
  /** Newest first by id, per account (index on line_account_id, id). */
  async recent(accountId: number, limit: number) {
    const rows = await this.db.manager.find(SessionEventEntity, {
      where: { lineAccountId: String(accountId) },
      order: { id: 'DESC' },
      take: limit,
    });
    return rows.map(toEvent);
  }
}
