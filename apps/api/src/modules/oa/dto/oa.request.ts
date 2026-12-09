import { z } from 'zod';
import { InvalidOaSettings } from '#modules/oa/model/oa.errors.js';
import { oaNameMax } from '#modules/oa/model/oa.js';
import { ZodValidationPipe } from '#shared/http/zod-validation.pipe.js';
import { displayName } from '#shared/text/display-name.js';

/**
 * A LINE webhook body, read leniently: `events` must be a list, and each event is kept only if it is one this module
 * answers (a text message or a postback from a group member, with a reply token). Everything else is ignored.
 */
export const webhookBody = z.object({ events: z.array(z.unknown()) });
const fromGroupMember = z.object({
  type: z.literal('group'),
  groupId: z.string().min(1),
  userId: z.string().min(1),
});
export const groupText = z.object({
  type: z.literal('message'),
  replyToken: z.string().min(1),
  source: fromGroupMember,
  message: z.object({ type: z.literal('text'), text: z.string() }),
});
export const groupPostback = z.object({
  type: z.literal('postback'),
  replyToken: z.string().min(1),
  source: fromGroupMember,
  postback: z.object({ data: z.string() }),
});
export type GroupText = z.output<typeof groupText>;
export type GroupPostback = z.output<typeof groupPostback>;

const nameReason = `กรุณาระบุชื่อ OA ความยาวไม่เกิน ${oaNameMax} ตัวอักษร`;
const secretReason = 'กรุณาระบุ Channel secret ให้ถูกต้อง';
const tokenReason = 'กรุณาระบุ Channel access token ให้ถูกต้อง';
/** A team's OA settings. Leave the secret or the token out to keep the stored one. */
export const oaSettings = z.strictObject(
  {
    name: displayName(oaNameMax, nameReason),
    channelSecret: z
      .string({ error: secretReason })
      .trim()
      .regex(/^[\x21-\x7e]{8,200}$/, secretReason)
      .optional(),
    accessToken: z
      .string({ error: tokenReason })
      .trim()
      .regex(/^[\x21-\x7e]{8,1000}$/, tokenReason)
      .optional(),
  },
  { error: 'ข้อมูลไม่ถูกต้อง' },
);
export type OaSettings = z.output<typeof oaSettings>;
export const oaSettingsPipe = new ZodValidationPipe(oaSettings, (m) => new InvalidOaSettings(m));
