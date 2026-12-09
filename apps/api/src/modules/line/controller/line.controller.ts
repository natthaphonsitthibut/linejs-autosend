import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Req } from '@nestjs/common';
import {
  type LineAccountName,
  lineAccountNamePipe,
  type NewLineAccount,
  newLineAccountPipe,
} from '#modules/line/dto/line.request.js';
import { CancelLineLoginService } from '#modules/line/service/cancel-line-login.service.js';
import { CheckLineSessionService } from '#modules/line/service/check-line-session.service.js';
import { CreateLineAccountService } from '#modules/line/service/create-line-account.service.js';
import { DisconnectLineService } from '#modules/line/service/disconnect-line.service.js';
import { GetAccountStatusService } from '#modules/line/service/get-account-status.service.js';
import { GetLineLoginService } from '#modules/line/service/get-line-login.service.js';
import { ListLineAccountsService } from '#modules/line/service/list-line-accounts.service.js';
import { ListLineGroupsService } from '#modules/line/service/list-line-groups.service.js';
import { ListSessionEventsService } from '#modules/line/service/list-session-events.service.js';
import { RemoveLineAccountService } from '#modules/line/service/remove-line-account.service.js';
import { RenameLineAccountService } from '#modules/line/service/rename-line-account.service.js';
import { StartLineLoginService } from '#modules/line/service/start-line-login.service.js';
import { memberOf, userOf } from '#modules/workspace/controller/user-of.js';
import { MinRole, type TeamRequest } from '#modules/workspace/controller/workspace.guard.js';

const actorOf = (req: TeamRequest) => ({ ...memberOf(req), email: userOf(req).email });

/**
 * A team's LINE accounts. Everyone in the team sees them and may check a session; the owner adds, renames and
 * removes them; editors connect them, and end or replace a connection when it is theirs (the services check that).
 */
@Controller('api/w/:workspaceId/line/accounts')
export class LineController {
  constructor(
    private readonly listAccounts: ListLineAccountsService,
    private readonly createAccount: CreateLineAccountService,
    private readonly renameAccount: RenameLineAccountService,
    private readonly removeAccount: RemoveLineAccountService,
    private readonly getStatus: GetAccountStatusService,
    private readonly startLogin: StartLineLoginService,
    private readonly getLogin: GetLineLoginService,
    private readonly cancelLogin: CancelLineLoginService,
    private readonly disconnect: DisconnectLineService,
    private readonly listGroups: ListLineGroupsService,
    private readonly checkSession: CheckLineSessionService,
    private readonly listSessions: ListSessionEventsService,
  ) {}
  @Get() list(@Param('workspaceId', ParseIntPipe) team: number) {
    return this.listAccounts.execute(team);
  }
  @MinRole('owner') @Post() create(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Body(newLineAccountPipe) body: NewLineAccount,
  ) {
    return this.createAccount.execute(team, body.name ?? null);
  }
  @MinRole('owner') @Put(':accountId') rename(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('accountId', ParseIntPipe) id: number,
    @Body(lineAccountNamePipe) body: LineAccountName,
  ) {
    return this.renameAccount.execute(team, id, body.name);
  }
  @MinRole('owner') @HttpCode(204) @Delete(':accountId') async remove(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('accountId', ParseIntPipe) id: number,
  ) {
    await this.removeAccount.execute(team, id);
  }
  @Get(':accountId/status') status(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('accountId', ParseIntPipe) id: number,
  ) {
    return this.getStatus.execute(team, id);
  }
  @HttpCode(200) @Post(':accountId/login') login(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('accountId', ParseIntPipe) id: number,
    @Req() req: TeamRequest,
  ) {
    return this.startLogin.execute(team, id, actorOf(req));
  }
  @Get(':accountId/login') loginState(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('accountId', ParseIntPipe) id: number,
  ) {
    return this.getLogin.execute(team, id);
  }
  @HttpCode(204) @Post(':accountId/login/cancel') async cancel(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('accountId', ParseIntPipe) id: number,
    @Req() req: TeamRequest,
  ) {
    await this.cancelLogin.execute(team, id, actorOf(req));
  }
  @HttpCode(204) @Post(':accountId/logout') async logout(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('accountId', ParseIntPipe) id: number,
    @Req() req: TeamRequest,
  ) {
    await this.disconnect.execute(team, id, actorOf(req));
  }
  @Get(':accountId/groups') groups(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('accountId', ParseIntPipe) id: number,
  ) {
    return this.listGroups.execute(team, id);
  }
  @MinRole('viewer') @HttpCode(200) @Post(':accountId/check') check(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('accountId', ParseIntPipe) id: number,
  ) {
    return this.checkSession.execute(team, id);
  }
  @Get(':accountId/sessions') sessions(
    @Param('workspaceId', ParseIntPipe) team: number,
    @Param('accountId', ParseIntPipe) id: number,
  ) {
    return this.listSessions.execute(team, id);
  }
}
