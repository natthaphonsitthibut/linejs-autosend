import { Injectable } from '@nestjs/common';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';

/** Exported for the schedule module: confirms the session works before a round goes out. */
@Injectable()
export class VerifyLineSessionService {
  constructor(private readonly line: LineGateway) {}
  /** Throws BeforeSendError when the session cannot send. */
  execute() {
    return this.line.verify();
  }
}
