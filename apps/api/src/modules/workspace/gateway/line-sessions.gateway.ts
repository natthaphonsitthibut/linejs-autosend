import { Injectable } from '@nestjs/common';
import { ForgetTeamLineSessionsService } from '#modules/line/service/forget-team-line-sessions.service.js';
import { TeamLineSessions } from '#modules/workspace/port/team-line-sessions.port.js';

/** In-process adapter to the line module's exported service: translation only. */
@Injectable()
export class LineSessionsGateway extends TeamLineSessions {
  constructor(private readonly forgetSessions: ForgetTeamLineSessionsService) {
    super();
  }
  forget(workspaceId: number) {
    return this.forgetSessions.execute(workspaceId);
  }
}
