import { Injectable } from '@nestjs/common';
import { toScheduleView } from '#modules/schedule/dto/schedule.response.js';
import { ScheduleRepository } from '#modules/schedule/port/schedule-repository.port.js';

@Injectable()
export class ListSchedulesService {
  constructor(private readonly schedules: ScheduleRepository) {}
  async execute(now = new Date()) {
    return (await this.schedules.list()).map((s) => toScheduleView(s, now));
  }
}
