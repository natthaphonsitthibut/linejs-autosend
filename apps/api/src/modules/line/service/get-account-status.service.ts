import { Injectable } from '@nestjs/common';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';
import { SessionMonitor } from './session-monitor.service.js';

/** The account the console shows: who is connected, the login in progress and the last session check. */
@Injectable()
export class GetAccountStatusService {
  constructor(
    private readonly line: LineGateway,
    private readonly session: SessionMonitor,
  ) {}
  async execute() {
    return { ...(await this.line.account()), login: this.line.loginState(), session: this.session.state() };
  }
}
