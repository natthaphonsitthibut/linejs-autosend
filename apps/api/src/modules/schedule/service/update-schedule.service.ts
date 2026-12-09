import { Injectable } from '@nestjs/common';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { toScheduleView } from '#modules/schedule/dto/schedule.response.js';
import {
  InvalidSchedule,
  ScheduleInThePast,
  ScheduleNotFound,
} from '#modules/schedule/model/schedule.errors.js';
import { onceInThePast, type ScheduleInput } from '#modules/schedule/model/schedule.js';
import { LineMessenger } from '#modules/schedule/port/line-messenger.port.js';
import { ScheduleRepository } from '#modules/schedule/port/schedule-repository.port.js';

@Injectable()
export class UpdateScheduleService {
  constructor(
    private readonly schedules: ScheduleRepository,
    private readonly events: ChangeFeed,
    private readonly line: LineMessenger,
  ) {}
  async execute(workspaceId: number, id: number, input: ScheduleInput) {
    if (onceInThePast(input, new Date())) throw new ScheduleInThePast();
    if (input.lineAccountId !== null && (await this.line.sender(workspaceId, input.lineAccountId)) === null)
      throw new InvalidSchedule('บัญชี LINE ที่เลือกไม่ได้อยู่ในทีมนี้');
    const saved = await this.schedules.update(workspaceId, id, input);
    if (!saved) throw new ScheduleNotFound();
    this.events.emit('schedules', workspaceId);
    return toScheduleView(saved, new Date());
  }
}
