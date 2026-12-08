import { Injectable } from '@nestjs/common';
import { SessionMonitor } from '#modules/line/service/session-monitor.service.js';

/** The latest 20 connections, drops and disconnections, with why and for how long. */
@Injectable()
export class ListSessionEventsService {
  constructor(private readonly session: SessionMonitor) {}
  execute() {
    return this.session.history(20);
  }
}
