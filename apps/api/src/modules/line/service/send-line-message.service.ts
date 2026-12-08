import { Injectable } from '@nestjs/common';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';

/** Exported for the schedule module: sends one text to one group from the owner's account. */
@Injectable()
export class SendLineMessageService {
  constructor(private readonly line: LineGateway) {}
  /** LINE's message ID. BeforeSendError = not sent; any other error = outcome unknown. */
  execute(groupId: string, text: string) {
    return this.line.send(groupId, text);
  }
}
