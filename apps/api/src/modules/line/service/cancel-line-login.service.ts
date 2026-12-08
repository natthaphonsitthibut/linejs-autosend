import { Injectable } from '@nestjs/common';
import { ChangeFeed } from '#shared/events/change-feed.js';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';

/** Stops a login in progress, or clears a finished one from the console. */
@Injectable()
export class CancelLineLoginService {
  constructor(
    private readonly line: LineGateway,
    private readonly events: ChangeFeed,
  ) {}
  execute() {
    this.line.cancelLogin();
    this.events.emit('account');
  }
}
