import { Injectable } from '@nestjs/common';
import type { Delivery } from '#modules/schedule/model/delivery.js';
import { DeliveryJournal } from '#modules/schedule/port/delivery-journal.port.js';

/** The team's history, newest first: 1–500 rows. */
@Injectable()
export class ListDeliveriesService {
  constructor(private readonly journal: DeliveryJournal) {}
  execute(workspaceId: number, limit = 200): Promise<Delivery[]> {
    return this.journal.recent(workspaceId, Math.min(Math.max(limit, 1), 500));
  }
}
