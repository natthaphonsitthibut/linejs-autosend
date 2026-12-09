import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Req } from '@nestjs/common';
import {
  type InvitationRequest,
  invitationRequestPipe,
  type MemberRoleRequest,
  memberRoleRequestPipe,
  type TransferRequest,
  transferRequestPipe,
} from '#modules/workspace/dto/workspace.request.js';
import { ChangeMemberRoleService } from '#modules/workspace/service/change-member-role.service.js';
import { InviteMemberService } from '#modules/workspace/service/invite-member.service.js';
import { ListInvitationsService } from '#modules/workspace/service/list-invitations.service.js';
import { ListMembersService } from '#modules/workspace/service/list-members.service.js';
import { RemoveMemberService } from '#modules/workspace/service/remove-member.service.js';
import { RevokeInvitationService } from '#modules/workspace/service/revoke-invitation.service.js';
import { TransferWorkspaceService } from '#modules/workspace/service/transfer-workspace.service.js';
import { memberOf } from './user-of.js';
import { MinRole, type TeamRequest } from './workspace.guard.js';

@Controller('api/w/:workspaceId')
export class MemberController {
  constructor(
    private readonly listMembers: ListMembersService,
    private readonly changeRole: ChangeMemberRoleService,
    private readonly removeMember: RemoveMemberService,
    private readonly transferWorkspace: TransferWorkspaceService,
    private readonly inviteMember: InviteMemberService,
    private readonly listInvitations: ListInvitationsService,
    private readonly revokeInvitation: RevokeInvitationService,
  ) {}
  @Get('members') members(@Param('workspaceId', ParseIntPipe) id: number) {
    return this.listMembers.execute(id);
  }
  @MinRole('owner') @Put('members/:userId') role(
    @Param('workspaceId', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
    @Body(memberRoleRequestPipe) body: MemberRoleRequest,
  ) {
    return this.changeRole.execute(id, userId, body.role);
  }
  /** Leaving needs no more than being a member; removing someone else is the owner's (the service decides). */
  @MinRole('viewer') @HttpCode(204) @Delete('members/:userId') async remove(
    @Req() req: TeamRequest,
    @Param('workspaceId', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
  ) {
    await this.removeMember.execute(id, memberOf(req), userId);
  }
  @MinRole('owner') @HttpCode(204) @Post('transfer') async transfer(
    @Req() req: TeamRequest,
    @Param('workspaceId', ParseIntPipe) id: number,
    @Body(transferRequestPipe) body: TransferRequest,
  ) {
    await this.transferWorkspace.execute(id, memberOf(req).userId, body.userId);
  }
  @MinRole('owner') @Get('invitations') invitations(@Param('workspaceId', ParseIntPipe) id: number) {
    return this.listInvitations.execute(id);
  }
  @MinRole('owner') @Post('invitations') invite(
    @Req() req: TeamRequest,
    @Param('workspaceId', ParseIntPipe) id: number,
    @Body(invitationRequestPipe) body: InvitationRequest,
  ) {
    return this.inviteMember.execute(id, memberOf(req).userId, body);
  }
  @MinRole('owner') @HttpCode(204) @Delete('invitations/:invitationId') async revoke(
    @Param('workspaceId', ParseIntPipe) id: number,
    @Param('invitationId', ParseIntPipe) invitationId: number,
  ) {
    await this.revokeInvitation.execute(id, invitationId);
  }
}
