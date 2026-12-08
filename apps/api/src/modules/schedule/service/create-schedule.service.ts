import { Injectable } from '@nestjs/common';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { toScheduleView } from '#modules/schedule/dto/schedule.response.js';
import { readSchedule } from '#modules/schedule/model/schedule.js';
import { ScheduleRepository } from '#modules/schedule/port/schedule-repository.port.js';

@Injectable()
export class CreateScheduleService {
  constructor(
    private readonly schedules: ScheduleRepository,
    private readonly events: ChangeFeed,
  ) {}
  async execute(body: unknown) {
    const saved = await this.schedules.create(readSchedule(body));
    this.events.emit('schedules');
    return toScheduleView(saved, new Date());
  }
}
