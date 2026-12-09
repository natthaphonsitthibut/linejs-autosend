import type { Acknowledgement, NewAcknowledgement } from '#modules/oa/model/oa.js';

/** Who acknowledged which case: one row per (case, person), never two. */
export abstract class AcknowledgementLog {
  /** Records it unless this person already acknowledged this case; returns the row that stands and whether it is new. */
  abstract acknowledge(ack: NewAcknowledgement): Promise<{ ack: Acknowledgement; created: boolean }>;
  /** The team's, newest first. */
  abstract recent(workspaceId: number, limit: number): Promise<Acknowledgement[]>;
}
