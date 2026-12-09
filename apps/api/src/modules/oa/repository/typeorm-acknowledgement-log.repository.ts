import type { DataSource } from 'typeorm';
import { AcknowledgementEntity } from '#modules/oa/model/acknowledgement.entity.js';
import type { Acknowledgement, NewAcknowledgement } from '#modules/oa/model/oa.js';
import { AcknowledgementLog } from '#modules/oa/port/acknowledgement-log.port.js';

const toModel = (e: AcknowledgementEntity): Acknowledgement => ({
  id: Number(e.id),
  ticket: e.ticket,
  groupId: e.groupId,
  lineUserId: e.lineUserId,
  displayName: e.displayName,
  at: e.at.toISOString(),
});

/** case_acknowledgements: UNIQUE (ticket, line_user_id) keeps one row per person per case, even when two presses race. */
export class TypeOrmAcknowledgementLog extends AcknowledgementLog {
  constructor(private readonly db: DataSource) {
    super();
  }
  private get rows() {
    return this.db.getRepository(AcknowledgementEntity);
  }
  async acknowledge(ack: NewAcknowledgement) {
    const inserted = await this.rows
      .createQueryBuilder()
      .insert()
      .values({ ...ack, workspaceId: String(ack.workspaceId), at: new Date(ack.at) })
      .orIgnore()
      .returning('*')
      .execute();
    const created = (inserted.raw as unknown[]).length > 0;
    const row = await this.rows
      .createQueryBuilder('a')
      .where('a.workspace_id = :team AND a.ticket = :ticket AND a.line_user_id = :user', {
        team: ack.workspaceId,
        ticket: ack.ticket,
        user: ack.lineUserId,
      })
      .getOneOrFail();
    return { ack: toModel(row), created };
  }
  async recent(workspaceId: number, limit: number) {
    const rows = await this.rows.find({
      where: { workspaceId: String(workspaceId) },
      order: { id: 'DESC' },
      take: limit,
    });
    return rows.map(toModel);
  }
}
