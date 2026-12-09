import { z } from 'zod';

/** Who acknowledged which case, newest first: the LINE name only, nothing else about the person. */
export const acknowledgementsResponse = z.array(
  z.strictObject({
    id: z.int(),
    ticket: z.string().min(1).max(40),
    groupId: z.string(),
    displayName: z.string().max(100),
    at: z.iso.datetime(),
  }),
);
export type AcknowledgementsResponse = z.output<typeof acknowledgementsResponse>;
