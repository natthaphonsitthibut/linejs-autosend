import { Injectable } from '@nestjs/common';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { ScheduleNotFound } from '#modules/schedule/model/schedule.errors.js';
import { ScheduleRepository } from '#modules/schedule/port/schedule-repository.port.js';

/** Deletes a round; its past deliveries stay in the history. */
@Injectable()
export class DeleteScheduleService {
  constructor(
    private readonly schedules: ScheduleRepository,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number, id: number) {
    if (!(await this.schedules.remove(workspaceId, id))) throw new ScheduleNotFound();
    this.events.emit('schedules', workspaceId);
  }
}
