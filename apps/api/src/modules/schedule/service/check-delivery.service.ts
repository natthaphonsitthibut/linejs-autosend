import { Injectable } from '@nestjs/common';
import { DeliveryNotCheckable, DeliveryNotFound } from '#modules/schedule/model/schedule.errors.js';
import { DeliveryJournal } from '#modules/schedule/port/delivery-journal.port.js';
import { ChangeFeed } from '#shared/events/change-feed.js';

/**
 * The owner looked in the group for a delivery LINE never confirmed: it arrived (now `sent`) or it did not (now
 * `failed`, so it can be sent again without risking a duplicate).
 */
@Injectable()
export class CheckDeliveryService {
  constructor(
    private readonly journal: DeliveryJournal,
    private readonly events: ChangeFeed,
  ) {}
  async execute(workspaceId: number, id: number, arrived: boolean) {
    const settled = await this.journal.check(
      workspaceId,
      id,
      arrived,
      arrived ? 'ตรวจสอบในกลุ่มแล้ว: ข้อความถึงกลุ่ม' : 'ตรวจสอบในกลุ่มแล้ว: ข้อความไม่ถึงกลุ่ม ส่งอีกครั้งได้',
    );
    if (settled) {
      this.events.emit('deliveries', workspaceId);
      return settled;
    }
    throw (await this.journal.get(workspaceId, id)) ? new DeliveryNotCheckable() : new DeliveryNotFound();
  }
}
