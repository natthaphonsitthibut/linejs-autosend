import { DataSource, EntityManager, In } from 'typeorm';
import { Claim, Delivery, DeliveryStatus } from '../model/delivery';
import { DeliveryEntity } from '../model/delivery.entity';
import { Schedule, ScheduleInput } from '../model/schedule';
import { ScheduleEntity, ScheduleTargetEntity } from '../model/schedule.entity';
import { DeliveryJournal, ScheduleRepository } from '../port/store';

export class TypeOrmSchedules extends ScheduleRepository {
  constructor(private readonly db: DataSource) {
    super();
  }

  async list() {
    return this.load(
      this.db.manager,
      await this.db.manager.find(ScheduleEntity, { order: { time: 'ASC', id: 'ASC' } }),
    );
  }
  async get(id: number) {
    const row = await this.db.manager.findOneBy(ScheduleEntity, { id });
    return row ? (await this.load(this.db.manager, [row]))[0] : null;
  }
  create(input: ScheduleInput) {
    return this.db.transaction(async (m) => {
      const row = await m.save(m.create(ScheduleEntity, { ...fields(input), updatedAt: new Date() }));
      await this.saveTargets(m, row.id, input);
      return (await this.load(m, [row]))[0];
    });
  }
  update(id: number, input: ScheduleInput) {
    return this.db.transaction(async (m) => {
      const result = await m.update(ScheduleEntity, { id }, { ...fields(input), updatedAt: new Date() });
      if (result.affected !== 1) return null;
      await m.delete(ScheduleTargetEntity, { scheduleId: id });
      await this.saveTargets(m, id, input);
      return (await this.load(m, [await m.findOneByOrFail(ScheduleEntity, { id })]))[0];
    });
  }
  async remove(id: number) {
    return (await this.db.manager.delete(ScheduleEntity, { id })).affected === 1;
  }

  private async saveTargets(m: EntityManager, scheduleId: number, input: ScheduleInput) {
    await m.insert(
      ScheduleTargetEntity,
      input.targets.map((t, position) => ({ scheduleId, position, ...t })),
    );
  }
  private async load(m: EntityManager, rows: ScheduleEntity[]): Promise<Schedule[]> {
    if (!rows.length) return [];
    const targets = await m.find(ScheduleTargetEntity, {
      where: { scheduleId: In(rows.map((r) => r.id)) },
      order: { position: 'ASC' },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      time: r.time,
      days: r.days.map(Number),
      enabled: r.enabled,
      updatedAt: r.updatedAt.toISOString(),
      targets: targets
        .filter((t) => t.scheduleId === r.id)
        .map((t) => ({ groupId: t.groupId, groupName: t.groupName, message: t.message })),
    }));
  }
}
const fields = (i: ScheduleInput) => ({ name: i.name, time: i.time, days: i.days, enabled: i.enabled });

const toDelivery = (r: DeliveryEntity): Delivery => ({
  id: Number(r.id),
  runKey: r.runKey,
  scheduleId: r.scheduleId,
  scheduleName: r.scheduleName,
  trigger: r.trigger,
  groupId: r.groupId,
  groupName: r.groupName,
  body: r.body,
  status: r.status,
  receipt: r.receipt,
  note: r.note,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

export class TypeOrmDeliveries extends DeliveryJournal {
  constructor(private readonly db: DataSource) {
    super();
  }

  async claim(c: Claim) {
    // Committed before any I/O; the unique key decides between concurrent callers.
    // Raw SQL: TypeORM's upsert cannot express "update only when the earlier attempt failed".
    const rows: unknown[] = await this.db.query(
      `INSERT INTO deliveries (run_key, schedule_id, schedule_name, trigger, group_id, group_name, body, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'sending')
       ON CONFLICT (run_key, group_id) DO UPDATE
         SET status = 'sending', body = EXCLUDED.body, note = NULL, updated_at = now()
         WHERE deliveries.status = 'failed'
       RETURNING id`,
      [c.runKey, c.scheduleId, c.scheduleName, c.trigger, c.groupId, c.groupName, c.body],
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
  async get(id: number) {
    const row = await this.db.manager.findOneBy(DeliveryEntity, { id: String(id) });
    return row ? toDelivery(row) : null;
  }
  async recent(limit: number) {
    return (await this.db.manager.find(DeliveryEntity, { order: { id: 'DESC' }, take: limit })).map(
      toDelivery,
    );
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
