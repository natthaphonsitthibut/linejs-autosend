import { Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { AcceptInvitationService } from '#modules/workspace/service/accept-invitation.service.js';
import { GetInvitationService } from '#modules/workspace/service/get-invitation.service.js';
import { userOf } from './user-of.js';
import type { TeamRequest } from './workspace.guard.js';

/** An invitation link, opened by someone logged in. */
@Controller('api/invitations/:token')
export class InvitationController {
  constructor(
    private readonly getInvitation: GetInvitationService,
    private readonly acceptInvitation: AcceptInvitationService,
  ) {}
  @Get() get(@Param('token') token: string) {
    return this.getInvitation.execute(token);
  }
  @HttpCode(200) @Post('accept') accept(@Req() req: TeamRequest, @Param('token') token: string) {
    return this.acceptInvitation.execute(userOf(req), token);
  }
}
