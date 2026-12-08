import { Injectable } from '@nestjs/common';
import { SessionMonitor } from './session-monitor.service.js';

/** The owner asks to check the session now instead of waiting for the next background check. */
@Injectable()
export class CheckLineSessionService {
  constructor(private readonly session: SessionMonitor) {}
  execute() {
    return this.session.check();
  }
}
