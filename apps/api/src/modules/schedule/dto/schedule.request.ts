import { z } from 'zod';
import { ZodValidationPipe } from '#shared/http/zod-validation.pipe.js';
import { InvalidSchedule } from '#modules/schedule/model/schedule.errors.js';
import { isGroupId, limits, type ScheduleInput } from '#modules/schedule/model/schedule.js';
import { displayName } from '#shared/text/display-name.js';

const malformed = 'ข้อมูลรอบการส่งไม่ถูกต้อง';
const nameReason = `กรุณาระบุชื่อรอบการส่ง ความยาวไม่เกิน ${limits.name} ตัวอักษร`;
const timeReason = 'กรุณาระบุเวลาส่งให้ถูกต้อง';
const daysReason = 'กรุณาเลือกวันที่ส่งอย่างน้อย 1 วัน';
const targetsReason = `กรุณาเลือกกลุ่มปลายทาง 1–${limits.targets} กลุ่ม`;
const messageReason = (group: string) =>
  `กรุณาระบุข้อความสำหรับกลุ่ม ${group} ความยาวไม่เกิน ${limits.message.toLocaleString('en-US')} ตัวอักษร`;

const target = z
  .strictObject(
    {
      groupId: z.custom<string>(isGroupId, { error: 'รหัสกลุ่ม LINE ไม่ถูกต้อง' }),
      groupName: z.string({ error: malformed }).optional(),
      // Any value is read; a missing or non-text message gets the per-group reason below.
      message: z.unknown(),
    },
    { error: malformed },
  )
  .transform((t, ctx) => {
    const groupName = (t.groupName ?? '').trim().slice(0, 200);
    const message = typeof t.message === 'string' ? t.message.replace(/\r\n/g, '\n') : '';
    if (!message.trim() || message.length > limits.message) {
      ctx.addIssue({ code: 'custom', message: messageReason(groupName || t.groupId) });
      return z.NEVER;
    }
    return { groupId: t.groupId, groupName, message };
  });

const dateReason = 'กรุณาเลือกวันที่ส่ง';
/** A real calendar date as YYYY-MM-DD (no 30 February). */
function isDate(d: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const at = new Date(d + 'T00:00:00Z');
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(d);
}

const accountReason = 'บัญชี LINE ที่เลือกไม่ถูกต้อง';
const common = {
  /** The team's account the round sends from; left out or null: the team's first account. */
  lineAccountId: z.int({ error: accountReason }).positive(accountReason).nullable().optional(),
  name: displayName(limits.name, nameReason),
  time: z.string({ error: timeReason }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, timeReason),
  enabled: z.boolean({ error: 'กรุณาระบุสถานะการใช้งาน' }),
  targets: z
    .array(target, { error: targetsReason })
    .min(1, targetsReason)
    .max(limits.targets, targetsReason)
    .refine(
      (targets) => new Set(targets.map((t) => t.groupId)).size === targets.length,
      'ไม่สามารถเลือกกลุ่มเดียวกันซ้ำในรอบการส่งเดียวกัน',
    ),
};
/** Every week on the chosen weekdays; never a date. */
const weekly = z.strictObject(
  {
    name: common.name,
    kind: z.literal('weekly'),
    date: z.null({ error: malformed }).optional(),
    time: common.time,
    days: z
      .array(z.int({ error: daysReason }).min(0, daysReason).max(6, daysReason), { error: daysReason })
      .min(1, daysReason)
      .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
    enabled: common.enabled,
    targets: common.targets,
    lineAccountId: common.lineAccountId,
  },
  { error: malformed },
);
/** Once, on one date; any weekdays sent are dropped. */
const once = z.strictObject(
  {
    name: common.name,
    kind: z.literal('once'),
    date: z.string({ error: dateReason }).refine(isDate, dateReason),
    time: common.time,
    days: z.unknown().optional(),
    enabled: common.enabled,
    targets: common.targets,
    lineAccountId: common.lineAccountId,
  },
  { error: malformed },
);

/**
 * A round from the editor: every field checked in form order, each with its Thai reason. A body without `kind` is a
 * weekly round (consoles from before one-time rounds).
 */
export const scheduleRequest = z
  .preprocess(
    (v) => (v && typeof v === 'object' && !Array.isArray(v) && !('kind' in v) ? { ...v, kind: 'weekly' } : v),
    z.discriminatedUnion('kind', [weekly, once], { error: malformed }),
  )
  .transform((s): ScheduleInput => ({
    name: s.name,
    kind: s.kind,
    date: s.kind === 'once' ? s.date : null,
    time: s.time,
    days: s.kind === 'once' ? [] : s.days,
    enabled: s.enabled,
    targets: s.targets,
    lineAccountId: s.lineAccountId ?? null,
  }));

export type ScheduleRequest = z.output<typeof scheduleRequest>;
export const scheduleRequestPipe = new ZodValidationPipe(scheduleRequest, (m) => new InvalidSchedule(m));
