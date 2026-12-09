import { z } from 'zod';
import { nextRun, type Schedule, type ScheduleView } from '#modules/schedule/model/schedule.js';

/** A round as the console lists it: with its next send time (null when suspended). */
export const toScheduleView = ({ workspaceId: _team, ...s }: Schedule, now: Date): ScheduleView => ({
  ...s,
  nextRun: nextRun({ ...s, workspaceId: _team }, now)?.toISOString() ?? null,
});

export const scheduleResponse = z.strictObject({
  id: z.int(),
  name: z.string(),
  kind: z.enum(['weekly', 'once']),
  date: z.iso.date().nullable(),
  time: z.string(),
  days: z.array(z.int()),
  enabled: z.boolean(),
  targets: z.array(z.strictObject({ groupId: z.string(), groupName: z.string(), message: z.string() })),
  lineAccountId: z.int().nullable(),
  updatedAt: z.iso.datetime(),
  nextRun: z.iso.datetime().nullable(),
});
export const schedulesResponse = z.array(scheduleResponse);
export const settingsResponse = z.strictObject({
  placeholders: z.array(z.string()),
  defaultMessage: z.string(),
});
/** How many groups a send claimed (0 when every group was already sent or in flight). */
export const sendResultResponse = z.strictObject({ groups: z.int().min(0) });
export const previewResponse = z.strictObject({ text: z.string() });

export type ScheduleResponse = z.output<typeof scheduleResponse>;
export type SettingsResponse = z.output<typeof settingsResponse>;
export type SendResultResponse = z.output<typeof sendResultResponse>;
