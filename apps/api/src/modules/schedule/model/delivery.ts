/**
 * sending: claimed, the send may be in flight (a crash leaves it here; shown as unknown after restart)
 * sent: LINE returned a message ID for this group
 * failed: stopped before the message command ran; safe to send again
 * unknown: the command may have reached LINE; never resent automatically
 */
export type DeliveryStatus = 'sending' | 'sent' | 'failed' | 'unknown';
export type Trigger = 'schedule' | 'manual';
export interface Delivery {
  id: number;
  runKey: string;
  scheduleId: number | null;
  scheduleName: string;
  trigger: Trigger;
  groupId: string;
  groupName: string;
  /** The LINE account it went out from; null when the team had none (or it was removed since). */
  lineAccountId: number | null;
  body: string;
  status: DeliveryStatus;
  receipt: string | null;
  note: string | null;
  /** When the owner checked an `unknown` delivery in the group and settled it; null otherwise. */
  checkedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
/**
 * The message command never ran, so sending again cannot duplicate it. `network`: LINE could not be reached to
 * check the session (try again later) · `session`: not connected or the connection dropped.
 */
export class MessageNotSent extends Error {
  constructor(readonly reason: 'session' | 'network' = 'session') {
    super(`not sent (${reason})`);
  }
}

/**
 * The message command ran but LINE's receipt was not confirmed: it may have gone out. `reason` and `detail` (codes
 * and field names only) say why, for the owner's note.
 */
export class OutcomeUnknown extends Error {
  constructor(
    readonly reason: 'timeout' | 'exit' | 'output' | 'receipt',
    readonly detail: string | null = null,
  ) {
    super(`outcome unknown (${reason})`);
  }
}

/** One group's delivery about to be claimed, in its team, from an account (null: the team's first). */
export type Claim = Pick<
  Delivery,
  'runKey' | 'scheduleId' | 'scheduleName' | 'trigger' | 'groupId' | 'groupName' | 'body' | 'lineAccountId'
> & { workspaceId: number };
