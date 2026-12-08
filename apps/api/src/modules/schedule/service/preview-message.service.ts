import { Injectable } from '@nestjs/common';
import type { PreviewRequest } from '#modules/schedule/dto/message.request.js';
import { bangkokParts, render, ticket } from '#modules/schedule/model/schedule.js';

/** The message as a group would receive it today, with every placeholder filled. */
@Injectable()
export class PreviewMessageService {
  execute(request: PreviewRequest) {
    const { date, time } = bangkokParts(new Date());
    const at = request.time ?? time;
    return {
      text: render(request.message, {
        date,
        time: at,
        schedule: request.scheduleName ?? 'รอบการส่ง',
        group: request.groupName,
        ticket: ticket(0, date, at, 0),
      }),
    };
  }
}
