import { z } from 'zod';

export const deliveryResponse = z.strictObject({
  id: z.int(),
  runKey: z.string(),
  scheduleId: z.int().nullable(),
  scheduleName: z.string(),
  trigger: z.enum(['schedule', 'manual']),
  groupId: z.string(),
  groupName: z.string(),
  /** The account it went out from (null: none was resolved, or it was removed since). */
  lineAccountId: z.int().nullable(),
  body: z.string(),
  status: z.enum(['sending', 'sent', 'failed', 'unknown']),
  receipt: z.string().nullable(),
  note: z.string().nullable(),
  checkedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export const deliveriesResponse = z.array(deliveryResponse);
export type DeliveryResponse = z.output<typeof deliveryResponse>;
