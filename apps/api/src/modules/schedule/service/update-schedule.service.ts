import { Injectable } from '@nestjs/common';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { toScheduleView } from '#modules/schedule/dto/schedule.response.js';
import { ScheduleNotFound } from '#modules/schedule/model/schedule.errors.js';
import type { ScheduleInput } from '#modules/schedule/model/schedule.js';
import { ScheduleRepository } from '#modules/schedule/port/schedule-repository.port.js';

@Injectable()
export class UpdateScheduleService {
  constructor(
    private readonly schedules: ScheduleRepository,
    private readonly events: ChangeFeed,
  ) {}
  async execute(id: number, input: ScheduleInput) {
    const saved = await this.schedules.update(id, input);
    if (!saved) throw new ScheduleNotFound();
    this.events.emit('schedules');
    return toScheduleView(saved, new Date());
  }
}
