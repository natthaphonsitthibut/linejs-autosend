import { Claim, Delivery, DeliveryStatus } from '../model/delivery';
import { Schedule, ScheduleInput } from '../model/schedule';

export abstract class ScheduleRepository {
  abstract list(): Promise<Schedule[]>;
  abstract get(id: number): Promise<Schedule | null>;
  abstract create(input: ScheduleInput): Promise<Schedule>;
  abstract update(id: number, input: ScheduleInput): Promise<Schedule | null>;
  abstract remove(id: number): Promise<boolean>;
}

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
  abstract get(id: number): Promise<Delivery | null>;
  abstract recent(limit: number): Promise<Delivery[]>;
  /** After a restart nothing is in flight: whatever was `sending` becomes `unknown`. */
  abstract settleInterrupted(): Promise<number>;
}
