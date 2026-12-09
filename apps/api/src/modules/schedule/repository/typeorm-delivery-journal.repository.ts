import { DataSource } from 'typeorm';
import type { Claim, Delivery, DeliveryStatus } from '#modules/schedule/model/delivery.js';
import { DeliveryEntity } from '#modules/schedule/model/delivery.entity.js';
import { DeliveryJournal } from '#modules/schedule/port/delivery-journal.port.js';

const toDelivery = (r: DeliveryEntity): Delivery => ({
  id: Number(r.id),
  runKey: r.runKey,
  scheduleId: r.scheduleId,
  scheduleName: r.scheduleName,
  trigger: r.trigger,
  groupId: r.groupId,
  groupName: r.groupName,
  lineAccountId: r.lineAccountId === null ? null : Number(r.lineAccountId),
  body: r.body,
  status: r.status,
  receipt: r.receipt,
  note: r.note,
  checkedAt: r.checkedAt?.toISOString() ?? null,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

export class TypeOrmDeliveryJournal extends DeliveryJournal {
  constructor(private readonly db: DataSource) {
    super();
  }

  async claim(c: Claim) {
    // Committed before any I/O; the unique key decides between concurrent callers.
    // Raw SQL: TypeORM's upsert cannot express "update only when the earlier attempt failed".
    const rows: unknown[] = await this.db.query(
      `INSERT INTO deliveries
         (run_key, schedule_id, schedule_name, trigger, group_id, group_name, body, status, workspace_id,
          line_account_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'sending', $8, $9)
       ON CONFLICT (run_key, group_id) DO UPDATE
         SET status = 'sending', body = EXCLUDED.body, line_account_id = EXCLUDED.line_account_id, note = NULL,
             checked_at = NULL, updated_at = now()
         WHERE deliveries.status = 'failed'
       RETURNING id`,
      [
        c.runKey,
        c.scheduleId,
        c.scheduleName,
        c.trigger,
        c.groupId,
        c.groupName,
        c.body,
        c.workspaceId,
        c.lineAccountId,
      ],
    );
    return rows.length === 1;
  }
  async finish(
    runKey: string,
    groupId: string,
    status: Exclude<DeliveryStatus, 'sending'>,
    receipt: string | null,
    note: string | null,
  ) {
    await this.db.manager.update(
      DeliveryEntity,
      { runKey, groupId, status: 'sending' },
      { status, receipt, note, updatedAt: new Date() },
    );
  }
  async started(runKey: string) {
    return this.db.manager.existsBy(DeliveryEntity, { runKey });
  }
  async get(workspaceId: number, id: number) {
    const row = await this.db.manager.findOneBy(DeliveryEntity, {
      id: String(id),
      workspaceId: String(workspaceId),
    });
    return row ? toDelivery(row) : null;
  }
  async recent(workspaceId: number, limit: number) {
    const rows = await this.db.manager.find(DeliveryEntity, {
      where: { workspaceId: String(workspaceId) },
      order: { id: 'DESC' },
      take: limit,
    });
    return rows.map(toDelivery);
  }
  async check(workspaceId: number, id: number, arrived: boolean, note: string) {
    // One conditional UPDATE: of two owners settling the same row at once, only the first still finds it unknown.
    const result = await this.db
      .createQueryBuilder()
      .update(DeliveryEntity)
      .set({ status: arrived ? 'sent' : 'failed', note, checkedAt: () => 'now()', updatedAt: () => 'now()' })
      .where('id = :id AND workspace_id = :workspaceId AND status = :unknown', {
        id,
        workspaceId,
        unknown: 'unknown',
      })
      .execute();
    return result.affected ? this.get(workspaceId, id) : null;
  }
  async settleInterrupted() {
    const r = await this.db.manager.update(
      DeliveryEntity,
      { status: 'sending' },
      { status: 'unknown', note: 'ระบบหยุดทำงานระหว่างการส่ง โปรดตรวจสอบในกลุ่ม', updatedAt: new Date() },
    );
    return r.affected ?? 0;
  }
}
