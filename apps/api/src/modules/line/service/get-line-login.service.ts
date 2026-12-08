import { Injectable } from '@nestjs/common';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';
import { SessionMonitor } from './session-monitor.service.js';

/** Polled while connecting; once done, re-checks the session so the console turns green straight away. */
@Injectable()
export class GetLineLoginService {
  constructor(
    private readonly line: LineGateway,
    private readonly session: SessionMonitor,
  ) {}
  execute() {
    const state = this.line.loginState();
    if (state.step === 'done') void this.session.check();
    return state;
  }
}
