import { Injectable } from '@nestjs/common';
import { ScheduleNotFound } from '#modules/schedule/model/schedule.errors.js';
import { bangkokParts } from '#modules/schedule/model/schedule.js';
import { ScheduleRepository } from '#modules/schedule/port/schedule-repository.port.js';
import { DispatchService } from './dispatch-deliveries.service.js';
import { manualKey } from './manual-key.js';

/** Sends a saved round to all its groups right now, outside its schedule. */
@Injectable()
export class SendScheduleNowService {
  constructor(
    private readonly schedules: ScheduleRepository,
    private readonly dispatch: DispatchService,
  ) {}
  async execute(workspaceId: number, id: number) {
    const s = await this.schedules.get(workspaceId, id);
    if (!s) throw new ScheduleNotFound();
    const { date, time } = bangkokParts(new Date());
    const run = await this.dispatch.deliver(
      this.dispatch.claims(s, s.targets, { runKey: manualKey(`s${id}`), date, time, trigger: 'manual' }),
    );
    return { groups: run.claimed };
  }
}
