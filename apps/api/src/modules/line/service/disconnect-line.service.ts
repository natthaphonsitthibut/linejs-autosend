import { Injectable } from '@nestjs/common';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';
import { SessionMonitor } from './session-monitor.service.js';

/** Logs the owner's LINE account out of this machine and updates the console. */
@Injectable()
export class DisconnectLineService {
  constructor(
    private readonly line: LineGateway,
    private readonly session: SessionMonitor,
  ) {}
  async execute() {
    await this.line.logout();
    await this.session.check();
  }
}
