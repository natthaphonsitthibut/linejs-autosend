import { Injectable } from '@nestjs/common';
import { readMessageTarget, readScheduleName } from '#modules/schedule/dto/message.request.js';
import { bangkokParts } from '#modules/schedule/model/schedule.js';
import { DispatchService } from './dispatch-deliveries.service.js';
import { manualKey } from './manual-key.js';

/** Sends one message (from the editor) to one group right now, filled in as the round would fill it. */
@Injectable()
export class TestSendService {
  constructor(private readonly dispatch: DispatchService) {}
  async execute(body: unknown) {
    const target = readMessageTarget(body);
    const { date, time } = bangkokParts(new Date());
    const round = { id: null, name: readScheduleName(body) ?? 'การส่งทดสอบ' };
    const run = await this.dispatch.deliver(
      this.dispatch.claims(round, [target], { runKey: manualKey('t'), date, time, trigger: 'manual' }),
    );
    return { groups: run.claimed };
  }
}
