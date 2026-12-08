import { Injectable } from '@nestjs/common';
import type { Delivery } from '#modules/schedule/model/delivery.js';
import { DeliveryJournal } from '#modules/schedule/port/delivery-journal.port.js';

/** The history, newest first: 1–500 rows. */
@Injectable()
export class ListDeliveriesService {
  constructor(private readonly journal: DeliveryJournal) {}
  execute(limit = 200): Promise<Delivery[]> {
    return this.journal.recent(Math.min(Math.max(limit, 1), 500));
  }
}
