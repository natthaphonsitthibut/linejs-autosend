import type { Claim, Delivery, DeliveryStatus } from '#modules/schedule/model/delivery.js';

export abstract class DeliveryJournal {
  /**
   * Atomically records the delivery as `sending` before any I/O. False when it already exists and is not
   * `failed`, so two callers can never both send one occurrence to one group.
   */
  abstract claim(claim: Claim): Promise<boolean>;
  abstract finish(
    runKey: string,
    groupId: string,
    status: Exclude<DeliveryStatus, 'sending'>,
    receipt: string | null,
    note: string | null,
  ): Promise<void>;
  abstract started(runKey: string): Promise<boolean>;
  /** A delivery of the team; null for another team's. */
  abstract get(workspaceId: number, id: number): Promise<Delivery | null>;
  /** The team's deliveries, newest first. */
  abstract recent(workspaceId: number, limit: number): Promise<Delivery[]>;
  /**
   * Settles an `unknown` delivery the owner checked in the group: arrived → `sent`, not → `failed`. Null when the
   * row does not exist or is not `unknown` (two racing owners: exactly one wins).
   */
  abstract check(workspaceId: number, id: number, arrived: boolean, note: string): Promise<Delivery | null>;
  /** After a restart nothing is in flight: whatever was `sending` becomes `unknown`. */
  abstract settleInterrupted(): Promise<number>;
}
