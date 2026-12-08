import type { Schedule, ScheduleInput } from '#modules/schedule/model/schedule.js';

export abstract class ScheduleRepository {
  abstract list(): Promise<Schedule[]>;
  abstract get(id: number): Promise<Schedule | null>;
  abstract create(input: ScheduleInput): Promise<Schedule>;
  abstract update(id: number, input: ScheduleInput): Promise<Schedule | null>;
  abstract remove(id: number): Promise<boolean>;
}
