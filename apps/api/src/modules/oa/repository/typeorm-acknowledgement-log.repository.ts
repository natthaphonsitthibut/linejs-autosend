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
      .values({ ...ack, at: new Date(ack.at) })
      .orIgnore()
      .returning('*')
      .execute();
    const created = (inserted.raw as unknown[]).length > 0;
    const row = await this.rows.findOneByOrFail({ ticket: ack.ticket, lineUserId: ack.lineUserId });
    return { ack: toModel(row), created };
  }
  async recent(limit: number) {
    return (await this.rows.find({ order: { id: 'DESC' }, take: limit })).map(toModel);
  }
}
