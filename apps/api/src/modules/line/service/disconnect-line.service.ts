import { Injectable } from '@nestjs/common';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';
import { SessionMonitor } from '#modules/line/service/session-monitor.service.js';

/** Logs the owner's LINE account out of this machine; recorded as "disconnected" when one was connected. */
@Injectable()
export class DisconnectLineService {
  constructor(
    private readonly line: LineGateway,
    private readonly session: SessionMonitor,
  ) {}
  async execute() {
    const wasConnected = (await this.line.account()).loggedIn;
    await this.line.logout();
    if (wasConnected) await this.session.disconnected();
    await this.session.check();
  }
}
