import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CancelLineLoginService } from '#modules/line/service/cancel-line-login.service.js';
import { CheckLineSessionService } from '#modules/line/service/check-line-session.service.js';
import { DisconnectLineService } from '#modules/line/service/disconnect-line.service.js';
import { GetAccountStatusService } from '#modules/line/service/get-account-status.service.js';
import { GetLineLoginService } from '#modules/line/service/get-line-login.service.js';
import { ListSessionEventsService } from '#modules/line/service/list-session-events.service.js';
import { ListLineGroupsService } from '#modules/line/service/list-line-groups.service.js';
import { StartLineLoginService } from '#modules/line/service/start-line-login.service.js';

@Controller('api/line')
export class LineController {
  constructor(
    private readonly getStatus: GetAccountStatusService,
    private readonly startLogin: StartLineLoginService,
    private readonly getLogin: GetLineLoginService,
    private readonly cancelLogin: CancelLineLoginService,
    private readonly disconnect: DisconnectLineService,
    private readonly listGroups: ListLineGroupsService,
    private readonly checkSession: CheckLineSessionService,
    private readonly listSessions: ListSessionEventsService,
  ) {}
  @Get('status') status() {
    return this.getStatus.execute();
  }
  @HttpCode(200) @Post('login') login() {
    return this.startLogin.execute();
  }
  @Get('login') loginState() {
    return this.getLogin.execute();
  }
  @HttpCode(204) @Post('login/cancel') cancel() {
    this.cancelLogin.execute();
  }
  @HttpCode(204) @Post('logout') async logout() {
    await this.disconnect.execute();
  }
  @Get('groups') groups() {
    return this.listGroups.execute();
  }
  @HttpCode(200) @Post('check') check() {
    return this.checkSession.execute();
  }
  @Get('sessions') sessions() {
    return this.listSessions.execute();
  }
}
