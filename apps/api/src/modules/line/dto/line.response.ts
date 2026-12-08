import { z } from 'zod';

const deadline = z.iso.datetime();
export const loginStateResponse = z.discriminatedUnion('step', [
  z.strictObject({ step: z.literal('idle') }),
  z.strictObject({ step: z.literal('starting') }),
  z.strictObject({
    step: z.literal('scan'),
    qr: z.array(z.array(z.boolean())),
    url: z.url(),
    expiresAt: deadline,
  }),
  z.strictObject({ step: z.literal('pin'), pin: z.string().regex(/^\d{4,8}$/), expiresAt: deadline }),
  z.strictObject({ step: z.literal('done'), displayName: z.string().nullable() }),
  z.strictObject({ step: z.literal('failed'), reason: z.string() }),
]);
export const sessionStateResponse = z.strictObject({
  state: z.enum(['ok', 'expired', 'unchecked']),
  checkedAt: z.iso.datetime().nullable(),
});
/** Name and picture only: the profile's phone and e-mail never leave the gateway. */
export const accountStatusResponse = z.strictObject({
  loggedIn: z.boolean(),
  displayName: z.string().nullable(),
  pictureUrl: z.url().nullable(),
  login: loginStateResponse,
  session: sessionStateResponse,
});
export const groupsResponse = z.array(z.strictObject({ id: z.string(), name: z.string() }));

export type LoginStateResponse = z.output<typeof loginStateResponse>;
export type SessionStateResponse = z.output<typeof sessionStateResponse>;
export type AccountStatusResponse = z.output<typeof accountStatusResponse>;
export type GroupResponse = z.output<typeof groupsResponse>[number];
