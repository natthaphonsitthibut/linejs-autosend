import { z } from 'zod';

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
