import { DataSource, EntityManager, In } from 'typeorm';
import type { Schedule, ScheduleInput } from '#modules/schedule/model/schedule.js';
import { ScheduleEntity, ScheduleTargetEntity } from '#modules/schedule/model/schedule.entity.js';
import { ScheduleRepository } from '#modules/schedule/port/schedule-repository.port.js';

export class TypeOrmScheduleRepository extends ScheduleRepository {
  constructor(private readonly db: DataSource) {
    super();
  }

  async list(workspaceId: number) {
    return this.load(
      this.db.manager,
      await this.db.manager.find(ScheduleEntity, {
        where: { workspaceId: String(workspaceId) },
        order: { time: 'ASC', id: 'ASC' },
      }),
    );
  }
  /** Rounds of teams not in the bin (the join keeps a deleted team's rounds from going out). */
  async live() {
    const rows = await this.db.manager
      .createQueryBuilder(ScheduleEntity, 's')
      .innerJoin('workspaces', 'w', 'w.id = s.workspace_id AND w.deleted_at IS NULL')
      .orderBy('s.time', 'ASC')
      .addOrderBy('s.id', 'ASC')
      .getMany();
    return this.load(this.db.manager, rows);
  }
  async get(workspaceId: number, id: number) {
    const row = await this.db.manager.findOneBy(ScheduleEntity, { id, workspaceId: String(workspaceId) });
    return row ? this.loadOne(this.db.manager, row) : null;
  }
  create(workspaceId: number, input: ScheduleInput) {
    return this.db.transaction(async (m) => {
      const row = await m.save(
        m.create(ScheduleEntity, {
          ...fields(input),
          workspaceId: String(workspaceId),
          updatedAt: new Date(),
        }),
      );
      await this.saveTargets(m, row.id, input);
      return this.loadOne(m, row);
    });
  }
  update(workspaceId: number, id: number, input: ScheduleInput) {
    return this.db.transaction(async (m) => {
      const result = await m.update(
        ScheduleEntity,
        { id, workspaceId: String(workspaceId) },
        { ...fields(input), updatedAt: new Date() },
      );
      if (result.affected !== 1) return null;
      await m.delete(ScheduleTargetEntity, { scheduleId: id });
      await this.saveTargets(m, id, input);
      return this.loadOne(m, await m.findOneByOrFail(ScheduleEntity, { id }));
    });
  }
  async remove(workspaceId: number, id: number) {
    return (
      (await this.db.manager.delete(ScheduleEntity, { id, workspaceId: String(workspaceId) })).affected === 1
    );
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
      workspaceId: Number(r.workspaceId),
      lineAccountId: r.lineAccountId === null ? null : Number(r.lineAccountId),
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
  lineAccountId: i.lineAccountId === null ? null : String(i.lineAccountId),
  name: i.name,
  kind: i.kind,
  date: i.date,
  time: i.time,
  days: i.days,
  enabled: i.enabled,
});
