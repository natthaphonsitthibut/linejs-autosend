import { z } from 'zod';
import { ZodValidationPipe } from '#shared/http/zod-validation.pipe.js';
import { InvalidMessage } from '#modules/schedule/model/schedule.errors.js';
import { isGroupId, limits } from '#modules/schedule/model/schedule.js';

const malformed = 'ข้อมูลข้อความไม่ถูกต้อง';
const messageReason = 'กรุณาระบุข้อความ ความยาวไม่เกิน 5,000 ตัวอักษร';
const timeReason = 'กรุณาระบุเวลาส่งให้ถูกต้อง';

const shape = {
  groupId: z.custom<string>(isGroupId, { error: 'กรุณาเลือกกลุ่มปลายทาง' }),
  groupName: z.string({ error: malformed }).optional(),
  message: z
    .string({ error: messageReason })
    .refine((m) => m.trim().length > 0, messageReason)
    .max(limits.message, messageReason),
  /** The round name typed in the editor; blank = none. */
  scheduleName: z.string({ error: malformed }).optional(),
};
interface MessageBody {
  groupId: string;
  groupName?: string | undefined;
  message: string;
  scheduleName?: string | undefined;
}
/** Group name capped; a blank round name means none. */
const normalise = (b: MessageBody) => {
  const scheduleName = b.scheduleName?.trim().slice(0, limits.name) ?? '';
  return {
    groupId: b.groupId,
    groupName: (b.groupName ?? '').slice(0, 200),
    message: b.message,
    scheduleName: scheduleName === '' ? null : scheduleName,
  };
};

const accountReason = 'บัญชี LINE ที่เลือกไม่ถูกต้อง';
/** One group and its message from the editor, sent right now from the round's account (null: the team's first). */
export const testSendRequest = z
  .strictObject(
    {
      ...shape,
      lineAccountId: z.int({ error: accountReason }).positive(accountReason).nullable().optional(),
    },
    { error: malformed },
  )
  .transform((b) => ({ ...normalise(b), lineAccountId: b.lineAccountId ?? null }));
export type TestSendRequest = z.output<typeof testSendRequest>;

/** One group and its message, filled in as it would be sent at `time` (the round's time; default now). */
export const previewRequest = z
  .strictObject(
    {
      ...shape,
      time: z
        .string({ error: timeReason })
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/, timeReason)
        .optional(),
    },
    { error: malformed },
  )
  .transform((b) => ({ ...normalise(b), time: b.time ?? null }));
export type PreviewRequest = z.output<typeof previewRequest>;

export const testSendRequestPipe = new ZodValidationPipe(testSendRequest, (m) => new InvalidMessage(m));
export const previewRequestPipe = new ZodValidationPipe(previewRequest, (m) => new InvalidMessage(m));
