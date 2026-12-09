import { Injectable } from '@nestjs/common';
import { DeliveryNotFound, DeliveryNotResendable } from '#modules/schedule/model/schedule.errors.js';
import { DeliveryJournal } from '#modules/schedule/port/delivery-journal.port.js';
import { DispatchService } from './dispatch-deliveries.service.js';
import { manualKey } from './manual-key.js';

/** Sends a past delivery's exact text again; the console asks the owner to confirm first. */
@Injectable()
export class ResendDeliveryService {
  constructor(
    private readonly journal: DeliveryJournal,
    private readonly dispatch: DispatchService,
  ) {}
  async execute(workspaceId: number, id: number) {
    const d = await this.journal.get(workspaceId, id);
    if (!d) throw new DeliveryNotFound();
    if (d.status === 'sent' || d.status === 'sending') throw new DeliveryNotResendable();
    const run = await this.dispatch.deliver([
      { ...d, workspaceId, runKey: manualKey(`r${id}`), trigger: 'manual' },
    ]);
    return { groups: run.claimed };
  }
}
