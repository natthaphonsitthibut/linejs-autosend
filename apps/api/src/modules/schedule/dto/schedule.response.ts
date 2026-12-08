import { nextRun, type Schedule, type ScheduleView } from '#modules/schedule/model/schedule.js';

/** A round as the console lists it: with its next send time (null when suspended). */
export const toScheduleView = (s: Schedule, now: Date): ScheduleView => ({
  ...s,
  nextRun: nextRun(s, now)?.toISOString() ?? null,
});
