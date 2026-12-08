import { Injectable } from '@nestjs/common';
import { readMessageTarget, readScheduleName, readTime } from '#modules/schedule/dto/message.request.js';
import { bangkokParts, render, ticket } from '#modules/schedule/model/schedule.js';

/** The message as a group would receive it today, with every placeholder filled. */
@Injectable()
export class PreviewMessageService {
  execute(body: unknown) {
    const target = readMessageTarget(body);
    const { date, time } = bangkokParts(new Date());
    const at = readTime(body) ?? time;
    return {
      text: render(target.message, {
        date,
        time: at,
        schedule: readScheduleName(body) ?? 'รอบการส่ง',
        group: target.groupName,
        ticket: ticket(0, date, at, 0),
      }),
    };
  }
}
