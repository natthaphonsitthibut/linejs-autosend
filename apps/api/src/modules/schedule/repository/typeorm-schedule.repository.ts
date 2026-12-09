import { DataSource, EntityManager, In } from 'typeorm';
import type { Schedule, ScheduleInput } from '#modules/schedule/model/schedule.js';
import { ScheduleEntity, ScheduleTargetEntity } from '#modules/schedule/model/schedule.entity.js';
import { ScheduleRepository } from '#modules/schedule/port/schedule-repository.port.js';

export class TypeOrmScheduleRepository extends ScheduleRepository {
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
    return row ? this.loadOne(this.db.manager, row) : null;
  }
  create(input: ScheduleInput) {
    return this.db.transaction(async (m) => {
      const row = await m.save(m.create(ScheduleEntity, { ...fields(input), updatedAt: new Date() }));
      await this.saveTargets(m, row.id, input);
      return this.loadOne(m, row);
    });
  }
  update(id: number, input: ScheduleInput) {
    return this.db.transaction(async (m) => {
      const result = await m.update(ScheduleEntity, { id }, { ...fields(input), updatedAt: new Date() });
      if (result.affected !== 1) return null;
      await m.delete(ScheduleTargetEntity, { scheduleId: id });
      await this.saveTargets(m, id, input);
      return this.loadOne(m, await m.findOneByOrFail(ScheduleEntity, { id }));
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
  private async loadOne(m: EntityManager, row: ScheduleEntity): Promise<Schedule> {
    const [schedule] = await this.load(m, [row]);
    if (!schedule) throw new Error(`round ${row.id} did not load`);
    return schedule;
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
      kind: r.kind,
      date: r.date,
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
const fields = (i: ScheduleInput) => ({
  name: i.name,
  kind: i.kind,
  date: i.date,
  time: i.time,
  days: i.days,
  enabled: i.enabled,
});
