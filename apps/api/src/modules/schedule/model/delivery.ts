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
  body: string;
  status: DeliveryStatus;
  receipt: string | null;
  note: string | null;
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

export type Claim = Pick<
  Delivery,
  'runKey' | 'scheduleId' | 'scheduleName' | 'trigger' | 'groupId' | 'groupName' | 'body'
>;
