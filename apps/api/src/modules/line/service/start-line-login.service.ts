import { Injectable } from '@nestjs/common';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';

/** Starts connecting the owner's LINE account (QR, then PIN); a login in progress is returned as is. */
@Injectable()
export class StartLineLoginService {
  constructor(private readonly line: LineGateway) {}
  execute() {
    return this.line.startLogin();
  }
}
