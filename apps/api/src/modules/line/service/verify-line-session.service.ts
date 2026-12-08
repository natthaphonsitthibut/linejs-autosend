import { Injectable } from '@nestjs/common';
import { SessionMonitor } from '#modules/line/service/session-monitor.service.js';

/**
 * Exported for the schedule module: confirms the session works before a round goes out. Goes through the monitor,
 * so a drop found right before sending is recorded and shown like any other.
 */
@Injectable()
export class VerifyLineSessionService {
  constructor(private readonly session: SessionMonitor) {}
  /** Throws SessionError (a BeforeSendError) when the session cannot send. */
  execute() {
    return this.session.verify();
  }
}
