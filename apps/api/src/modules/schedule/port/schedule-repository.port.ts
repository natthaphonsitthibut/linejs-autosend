import type { Schedule, ScheduleInput } from '#modules/schedule/model/schedule.js';

/** Rounds, each in one team: every call but `live()` names the team, and a round of another team is not found. */
export abstract class ScheduleRepository {
  abstract list(workspaceId: number): Promise<Schedule[]>;
  abstract get(workspaceId: number, id: number): Promise<Schedule | null>;
  abstract create(workspaceId: number, input: ScheduleInput): Promise<Schedule>;
  abstract update(workspaceId: number, id: number, input: ScheduleInput): Promise<Schedule | null>;
  abstract remove(workspaceId: number, id: number): Promise<boolean>;
  /** Every round of every team not in the bin, for the scheduler. */
  abstract live(): Promise<Schedule[]>;
}
