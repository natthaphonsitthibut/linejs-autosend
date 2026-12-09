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
  state: z.enum(['ok', 'expired', 'unreachable', 'unchecked']),
  checkedAt: z.iso.datetime().nullable(),
  since: z.iso.datetime().nullable(),
  reason: z.string().nullable(),
});
/** Name and picture only: the profile's phone and e-mail never leave the gateway. */
export const accountStatusResponse = z.strictObject({
  loggedIn: z.boolean(),
  displayName: z.string().nullable(),
  pictureUrl: z.url().nullable(),
  /** The e-mail of the member who connected it (their phone scanned the QR), and when. */
  connectedBy: z.string().nullable(),
  connectedAt: z.iso.datetime().nullable(),
  login: loginStateResponse,
  session: sessionStateResponse,
});
/** A team's LINE account with its status. */
export const lineAccountResponse = accountStatusResponse.extend({ id: z.int(), name: z.string() });
export const lineAccountsResponse = z.array(lineAccountResponse);
export const lineAccountNameResponse = z.strictObject({ id: z.int(), name: z.string() });

/** The connection history, newest first: no token, only a cleaned detail. */
export const sessionEventsResponse = z.array(
  z.strictObject({
    id: z.int(),
    kind: z.enum(['connected', 'lost', 'disconnected']),
    reasonKind: z.enum(['logged-out', 'revoked', 'unknown']).nullable(),
    reason: z.string().nullable(),
    detail: z.string().max(300).nullable(),
    at: z.iso.datetime(),
    durationMs: z.int().min(0).nullable(),
    duration: z.string().nullable(),
  }),
);
export const groupsResponse = z.array(z.strictObject({ id: z.string(), name: z.string() }));

export type LoginStateResponse = z.output<typeof loginStateResponse>;
export type SessionStateResponse = z.output<typeof sessionStateResponse>;
export type AccountStatusResponse = z.output<typeof accountStatusResponse>;
export type LineAccountResponse = z.output<typeof lineAccountResponse>;
export type SessionEventResponse = z.output<typeof sessionEventsResponse>[number];
export type GroupResponse = z.output<typeof groupsResponse>[number];
